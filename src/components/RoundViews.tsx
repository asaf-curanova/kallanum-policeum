import { AnimatePresence, motion } from 'framer-motion';
import { Search, Siren, Target } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { DealtCharacter, Player } from '../game/types';
import { sfx, vibrate, type SfxName } from '../lib/sound';
import type { MsgKey } from '../lib/i18n';
import { useT } from '../lib/useT';
import { useStore } from '../store/store';
import { Chit, FoldedFace } from './Chit';
import { Burst } from './Confetti';
import { RoleArt } from './RoleArt';
import { Btn, Confirm, CountUp } from './ui';

/** Flashing red/blue light bar. */
function LightBar({ className = '' }: { className?: string }) {
  return (
    <div className={`flex overflow-hidden rounded-full border-2 border-edge ${className}`} aria-hidden>
      <div className="cop-l h-full flex-1 bg-[#E3342B]" />
      <div className="h-full w-1.5 bg-edge" />
      <div className="cop-r h-full flex-1 bg-[#2850D0]" />
    </div>
  );
}

export function PoliceAnnounce({ name }: { name: string }) {
  const { t } = useT();
  return (
    <div className="overflow-hidden rounded-2xl border-pop border-edge bg-card shadow-paper">
      <LightBar className="h-3 rounded-none border-x-0 border-t-0" />
      <div className="flex items-center gap-3 p-3">
        {/* Tap the badge for a siren. */}
        <motion.button
          type="button"
          aria-label={t('sbSiren')}
          onClick={() => sfx.siren()}
          whileTap={{ scale: 0.9 }}
          animate={{ rotate: [0, -6, 6, 0] }}
          transition={{ repeat: Infinity, duration: 2 }}
        >
          <RoleArt icon="shield" kind="police" size={60} />
        </motion.button>
        <div className="min-w-0">
          <p className="text-sm text-muted">{t('policeIs')}</p>
          <p className="truncate font-display text-3xl font-extrabold leading-tight text-leaf">{name}</p>
        </div>
      </div>
    </div>
  );
}

export const BOARD: { key: MsgKey; emoji: string; play: SfxName }[] = [
  { key: 'sbSiren', emoji: '🚨', play: 'siren' },
  { key: 'sbLaugh', emoji: '😈', play: 'laugh' },
  { key: 'sbDrum', emoji: '🥁', play: 'drum' },
  { key: 'sbGasp', emoji: '😱', play: 'gasp' },
  { key: 'sbWhistle', emoji: '📣', play: 'whistle' },
];

/**
 * Buttons anyone can mash while the Police is thinking. With `onPlay` the caller plays
 * the sound itself (online rooms send it to every phone); otherwise it plays here.
 */
export function SoundBoard({ title, onPlay }: { title?: string; onPlay?: (name: SfxName) => void }) {
  const { t } = useT();
  const vibration = useStore((s) => s.settings.vibration);
  return (
    <div className="mt-4">
      <p className="mb-1 text-center font-display text-sm font-semibold text-muted">{title ?? t('soundboard')}</p>
      <div className="grid grid-cols-5 gap-2">
        {BOARD.map((b) => (
          <motion.button
            key={b.key}
            type="button"
            whileTap={{ scale: 0.85, rotate: -8 }}
            onClick={() => {
              if (onPlay) return onPlay(b.play);
              (sfx[b.play] as () => void)();
              vibrate(20, vibration);
            }}
            className="flex flex-col items-center rounded-2xl border-pop border-edge bg-card py-1.5 shadow-paper"
          >
            <span className="text-2xl leading-tight" aria-hidden>
              {b.emoji}
            </span>
            <span className="w-full truncate px-0.5 text-center font-display text-[11px] font-semibold text-muted">{t(b.key)}</span>
          </motion.button>
        ))}
      </div>
    </div>
  );
}

/** Grid of face-down chits; the police taps one and confirms. */
export function SuspectPicker({
  suspects,
  onAccuse,
  disabled,
}: {
  suspects: Player[];
  onAccuse: (id: string) => void;
  disabled?: boolean;
}) {
  const { t } = useT();
  const vibration = useStore((s) => s.settings.vibration);
  const [sel, setSel] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const selName = suspects.find((s) => s.id === sel)?.name ?? '';
  return (
    <>
      <h2 className="mt-5 flex items-center gap-2 font-display text-2xl font-bold">
        <Search size={22} /> {t('whoIsThief')}
      </h2>
      <p className="text-sm text-muted">{t('selectSuspect')}</p>
      <div className="mt-3 grid grid-cols-3 gap-3">
        {suspects.map((p, i) => (
          <motion.button
            key={p.id}
            whileTap={{ scale: 0.93 }}
            initial={{ opacity: 0, y: 20, rotate: 0 }}
            animate={{
              opacity: sel && sel !== p.id ? 0.6 : 1,
              y: sel === p.id ? -8 : 0,
              rotate: sel === p.id ? [0, -5, 5, -3, 0] : 0,
              scale: sel === p.id ? 1.06 : 1,
            }}
            transition={{ delay: sel ? 0 : i * 0.05, duration: 0.35 }}
            disabled={disabled}
            onClick={() => {
              sfx.select();
              vibrate(15, vibration);
              setSel(p.id);
            }}
            className="relative h-32 rounded-[18px]"
            aria-pressed={sel === p.id}
          >
            <FoldedFace small label={p.name} />
            {sel === p.id && (
              <motion.span
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                className="absolute -right-2 -top-2 flex h-9 w-9 items-center justify-center rounded-full border-pop border-edge bg-maroon text-maroonink"
              >
                <Target size={20} />
              </motion.span>
            )}
          </motion.button>
        ))}
      </div>
      <div className="sticky bottom-0 mt-4 pb-2 pt-2">
        <Btn variant="danger" className="w-full" disabled={!sel || disabled} onClick={() => setConfirm(true)}>
          <Siren /> {sel ? t('accuse', { name: selName }) : t('selectSuspect')}
        </Btn>
      </div>
      <Confirm
        open={confirm}
        danger
        title={t('confirmAccuse', { name: selName })}
        body={t('confirmAccuseSub')}
        confirmLabel={t('accuse', { name: selName })}
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          if (sel) onAccuse(sel);
        }}
      />
    </>
  );
}

/** Full-screen drum-roll overlay shown while the result is "investigated". */
export function SuspenseOverlay({ show, accusedName }: { show: boolean; accusedName?: string }) {
  const { t } = useT();
  const vibration = useStore((s) => s.settings.vibration);
  useEffect(() => {
    if (!show) return;
    sfx.suspense();
    vibrate([60, 540, 60, 440, 60, 340, 60, 240, 60], vibration);
  }, [show, vibration]);
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#0d0f2c] text-white"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          {/* police lights washing over the screen */}
          <div className="cop-l absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-[#E3342B]/70 to-transparent" />
          <div className="cop-r absolute inset-y-0 right-0 w-1/2 bg-gradient-to-l from-[#2850D0]/80 to-transparent" />
          <motion.div
            className="relative"
            animate={{ x: [-50, 50, 30, -40, -50], y: [0, -24, 22, 14, 0], rotate: [0, 10, -8, 6, 0] }}
            transition={{ repeat: Infinity, duration: 1.4, ease: 'easeInOut' }}
          >
            <Search size={96} strokeWidth={1.6} />
          </motion.div>
          <p className="relative mt-6 font-display text-3xl font-extrabold">{t('investigating')}</p>
          {accusedName && (
            <motion.p
              className="relative mt-1 font-display text-2xl font-bold text-[#FFDE70]"
              animate={{ scale: [1, 1.12, 1] }}
              transition={{ repeat: Infinity, duration: 0.6 }}
            >
              {accusedName}?
            </motion.p>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function OutcomeBanner({
  correct,
  police,
  thief,
  accused,
  playSound,
}: {
  correct: boolean;
  police: string;
  thief: string;
  accused: string;
  playSound?: boolean;
}) {
  const { t } = useT();
  const vibration = useStore((s) => s.settings.vibration);
  useEffect(() => {
    if (!playSound) return;
    sfx.stamp();
    vibrate(correct ? [80, 40, 60, 40, 60] : [220], vibration);
    const id = setTimeout(() => (correct ? sfx.correct() : sfx.wrong()), 380);
    return () => clearTimeout(id);
  }, [correct, playSound, vibration]);
  return (
    <motion.div
      initial={{ x: 0 }}
      animate={{ x: [0, -8, 8, -5, 5, 0] }}
      transition={{ delay: 0.16, duration: 0.35 }}
      className="relative rounded-3xl border-pop border-edge bg-card p-5 text-center shadow-paper"
    >
      {/* the verdict, slammed down like a rubber stamp */}
      <motion.div
        initial={{ scale: 3.2, opacity: 0, rotate: -18 }}
        animate={{ scale: 1, opacity: 1, rotate: -5 }}
        transition={{ type: 'spring', stiffness: 420, damping: 20 }}
        className={`mx-auto w-fit max-w-full rounded-xl border-4 border-double px-4 py-1 ${correct ? 'border-leaf text-leaf' : 'border-maroon text-maroon'}`}
      >
        <h2 className="font-display text-3xl font-extrabold uppercase leading-tight tracking-wide">{correct ? t('caught') : t('escaped')}</h2>
      </motion.div>
      <motion.div
        className="mt-3 flex items-center justify-center gap-2"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.35 }}
      >
        <motion.div animate={correct ? { x: [0, 10, 0] } : { rotate: [0, -8, 8, 0] }} transition={{ repeat: Infinity, duration: 1.4 }}>
          <RoleArt icon="shield" kind="police" size={46} />
        </motion.div>
        <motion.div animate={correct ? { rotate: [0, -10, 10, 0] } : { x: [0, 18, 0], y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: correct ? 0.8 : 1 }}>
          <RoleArt icon="mask" kind="thief" size={46} />
        </motion.div>
      </motion.div>
      <p className="mt-2 text-[17px]">{correct ? t('caughtSub', { police, thief }) : t('escapedSub', { police, accused, thief })}</p>
      {playSound && <Burst color={correct ? '#1C9455' : '#DC342A'} count={20} radius={190} />}
    </motion.div>
  );
}

/** All chits flip open one after another, with each player's round score. */
export function RevealGrid({
  rows,
}: {
  rows: { id: string; name: string; character: DealtCharacter; score: number; accused?: boolean }[];
}) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (shown >= rows.length) return;
    // The first flip waits for the verdict stamp and its fanfare.
    const id = setTimeout(() => {
      setShown((n) => n + 1);
      sfx.flip();
    }, shown === 0 ? 1300 : 300);
    return () => clearTimeout(id);
  }, [shown, rows.length]);
  return (
    <div className="grid grid-cols-3 gap-3">
      {rows.map((r, i) => {
        const open = i < shown;
        const special = r.character.kind !== 'normal';
        return (
          <motion.div key={r.id} className="flex flex-col items-center" animate={open && special ? { y: [0, -8, 0] } : { y: 0 }} transition={{ duration: 0.4 }}>
            <Chit small className="h-36 w-full" revealed={open} character={r.character} front={<FoldedFace small label={r.name} />} />
            <p className="mt-1.5 w-full truncate text-center font-display font-semibold">{r.name}</p>
            <p className={`font-display text-sm font-extrabold ${r.score < 0 ? 'text-maroon' : 'text-leaf'}`}>
              {open ? (
                <>
                  {r.score >= 0 ? '+' : ''}
                  <CountUp value={r.score} from={0} duration={500} />
                </>
              ) : (
                '…'
              )}
            </p>
          </motion.div>
        );
      })}
    </div>
  );
}
