import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Search, Siren, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { DealtCharacter, Player } from '../game/types';
import { sfx, vibrate } from '../lib/sound';
import { useT } from '../lib/useT';
import { useStore } from '../store/store';
import { Chit, FoldedFace } from './Chit';
import { RoleArt } from './RoleArt';
import { Btn, Confirm } from './ui';

export function PoliceAnnounce({ name }: { name: string }) {
  const { t } = useT();
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-leaf/40 bg-leaf/10 p-3">
      <motion.div animate={{ rotate: [0, -6, 6, 0] }} transition={{ repeat: Infinity, duration: 2 }}>
        <RoleArt icon="shield" kind="police" size={56} />
      </motion.div>
      <div>
        <p className="text-sm text-muted">{t('policeIs')}</p>
        <p className="font-display text-2xl font-extrabold text-leaf">{name}</p>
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
        {suspects.map((p) => (
          <motion.button
            key={p.id}
            whileTap={{ scale: 0.95 }}
            animate={{ y: sel === p.id ? -6 : 0, rotate: sel === p.id ? -2 : 0 }}
            disabled={disabled}
            onClick={() => {
              sfx.flip();
              setSel(p.id);
            }}
            className={`h-32 rounded-[18px] ${sel === p.id ? 'ring-4 ring-maroon ring-offset-2 ring-offset-paper' : ''}`}
            aria-pressed={sel === p.id}
          >
            <FoldedFace small label={p.name} />
          </motion.button>
        ))}
      </div>
      <div className="sticky bottom-0 mt-4 bg-paper/90 pb-2 pt-2 backdrop-blur">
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
  useEffect(() => {
    if (show) sfx.suspense();
  }, [show]);
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-ink/80 text-paper"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          <motion.div animate={{ scale: [1, 1.15, 1], rotate: [0, -10, 10, 0] }} transition={{ repeat: Infinity, duration: 0.7 }}>
            <Search size={88} strokeWidth={1.5} />
          </motion.div>
          <p className="mt-4 font-display text-3xl font-bold">{t('investigating')}</p>
          {accusedName && <p className="mt-1 font-display text-xl opacity-80">{accusedName}?</p>}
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
  const played = useRef(false);
  useEffect(() => {
    if (!playSound || played.current) return;
    played.current = true;
    if (correct) sfx.correct();
    else sfx.wrong();
    vibrate(correct ? [60, 40, 60] : [200], vibration);
  }, [correct, playSound, vibration]);
  return (
    <motion.div
      initial={{ scale: 0.5, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 200, damping: 14 }}
      className={`rounded-3xl border-2 p-5 text-center ${correct ? 'border-leaf/50 bg-leaf/10' : 'border-maroon/50 bg-maroon/10'}`}
    >
      {correct ? <CheckCircle2 size={52} className="mx-auto text-leaf" /> : <XCircle size={52} className="mx-auto text-maroon" />}
      <h2 className={`mt-1 font-display text-3xl font-extrabold ${correct ? 'text-leaf' : 'text-maroon'}`}>{correct ? t('caught') : t('escaped')}</h2>
      <p className="mt-1 text-[17px]">{correct ? t('caughtSub', { police, thief }) : t('escapedSub', { police, accused, thief })}</p>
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
    const id = setTimeout(() => {
      setShown((n) => n + 1);
      sfx.flip();
    }, shown === 0 ? 600 : 260);
    return () => clearTimeout(id);
  }, [shown, rows.length]);
  return (
    <div className="grid grid-cols-3 gap-3">
      {rows.map((r, i) => (
        <div key={r.id} className="flex flex-col items-center">
          <Chit small className="h-36 w-full" revealed={i < shown} character={r.character} front={<FoldedFace small label={r.name} />} />
          <p className="mt-1 w-full truncate text-center font-display font-semibold">{r.name}</p>
          <p className={`font-display text-sm font-bold ${r.score < 0 ? 'text-maroon' : 'text-leaf'}`}>
            {i < shown ? `${r.score >= 0 ? '+' : ''}${r.score}` : '…'}
          </p>
        </div>
      ))}
    </div>
  );
}
