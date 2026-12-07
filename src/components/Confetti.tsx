import { motion } from 'framer-motion';
import { useMemo } from 'react';

const COLORS = ['#1f4d3a', '#7a1f2b', '#b8860b', '#e8d9b0', '#3f7d5f', '#c0392b'];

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
