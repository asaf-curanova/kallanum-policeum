import { motion } from 'framer-motion';
import { Crown, Medal } from 'lucide-react';
import { rankPlayers } from '../game/engine';
import type { Player } from '../game/types';
import { useT } from '../lib/useT';

export function ScoreTable({
  players,
  totals,
  lastRound,
  highlightId,
}: {
  players: Player[];
  totals: Record<string, number>;
  lastRound?: Record<string, number>;
  highlightId?: string;
}) {
  const { t } = useT();
  const ranked = rankPlayers(players, totals);
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-card shadow-paper">
      <div className="grid grid-cols-[2.5rem_1fr_4.5rem_5rem] gap-1 border-b border-line bg-paper2/70 px-3 py-2 text-xs font-semibold uppercase tracking-wide text-muted">
        <span>#</span>
        <span>{t('players')}</span>
        <span className="text-right">{t('thisRound')}</span>
        <span className="text-right">{t('total')}</span>
      </div>
      <ul>
        {ranked.map((r, i) => (
          <motion.li
            layout
            key={r.id}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05 }}
            className={`grid grid-cols-[2.5rem_1fr_4.5rem_5rem] items-center gap-1 border-b border-line/50 px-3 py-3 last:border-0 ${
              r.id === highlightId ? 'bg-leaf/10' : ''
            }`}
          >
            <span className="font-display text-lg font-bold">
              {r.rank === 1 && r.total > 0 ? <Crown size={20} className="text-gold" /> : r.rank <= 3 && r.total > 0 ? <Medal size={18} className="text-muted" /> : r.rank}
            </span>
            <span className="truncate font-display text-lg font-semibold">{r.name}</span>
            <span className={`text-right font-display ${lastRound && (lastRound[r.id] ?? 0) < 0 ? 'text-maroon' : 'text-leaf'}`}>
              {lastRound && r.id in lastRound ? `${lastRound[r.id] >= 0 ? '+' : ''}${lastRound[r.id]}` : '–'}
            </span>
            <span className="text-right font-display text-xl font-extrabold">{r.total}</span>
          </motion.li>
        ))}
      </ul>
    </div>
  );
}

export function WinnerBanner({ players, totals }: { players: Player[]; totals: Record<string, number> }) {
  const { t } = useT();
  const ranked = rankPlayers(players, totals);
  const top = ranked.filter((r) => r.rank === 1);
  if (!top.length) return null;
  return (
    <motion.div
      initial={{ scale: 0.6, opacity: 0, rotate: -4 }}
      animate={{ scale: 1, opacity: 1, rotate: 0 }}
      transition={{ type: 'spring', stiffness: 160, damping: 12 }}
      className="paper-tex mb-4 rounded-3xl border-2 border-gold/60 bg-card p-5 text-center shadow-lift"
    >
      <motion.div animate={{ rotate: [0, -8, 8, 0] }} transition={{ repeat: Infinity, duration: 2.4 }} className="mx-auto w-fit">
        <Crown size={56} className="text-gold" strokeWidth={1.6} />
      </motion.div>
      <h2 className="font-display text-3xl font-extrabold text-leaf">{top.length > 1 ? t('winners') : t('winner')}</h2>
      <p className="mt-1 font-display text-xl font-semibold">
        {top.length > 1 ? `${top.map((x) => x.name).join(' & ')} — ${t('tie', { points: top[0].total })}` : t('wins', { name: top[0].name, points: top[0].total })}
      </p>
    </motion.div>
  );
}
