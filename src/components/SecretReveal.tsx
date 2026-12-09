import { AnimatePresence, motion } from 'framer-motion';
import { EyeOff, Hand } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { DealtCharacter } from '../game/types';
import { sfx, vibrate } from '../lib/sound';
import { useT } from '../lib/useT';
import { useStore } from '../store/store';
import { Chit, FoldedFace } from './Chit';
import { Burst } from './Confetti';
import { roleColor } from './RoleArt';
import { Btn } from './ui';

/**
 * Private reveal of one player's chit: covered → tap → flip → hide.
 * The chit auto-hides if the app goes to the background, and optionally after a countdown.
 */
export function SecretReveal({
  playerName,
  character,
  onRevealed,
  onHidden,
}: {
  playerName: string;
  character: DealtCharacter | null;
  onRevealed?: () => void;
  onHidden: () => void;
}) {
  const { t, cn } = useT();
  const { privacySeconds, vibration } = useStore((s) => s.settings);
  const [revealed, setRevealed] = useState(false);
  const [left, setLeft] = useState(privacySeconds);
  const hiddenRef = useRef(false);

  const hide = useCallback(() => {
    if (hiddenRef.current) return;
    hiddenRef.current = true;
    setRevealed(false);
    sfx.hide();
    // Let the flip-back animation finish before moving on.
    setTimeout(onHidden, 450);
  }, [onHidden]);

  const reveal = () => {
    if (revealed || !character) return;
    setRevealed(true);
    sfx.unfold();
    // The same sound and buzz for every character: anything role-specific would give the secret away.
    sfx.reveal();
    vibrate(40, vibration);
    onRevealed?.();
  };

  // Countdown auto-hide
  useEffect(() => {
    if (!revealed || privacySeconds <= 0) return;
    setLeft(privacySeconds);
    const id = setInterval(() => setLeft((x) => x - 1), 1000);
    return () => clearInterval(id);
  }, [revealed, privacySeconds]);
  useEffect(() => {
    if (!revealed || privacySeconds <= 0) return;
    if (left <= 0) hide();
    else if (left <= 3 && left < privacySeconds) sfx.tick(left === 1);
  }, [left, revealed, privacySeconds, hide]);

  // Hide immediately if the app is backgrounded / screen switched.
  useEffect(() => {
    if (!revealed) return;
    const h = () => document.visibilityState === 'hidden' && hide();
    document.addEventListener('visibilitychange', h);
    window.addEventListener('pagehide', hide);
    return () => {
      document.removeEventListener('visibilitychange', h);
      window.removeEventListener('pagehide', hide);
    };
  }, [revealed, hide]);

  const hint = character
    ? character.kind === 'police'
      ? t('policeHint')
      : character.kind === 'thief'
        ? t('thiefHint')
        : t('normalHint')
    : '';

  return (
    <div className="flex flex-col items-center">
      <p className="font-display text-lg font-semibold text-muted">{t('yourChit', { name: playerName })}</p>
      <motion.div
        className="relative mt-3"
        // The face-down chit rocks gently to invite a tap.
        animate={revealed ? { rotate: 0, y: 0 } : { rotate: [-2.5, 2.5, -2.5], y: [0, -6, 0] }}
        transition={revealed ? { duration: 0.2 } : { repeat: Infinity, duration: 2.2, ease: 'easeInOut' }}
        whileTap={revealed ? undefined : { scale: 0.96 }}
      >
        <Chit
          className="h-[min(50vh,400px)] w-[min(76vw,300px)] cursor-pointer"
          revealed={revealed}
          character={revealed ? character : null}
          onClick={reveal}
          front={
            <FoldedFace
              label={playerName}
              sub={
                <span className="inline-flex items-center gap-1 font-semibold text-leaf">
                  <Hand size={16} /> {t('tapToReveal')}
                </span>
              }
            />
          }
        />
        {revealed && character && <Burst color={roleColor(character.kind, character.icon)} />}
      </motion.div>
      <div className="mt-5 min-h-[120px] w-full text-center">
        <AnimatePresence mode="wait">
          {revealed && character ? (
            <motion.div key="shown" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
              <p className="text-muted">
                {t('youAre')} <b className="text-ink">{cn(character)}</b>. {hint}
              </p>
              <Btn variant="danger" className="mt-3 w-full" onClick={hide}>
                <EyeOff /> {t('hideCharacter')}
                {privacySeconds > 0 && <span className="text-sm font-normal opacity-90">({t('autoHideIn', { s: Math.max(0, left) })})</span>}
              </Btn>
            </motion.div>
          ) : (
            <motion.p key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-sm text-muted">
              {t('onlyYou')}
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
