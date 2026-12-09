import { motion } from 'framer-motion';
import { useMemo } from 'react';

const COLORS = ['#283EC4', '#DC342A', '#EE800C', '#FFDE70', '#1C9455', '#DB4C8E', '#0B93C9'];

/** Paper-confetti burst for winner celebrations. */
export function Confetti({ pieces = 70 }: { pieces?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: pieces }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        delay: Math.random() * 0.8,
        dur: 2.4 + Math.random() * 1.8,
        rot: (Math.random() - 0.5) * 900,
        drift: (Math.random() - 0.5) * 120,
        w: 6 + Math.random() * 8,
        h: 8 + Math.random() * 12,
        color: COLORS[i % COLORS.length],
      })),
    [pieces],
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden>
      {bits.map((b) => (
        <motion.span
          key={b.id}
          className="absolute top-0 rounded-[2px]"
          style={{ left: `${b.x}%`, width: b.w, height: b.h, background: b.color }}
          initial={{ y: -40, x: 0, rotate: 0, opacity: 1 }}
          animate={{ y: '110vh', x: b.drift, rotate: b.rot, opacity: [1, 1, 0.8] }}
          transition={{ duration: b.dur, delay: b.delay, ease: 'easeIn' }}
        />
      ))}
    </div>
  );
}

/** Sparks flying out from the centre of the parent (which must be `relative`). */
export function Burst({ color, count = 16, radius = 170 }: { color: string; count?: number; radius?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.3;
        const r = radius * (0.65 + Math.random() * 0.5);
        return { id: i, x: Math.cos(a) * r, y: Math.sin(a) * r, s: 8 + Math.random() * 10, alt: i % 3 === 0 };
      }),
    [count, radius],
  );
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 z-10" aria-hidden>
      {bits.map((b) => (
        <motion.span
          key={b.id}
          className={`absolute ${b.alt ? 'rounded-full' : 'rotate-45 rounded-[2px]'}`}
          style={{ width: b.s, height: b.s, marginLeft: -b.s / 2, marginTop: -b.s / 2, background: b.alt ? '#FFDE70' : color }}
          initial={{ x: 0, y: 0, scale: 0.2, opacity: 1 }}
          animate={{ x: b.x, y: b.y, scale: [0.2, 1.2, 0], opacity: [1, 1, 0] }}
          transition={{ duration: 0.85, ease: 'easeOut' }}
        />
      ))}
    </div>
  );
}
