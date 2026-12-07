import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, Minus, Plus } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { sfx } from '../lib/sound';
import { useT } from '../lib/useT';

type Variant = 'primary' | 'danger' | 'outline' | 'ghost' | 'gold';

const variants: Record<Variant, string> = {
  primary: 'bg-leaf text-leafink shadow-paper active:brightness-95',
  danger: 'bg-maroon text-paper shadow-paper active:brightness-95',
  gold: 'bg-gold text-paper shadow-paper active:brightness-95',
  outline: 'border-2 border-leaf/70 text-leaf bg-card/60 active:bg-leaf/10',
  ghost: 'text-ink/80 active:bg-ink/5',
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
      className={`inline-flex select-none items-center justify-center gap-2 rounded-2xl font-display font-semibold tracking-wide transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40 ${sz} ${variants[variant]} ${className}`}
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
      {footer && <footer className="safe-bottom border-t border-line/60 bg-paper/90 px-4 pt-3 backdrop-blur">{footer}</footer>}
    </div>
  );
}

export function Panel({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`paper-tex rounded-2xl border border-line/70 bg-card p-4 shadow-paper ${className}`}>{children}</section>;
}

export function Modal({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            className="paper-tex w-full max-w-sm rounded-3xl border border-line bg-card p-5 shadow-lift"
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
      onClick={() => onChange(!checked)}
      className={`relative h-8 w-14 shrink-0 rounded-full transition ${checked ? 'bg-leaf' : 'bg-line'}`}
    >
      <motion.span
        layout
        className="absolute top-1 h-6 w-6 rounded-full bg-card shadow"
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
    <div className="flex rounded-xl border border-line bg-paper2/60 p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          onClick={() => {
            sfx.tap();
            onChange(o.value);
          }}
          className={`min-h-[40px] flex-1 rounded-lg px-2 font-display text-sm font-semibold transition ${
            o.value === value ? 'bg-card text-leaf shadow-paper' : 'text-muted'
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
      className={`h-11 w-24 rounded-xl border border-line bg-paper px-3 text-right font-display text-lg font-semibold outline-none focus:border-leaf ${className}`}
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
      className={`h-12 w-full rounded-xl border border-line bg-paper px-4 font-display text-lg outline-none placeholder:text-muted/60 focus:border-leaf ${props.className ?? ''}`}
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
          className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-sm rounded-2xl bg-ink px-4 py-3 text-center text-paper shadow-lift"
        >
          {message}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
