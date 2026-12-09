import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronLeft, HelpCircle, Minus, Plus, Volume2, VolumeX } from 'lucide-react';
import { forwardRef, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { sfx } from '../lib/sound';
import { useT } from '../lib/useT';
import { useStore } from '../store/store';

type Variant = 'primary' | 'danger' | 'outline' | 'ghost' | 'gold';

/** Thick outline + hard shadow; the button sinks into its shadow when pressed. */
const POP = 'border-pop border-edge shadow-paper active:translate-x-[2px] active:translate-y-[3px] active:shadow-none';

const variants: Record<Variant, string> = {
  primary: `bg-leaf text-leafink ${POP}`,
  danger: `bg-maroon text-maroonink ${POP}`,
  gold: `bg-gold text-goldink ${POP}`,
  outline: `bg-card text-leaf ${POP}`,
  ghost: 'text-ink/80 active:bg-ink/10',
};

export function Btn({
  variant = 'primary',
  size = 'lg',
  className = '',
  children,
  onClick,
  silent,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'md' | 'lg'; silent?: boolean }) {
  const sz = size === 'lg' ? 'min-h-[56px] px-6 text-lg' : 'min-h-[44px] px-4 text-base';
  return (
    <button
      {...rest}
      onClick={(e) => {
        if (!silent) sfx.tap();
        onClick?.(e);
      }}
      className={`inline-flex select-none items-center justify-center gap-2 rounded-2xl font-display font-bold tracking-wide transition-[transform,box-shadow,filter] duration-100 disabled:pointer-events-none disabled:opacity-40 ${sz} ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function IconBtn({ label, children, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      aria-label={label}
      title={label}
      {...rest}
      className={`inline-flex h-11 w-11 items-center justify-center rounded-full text-ink/80 transition active:scale-95 active:bg-ink/10 disabled:opacity-30 ${className}`}
    >
      {children}
    </button>
  );
}

export function Screen({
  title,
  onBack,
  right,
  children,
  footer,
  className = '',
}: {
  title?: ReactNode;
  onBack?: () => void;
  right?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
}) {
  const { t } = useT();
  return (
    <div className="mx-auto flex h-full w-full max-w-md flex-col">
      {(title || onBack || right) && (
        <header className="safe-top flex items-center gap-1 px-3 pb-2">
          {onBack ? (
            <IconBtn label={t('back')} onClick={onBack}>
              <ChevronLeft size={26} />
            </IconBtn>
          ) : (
            <span className="w-2" />
          )}
          <h1 className="flex-1 truncate font-display text-2xl font-bold">{title}</h1>
          {right}
        </header>
      )}
      <main className={`flex-1 overflow-y-auto px-4 pb-4 ${className}`}>{children}</main>
      {footer && <footer className="safe-bottom border-t-pop border-edge bg-paper2 px-4 pt-3">{footer}</footer>}
    </div>
  );
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`paper-tex rounded-2xl border-pop border-edge bg-card p-4 shadow-paper ${className}`}>{children}</section>;
}

export function Modal({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-4 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            className="paper-tex max-h-[85vh] w-full max-w-sm overflow-y-auto rounded-3xl border-pop border-edge bg-card p-5 shadow-lift"
            initial={{ y: 40, scale: 0.96 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 40, scale: 0.96 }}
            onClick={(e) => e.stopPropagation()}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Confirm({
  open,
  title,
  body,
  confirmLabel,
  danger,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: ReactNode;
  body?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useT();
  return (
    <Modal open={open} onClose={onCancel}>
      <h2 className="font-display text-xl font-bold">{title}</h2>
      {body && <p className="mt-2 text-muted">{body}</p>}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Btn variant="outline" size="md" onClick={onCancel}>
          {t('cancel')}
        </Btn>
        <Btn variant={danger ? 'danger' : 'primary'} size="md" onClick={onConfirm}>
          {confirmLabel ?? t('confirm')}
        </Btn>
      </div>
    </Modal>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => {
        if (checked) sfx.toggleOff();
        onChange(!checked);
        // Played after the change so switching sound back on is audible.
        if (!checked) setTimeout(() => sfx.toggleOn(), 0);
      }}
      className={`relative h-8 w-14 shrink-0 rounded-full border-pop border-edge transition ${checked ? 'bg-leaf' : 'bg-line'}`}
    >
      <motion.span
        layout
        className="absolute top-[3px] h-5 w-5 rounded-full border-2 border-edge bg-card"
        style={{ left: checked ? 28 : 4 }}
      />
    </button>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex rounded-xl border-pop border-edge bg-paper2/60 p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          onClick={() => {
            sfx.select();
            onChange(o.value);
          }}
          className={`min-h-[40px] flex-1 rounded-lg px-2 font-display text-sm font-semibold transition ${
            o.value === value ? 'bg-leaf text-leafink' : 'text-muted'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function NumberInput({
  value,
  onChange,
  label,
  className = '',
}: {
  value: number;
  onChange: (n: number) => void;
  label: string;
  className?: string;
}) {
  return (
    <input
      type="number"
      inputMode="numeric"
      aria-label={label}
      value={Number.isFinite(value) ? value : ''}
      onChange={(e) => {
        const n = e.target.value === '' || e.target.value === '-' ? 0 : Math.trunc(Number(e.target.value));
        onChange(Number.isFinite(n) ? n : 0);
      }}
      onFocus={(e) => e.target.select()}
      className={`h-11 w-24 rounded-xl border-pop border-edge bg-card px-3 text-right font-display text-lg font-semibold outline-none focus:border-leaf ${className}`}
    />
  );
}

export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
  disabled,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center gap-1" aria-label={label}>
      <IconBtn label="-" disabled={disabled || value <= min} onClick={() => onChange(value - 1)} className="h-9 w-9 border border-line">
        <Minus size={16} />
      </IconBtn>
      <span className="w-7 text-center font-display text-lg font-bold">{value}</span>
      <IconBtn label="+" disabled={disabled || value >= max} onClick={() => onChange(value + 1)} className="h-9 w-9 border border-line">
        <Plus size={16} />
      </IconBtn>
    </div>
  );
}

export const TextInput = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function TextInput(props, ref) {
  return (
    <input
      ref={ref}
      {...props}
      className={`h-12 w-full rounded-xl border-pop border-edge bg-card px-4 font-display text-lg outline-none placeholder:text-muted/60 focus:border-leaf focus:ring-2 focus:ring-leaf/40 ${props.className ?? ''}`}
    />
  );
});

export function Toast({ message }: { message: string | null }) {
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          initial={{ y: 30, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 30, opacity: 0 }}
          className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-sm rounded-2xl border-pop border-edge bg-ink px-4 py-3 text-center font-display font-semibold text-paper shadow-paper"
        >
          {message}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** Where the players are in a round: Chits → Find thief → Result → Scores. */
export function GameSteps({ current }: { current: 0 | 1 | 2 | 3 }) {
  const { t } = useT();
  const steps = [t('stepChits'), t('stepFind'), t('stepResult'), t('stepScores')];
  return (
    <ol className="mb-4 flex items-center gap-1" aria-label={t('stepOf', { n: current + 1, total: steps.length })}>
      {steps.map((label, i) => (
        <li
          key={label}
          aria-current={i === current ? 'step' : undefined}
          className={`flex min-w-0 flex-1 items-center justify-center gap-1 rounded-full border-2 px-1.5 py-1 font-display text-xs font-bold transition ${
            i === current ? 'border-edge bg-leaf text-leafink' : i < current ? 'border-transparent bg-leaf/15 text-leaf' : 'border-transparent bg-ink/5 text-muted'
          }`}
        >
          {i < current ? <Check size={12} strokeWidth={3} className="shrink-0" /> : <span className="shrink-0 opacity-70">{i + 1}</span>}
          <span className="truncate">{label}</span>
        </li>
      ))}
    </ol>
  );
}

const RULE_KEYS = ['rules1', 'rules2', 'rules3', 'rules4', 'rules5', 'rules6'] as const;

export function RulesList() {
  const { t } = useT();
  return (
    <ol className="space-y-2">
      {RULE_KEYS.map((k, i) => (
        <li key={k} className="flex gap-3">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-edge bg-gold font-display text-sm font-bold text-goldink">{i + 1}</span>
          <p className="leading-snug">{t(k)}</p>
        </li>
      ))}
    </ol>
  );
}

/** "?" button that opens the rules without leaving the game. */
export function HelpButton() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconBtn
        label={t('help')}
        onClick={() => {
          sfx.open();
          setOpen(true);
        }}
      >
        <HelpCircle size={22} />
      </IconBtn>
      <Modal open={open} onClose={() => setOpen(false)}>
        <h2 className="mb-3 font-display text-2xl font-extrabold text-leaf">{t('rulesTitle')}</h2>
        <RulesList />
        <Btn className="mt-4 w-full" size="md" onClick={() => setOpen(false)}>
          {t('gotIt')}
        </Btn>
      </Modal>
    </>
  );
}

/** One-tap mute. */
export function SoundToggle() {
  const { t } = useT();
  const sound = useStore((s) => s.settings.sound);
  const update = useStore((s) => s.updateSettings);
  return (
    <IconBtn
      label={sound ? t('soundOn') : t('soundOff')}
      aria-pressed={sound}
      onClick={() => {
        update({ sound: !sound });
        if (!sound) setTimeout(() => sfx.toggleOn(), 0);
      }}
    >
      {sound ? <Volume2 size={22} /> : <VolumeX size={22} className="text-maroon" />}
    </IconBtn>
  );
}

/** Number that counts up (or down) to its value. */
export function CountUp({ value, from, duration = 800, delay = 0 }: { value: number; from?: number; duration?: number; delay?: number }) {
  const start = useRef(from ?? value);
  const [shown, setShown] = useState(start.current);
  useEffect(() => {
    const a = start.current;
    if (a === value) {
      setShown(value);
      return;
    }
    let raf = 0;
    let t0 = 0;
    const step = (now: number) => {
      if (!t0) t0 = now + delay;
      const k = Math.min(1, Math.max(0, (now - t0) / duration));
      setShown(Math.round(a + (value - a) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step);
      else start.current = value;
    };
    raf = requestAnimationFrame(step);
    // Hidden tabs do not run animation frames; never leave a stale number behind.
    const safety = setTimeout(() => {
      start.current = value;
      setShown(value);
    }, duration + delay + 400);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(safety);
    };
  }, [value, duration, delay]);
  return <>{shown}</>;
}
