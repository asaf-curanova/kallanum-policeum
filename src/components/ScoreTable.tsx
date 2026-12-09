import { motion } from 'framer-motion';
import { Crown, Medal, Trophy } from 'lucide-react';
import { useEffect } from 'react';
import { rankPlayers } from '../game/engine';
import type { Player } from '../game/types';
import { sfx } from '../lib/sound';
import { useT } from '../lib/useT';
import { CountUp } from './ui';

export function ScoreTable({
  players,
  totals,
  lastRound,
  highlightId,
  quiet,
}: {
  players: Player[];
  totals: Record<string, number>;
  lastRound?: Record<string, number>;
  highlightId?: string;
  /** Skip the counting sounds (the winner fanfare is playing instead). */
  quiet?: boolean;
}) {
  const { t } = useT();
  const ranked = rankPlayers(players, totals);
  const max = Math.max(1, ...ranked.map((r) => r.total));
  const animate = !!lastRound;

  // Totals tick up from the previous round, ending on a coin "ding".
  useEffect(() => {
    if (!animate || quiet) return;
    const ids: ReturnType<typeof setTimeout>[] = [];
    for (let i = 0; i < 9; i++) ids.push(setTimeout(() => sfx.count(), 300 + i * 75));
    ids.push(setTimeout(() => sfx.coin(), 1050));
    return () => ids.forEach(clearTimeout);
    // Only when a new round's scores arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [animate, quiet, JSON.stringify(lastRound)]);

  return (
    <div className="overflow-hidden rounded-2xl border-pop border-edge bg-card shadow-paper">
      <div className="grid grid-cols-[2.5rem_1fr_4.5rem_5rem] gap-1 border-b-pop border-edge bg-leaf px-3 py-2 text-xs font-bold uppercase tracking-wide text-leafink">
        <span>#</span>
        <span>{t('players')}</span>
        <span className="text-right">{t('thisRound')}</span>
        <span className="text-right">{t('total')}</span>
      </div>
      <ul>
        {ranked.map((r, i) => {
          const round = lastRound && r.id in lastRound ? lastRound[r.id] : undefined;
          const leading = r.rank === 1 && r.total > 0;
          return (
            <motion.li
              layout
              key={r.id}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.05 }}
              className={`relative grid grid-cols-[2.5rem_1fr_4.5rem_5rem] items-center gap-1 border-b border-line/60 px-3 py-3 last:border-0 ${
                r.id === highlightId ? 'bg-leaf/10' : ''
              }`}
            >
              {/* score bar */}
              <motion.div
                className={`pointer-events-none absolute inset-y-1 left-0 rounded-r-full ${leading ? 'bg-gold/30' : 'bg-leaf/10'}`}
                initial={{ width: 0 }}
                animate={{ width: `${Math.max(0, (r.total / max) * 100)}%` }}
                transition={{ delay: 0.3, duration: 0.8, ease: 'easeOut' }}
              />
              <span className="relative font-display text-lg font-bold">
                {leading ? <Crown size={22} className="text-gold" /> : r.rank <= 3 && r.total > 0 ? <Medal size={18} className="text-muted" /> : r.rank}
              </span>
              <span className="relative min-w-0">
                <span className="block truncate font-display text-lg font-semibold leading-tight">{r.name}</span>
                {leading && <span className="block font-display text-[11px] font-bold uppercase tracking-wide text-gold">{t('leader')}</span>}
              </span>
              <span className={`relative text-right font-display font-semibold ${round !== undefined && round < 0 ? 'text-maroon' : 'text-leaf'}`}>
                {round !== undefined ? `${round >= 0 ? '+' : ''}${round}` : '–'}
              </span>
              <span className="relative text-right font-display text-xl font-extrabold">
                {round !== undefined ? <CountUp value={r.total} from={r.total - round} delay={300} duration={750} /> : r.total}
              </span>
            </motion.li>
          );
        })}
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
      className="relative mb-4 overflow-hidden rounded-3xl border-pop border-edge bg-gold p-5 text-center text-goldink shadow-lift"
    >
      <div className="sunburst absolute inset-0" />
      <motion.div animate={{ y: [0, -8, 0], rotate: [0, -6, 6, 0] }} transition={{ repeat: Infinity, duration: 2 }} className="relative mx-auto w-fit">
        <Trophy size={60} strokeWidth={1.8} />
      </motion.div>
      <h2 className="relative font-display text-4xl font-extrabold">{top.length > 1 ? t('winners') : t('winner')}</h2>
      <p className="relative mt-1 font-display text-xl font-bold">
        {top.length > 1 ? `${top.map((x) => x.name).join(' & ')} — ${t('tie', { points: top[0].total })}` : t('wins', { name: top[0].name, points: top[0].total })}
      </p>
    </motion.div>
  );
}
