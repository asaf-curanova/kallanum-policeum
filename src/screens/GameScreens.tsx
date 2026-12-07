import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRight, Flag, Home, ListOrdered, RotateCcw, Search, Smartphone, Trophy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FoldedFace } from '../components/Chit';
import { Confetti } from '../components/Confetti';
import { OutcomeBanner, PoliceAnnounce, RevealGrid, SuspectPicker, SuspenseOverlay } from '../components/RoundViews';
import { ScoreTable, WinnerBanner } from '../components/ScoreTable';
import { SecretReveal } from '../components/SecretReveal';
import { Btn, Confirm, IconBtn, Panel, Screen } from '../components/ui';
import { sfx } from '../lib/sound';
import { useT } from '../lib/useT';
import { limitReached, useStore } from '../store/store';

function useGameOrMenu() {
  const game = useStore((s) => s.game);
  const go = useStore((s) => s.go);
  useEffect(() => {
    if (!game) go('menu');
  }, [game, go]);
  return game;
}

/* ---------------- Shuffle animation ---------------- */

export function Shuffle() {
  const { t } = useT();
  const game = useGameOrMenu();
  const go = useStore((s) => s.go);
  useEffect(() => {
    sfx.paper();
    const a = setTimeout(() => sfx.paper(), 700);
    const b = setTimeout(() => go('reveal'), 1900);
    return () => {
      clearTimeout(a);
      clearTimeout(b);
    };
  }, [go]);
  if (!game) return null;
  const n = game.players.length;
  return (
    <div className="flex h-full flex-col items-center justify-center p-6">
      <div className="relative h-56 w-64">
        {Array.from({ length: n }, (_, i) => (
          <motion.div
            key={i}
            className="absolute left-1/2 top-1/2 h-28 w-20"
            style={{ marginLeft: -40, marginTop: -56 }}
            initial={{ x: 0, y: 0, rotate: 0 }}
            animate={{
              x: [0, (i % 2 ? 1 : -1) * (40 + i * 6), 0, (i - n / 2) * 18],
              y: [0, -20 + i * 4, 0, Math.abs(i - n / 2) * 6],
              rotate: [0, (i % 2 ? 1 : -1) * 25, 0, (i - n / 2) * 8],
            }}
            transition={{ duration: 1.6, times: [0, 0.35, 0.65, 1], ease: 'easeInOut' }}
          >
            <FoldedFace small />
          </motion.div>
        ))}
      </div>
      <p className="mt-6 font-display text-xl text-muted">{t('shuffling')}</p>
      <p className="font-display text-lg font-bold text-leaf">
        {t('roundShort')} {game.round}
      </p>
    </div>
  );
}

/* ---------------- Pass-and-play reveal ---------------- */

export function RevealPhase() {
  const { t } = useT();
  const game = useGameOrMenu();
  const markViewed = useStore((s) => s.markViewed);
  const beginInvestigation = useStore((s) => s.beginInvestigation);
  const go = useStore((s) => s.go);
  const [stage, setStage] = useState<'handoff' | 'card'>('handoff');
  const [justHidden, setJustHidden] = useState(false);
  // Remember who is holding the phone so a re-render cannot swap the chit mid-reveal.
  const activeId = useRef<string | null>(null);

  if (!game) return null;
  if (game.phase !== 'reveal') {
    return null;
  }
  const next = game.players.find((p) => !game.viewed.includes(p.id));
  const done = game.viewed.length;
  const total = game.players.length;

  const holder = stage === 'card' ? game.players.find((p) => p.id === activeId.current) : undefined;
  const holderCard = holder ? game.assignments.find((a) => a.playerId === holder.id)?.character ?? null : null;

  return (
    <Screen
      title={`${t('roundShort')} ${game.round}`}
      right={
        <IconBtn label={t('mainMenu')} onClick={() => go('menu')}>
          <Home size={22} />
        </IconBtn>
      }
    >
      <div className="mb-4">
        <div className="flex justify-between text-sm text-muted">
          <span>{t('viewedCount', { done, total })}</span>
        </div>
        <div className="mt-1 flex gap-1">
          {game.players.map((p) => (
            <div key={p.id} className={`h-2 flex-1 rounded-full ${game.viewed.includes(p.id) ? 'bg-leaf' : 'bg-line'}`} />
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        {stage === 'card' && holder ? (
          <motion.div key={'card-' + holder.id} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }}>
            <SecretReveal
              playerName={holder.name}
              character={holderCard}
              onRevealed={() => markViewed(holder.id)}
              onHidden={() => {
                // If they never tapped reveal, still count them as having had their turn only once revealed.
                activeId.current = null;
                setJustHidden(true);
                setStage('handoff');
              }}
            />
          </motion.div>
        ) : next ? (
          <motion.div key={'handoff-' + next.id} initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} className="flex flex-col items-center pt-4 text-center">
            {justHidden && <p className="mb-2 rounded-full bg-leaf/10 px-3 py-1 font-display font-semibold text-leaf">{t('hidden')}</p>}
            <motion.div animate={{ x: [0, 14, 0] }} transition={{ repeat: Infinity, duration: 1.6 }} className="text-maroon">
              <Smartphone size={72} strokeWidth={1.5} />
            </motion.div>
            <p className="mt-4 font-display text-xl text-muted">{t('passPhoneTo')}</p>
            <p className="font-display text-5xl font-extrabold text-leaf">{next.name}</p>
            <p className="mt-3 text-muted">{t('onlyYou')}</p>
            <Btn
              className="mt-8 w-full"
              onClick={() => {
                sfx.paper();
                activeId.current = next.id;
                setJustHidden(false);
                setStage('card');
              }}
            >
              {t('iAm', { name: next.name })}
            </Btn>
          </motion.div>
        ) : (
          <motion.div key="all" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center pt-6 text-center">
            <Search size={72} className="text-leaf" strokeWidth={1.5} />
            <h2 className="mt-3 font-display text-3xl font-bold">{t('everyoneSeen')}</h2>
            <Btn className="mt-8 w-full" onClick={beginInvestigation}>
              {t('beginInvestigation')} <ChevronRight />
            </Btn>
          </motion.div>
        )}
      </AnimatePresence>
    </Screen>
  );
}

/* ---------------- Investigation ---------------- */

export function InvestigationPhase() {
  const { t } = useT();
  const game = useGameOrMenu();
  const accuse = useStore((s) => s.accuse);
  const go = useStore((s) => s.go);
  const [suspense, setSuspense] = useState<string | null>(null);
  if (!game) return null;
  const police = game.assignments.find((a) => a.character.kind === 'police')!;
  const policePlayer = game.players.find((p) => p.id === police.playerId)!;
  const suspects = game.players.filter((p) => p.id !== police.playerId);

  return (
    <Screen
      title={t('investigation')}
      right={
        <IconBtn label={t('mainMenu')} onClick={() => go('menu')}>
          <Home size={22} />
        </IconBtn>
      }
    >
      <PoliceAnnounce name={policePlayer.name} />
      <p className="mt-2 text-center text-muted">{t('policeAnnounce', { name: policePlayer.name })}</p>
      <SuspectPicker
        suspects={suspects}
        disabled={!!suspense}
        onAccuse={(id) => {
          setSuspense(game.players.find((p) => p.id === id)?.name ?? '');
          setTimeout(() => {
            const out = accuse(id);
            setSuspense(null);
            if (out) go('result');
          }, 2200);
        }}
      />
      <SuspenseOverlay show={!!suspense} accusedName={suspense ?? undefined} />
    </Screen>
  );
}

/* ---------------- Round result ---------------- */

export function ResultPhase() {
  const { t } = useT();
  const game = useGameOrMenu();
  const showScoreboard = useStore((s) => s.showScoreboard);
  if (!game || !game.outcome) return null;
  const o = game.outcome;
  const name = (id: string) => game.players.find((p) => p.id === id)?.name ?? '?';
  const rows = game.players.map((p) => ({
    id: p.id,
    name: p.name,
    character: game.assignments.find((a) => a.playerId === p.id)!.character,
    score: o.scores[p.id] ?? 0,
  }));
  return (
    <Screen title={t('roundResult', { n: game.round })} footer={<Btn className="w-full" onClick={showScoreboard}><ListOrdered /> {t('scoreboard')}</Btn>}>
      <OutcomeBanner playSound={game.phase === 'result'} correct={o.correct} police={name(o.policeId)} thief={name(o.thiefId)} accused={name(o.accusedId)} />
      <div className="mt-5">
        <RevealGrid rows={rows} />
      </div>
    </Screen>
  );
}

/* ---------------- Scoreboard ---------------- */

export function ScoreboardPhase() {
  const { t, cn } = useT();
  const game = useGameOrMenu();
  const { nextRound, endGame, restartGame, go } = useStore.getState();
  const [confirm, setConfirm] = useState<'end' | 'restart' | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const celebrated = useRef(false);

  const finished = game?.phase === 'finished';
  const atLimit = game ? limitReached(game) : false;

  useEffect(() => {
    if (game && atLimit && !finished) endGame();
  }, [game, atLimit, finished, endGame]);
  useEffect(() => {
    if (finished && !celebrated.current) {
      celebrated.current = true;
      sfx.celebrate();
    }
  }, [finished]);

  if (!game) return null;
  const last = game.rounds[game.rounds.length - 1];

  return (
    <Screen
      title={t('scoreboard')}
      right={
        <IconBtn label={t('mainMenu')} onClick={() => go('menu')}>
          <Home size={22} />
        </IconBtn>
      }
      footer={
        finished ? (
          <div className="grid grid-cols-2 gap-3">
            <Btn size="md" onClick={restartGame}>
              <RotateCcw size={18} /> {t('rematch')}
            </Btn>
            <Btn size="md" variant="outline" onClick={() => go('players')}>
              {t('newGame')}
            </Btn>
            <Btn size="md" variant="ghost" className="col-span-2" onClick={() => go('menu')}>
              <Home size={18} /> {t('mainMenu')}
            </Btn>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Btn className="col-span-2" onClick={nextRound}>
              {t('nextRound')} <ChevronRight />
            </Btn>
            <Btn size="md" variant="outline" onClick={() => setConfirm('end')}>
              <Flag size={18} /> {t('endGame')}
            </Btn>
            <Btn size="md" variant="outline" onClick={() => setConfirm('restart')}>
              <RotateCcw size={18} /> {t('restart')}
            </Btn>
          </div>
        )
      }
    >
      {finished && <Confetti />}
      {finished && <WinnerBanner players={game.players} totals={game.totals} />}
      <p className="mb-2 font-display text-muted">
        {game.config.roundsLimit > 0 ? t('roundsOf', { n: game.rounds.length, total: game.config.roundsLimit }) : t('roundsPlayed', { n: game.rounds.length })}
      </p>
      <ScoreTable players={game.players} totals={game.totals} lastRound={last?.scores} />

      {game.rounds.length > 0 && (
        <div className="mt-4">
          <Btn variant="ghost" size="md" className="w-full" onClick={() => setShowHistory((v) => !v)}>
            <Trophy size={18} /> {t('roundHistory')}
          </Btn>
          {showHistory && (
            <Panel className="mt-2 overflow-x-auto !p-0">
              <table className="w-full min-w-max text-sm">
                <thead>
                  <tr className="border-b border-line bg-paper2/60 text-muted">
                    <th className="px-3 py-2 text-left">{t('players')}</th>
                    {game.rounds.map((r) => (
                      <th key={r.round} className="px-2 py-2 text-right">
                        R{r.round}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {game.players.map((p) => (
                    <tr key={p.id} className="border-b border-line/40 last:border-0">
                      <td className="px-3 py-2 font-semibold">{p.name}</td>
                      {game.rounds.map((r) => {
                        const ch = r.assignments.find((a) => a.playerId === p.id)?.character;
                        return (
                          <td key={r.round} className="px-2 py-2 text-right">
                            <div className="font-display font-bold">{r.scores[p.id]}</div>
                            <div className="text-[11px] text-muted">{ch ? cn(ch) : ''}</div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          )}
        </div>
      )}

      <Confirm
        open={confirm === 'end'}
        title={t('endGame')}
        body={t('endConfirm')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          endGame();
        }}
      />
      <Confirm
        open={confirm === 'restart'}
        danger
        title={t('restart')}
        body={t('restartConfirm')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          restartGame();
        }}
      />
    </Screen>
  );
}
