import { AnimatePresence, motion } from 'framer-motion';
import { ChevronRight, Flag, Home, ListOrdered, RotateCcw, Search, Smartphone, Trophy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FoldedFace } from '../components/Chit';
import { Confetti } from '../components/Confetti';
import { OutcomeBanner, PoliceAnnounce, RevealGrid, SoundBoard, SuspectPicker, SuspenseOverlay } from '../components/RoundViews';
import { ScoreTable, WinnerBanner } from '../components/ScoreTable';
import { SecretReveal } from '../components/SecretReveal';
import { Btn, Confirm, GameSteps, HelpButton, IconBtn, Panel, Screen } from '../components/ui';
import { sfx, vibrate } from '../lib/sound';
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

/* ---------------- Shuffle: tap the pile to mix the chits ---------------- */

const TAPS = 3;
type Pose = { x: number; y: number; r: number };
const rnd = (n: number) => (Math.random() - 0.5) * 2 * n;
const pile = (n: number): Pose[] => Array.from({ length: n }, () => ({ x: rnd(14), y: rnd(10), r: rnd(14) }));
const scatter = (n: number): Pose[] => Array.from({ length: n }, () => ({ x: rnd(100), y: rnd(80), r: rnd(70) }));
const fan = (n: number): Pose[] =>
  Array.from({ length: n }, (_, i) => {
    const k = i - (n - 1) / 2;
    return { x: k * (210 / n), y: Math.abs(k) * 7, r: k * (50 / n) };
  });

export function Shuffle() {
  const { t } = useT();
  const game = useGameOrMenu();
  const go = useStore((s) => s.go);
  const vibration = useStore((s) => s.settings.vibration);
  const n = game?.players.length ?? 0;
  const [poses, setPoses] = useState<Pose[]>(() => pile(n));
  const [taps, setTaps] = useState(0);
  const [dealing, setDealing] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => {
    sfx.paper();
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));

  const deal = () => {
    if (dealing) return;
    setDealing(true);
    setPoses(fan(n));
    for (let i = 0; i < Math.min(n, 6); i++) later(() => sfx.deal(), i * 90);
    later(() => go('reveal'), 1150);
  };
  const shake = () => {
    if (dealing) return;
    sfx.shuffle();
    vibrate(25, vibration);
    setPoses(scatter(n));
    const next = taps + 1;
    setTaps(next);
    later(() => (next >= TAPS ? deal() : setPoses(pile(n))), 330);
  };

  if (!game) return null;
  return (
    <div className="flex h-full flex-col items-center justify-center p-6">
      <p className="rounded-full border-pop border-edge bg-card px-4 py-1 font-display text-lg font-bold text-leaf shadow-paper">
        {t('roundShort')} {game.round}
      </p>
      <motion.button
        type="button"
        data-shuffle
        aria-label={t('tapToShuffle')}
        disabled={dealing}
        onClick={shake}
        className="relative mt-2 h-72 w-full max-w-xs"
        animate={taps === 0 && !dealing ? { scale: [1, 1.06, 1] } : { scale: 1 }}
        transition={taps === 0 && !dealing ? { repeat: Infinity, duration: 1.3 } : { duration: 0.2 }}
      >
        {poses.map((pose, i) => (
          <motion.div
            key={i}
            className="absolute left-1/2 top-1/2 h-28 w-20"
            style={{ marginLeft: -40, marginTop: -56 }}
            animate={{ x: pose.x, y: pose.y, rotate: pose.r }}
            transition={{ type: 'spring', stiffness: 260, damping: 17 }}
          >
            <FoldedFace small />
          </motion.div>
        ))}
      </motion.button>
      <p className="mt-2 text-center font-display text-2xl font-extrabold">
        {dealing ? t('dealing') : taps === 0 ? t('tapToShuffle') : t('shuffleMore', { n: TAPS - taps })}
      </p>
      <div className="mt-3 flex gap-2" aria-hidden>
        {Array.from({ length: TAPS }, (_, i) => (
          <motion.span
            key={i}
            animate={{ scale: i < taps ? [1, 1.5, 1] : 1 }}
            className={`h-4 w-4 rounded-full border-2 border-edge ${i < taps ? 'bg-leaf' : 'bg-card'}`}
          />
        ))}
      </div>
      <Btn variant="ghost" size="md" className="mt-4" disabled={dealing} onClick={deal}>
        {t('skip')} <ChevronRight size={18} />
      </Btn>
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
        <>
          <HelpButton />
          <IconBtn label={t('mainMenu')} onClick={() => go('menu')}>
            <Home size={22} />
          </IconBtn>
        </>
      }
    >
      <GameSteps current={0} />
      <div className="mb-4">
        <p className="text-sm font-semibold text-muted">{t('viewedCount', { done, total })}</p>
        <div className="mt-1 flex gap-1">
          {game.players.map((p) => (
            <div key={p.id} className={`h-3 flex-1 rounded-full border-2 border-edge ${game.viewed.includes(p.id) ? 'bg-leaf' : 'bg-card'}`} />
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
            <motion.p
              initial={{ scale: 0.6, rotate: -4 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 220, damping: 12 }}
              className="max-w-full break-words font-display text-5xl font-extrabold text-leaf"
            >
              {next.name}
            </motion.p>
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
            <motion.div animate={{ rotate: [0, -12, 12, 0], scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 1.8 }}>
              <Search size={80} className="text-leaf" strokeWidth={1.8} />
            </motion.div>
            <h2 className="mt-3 font-display text-3xl font-bold">{t('everyoneSeen')}</h2>
            <Btn
              className="mt-8 w-full"
              onClick={() => {
                sfx.siren();
                beginInvestigation();
              }}
            >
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
        <>
          <HelpButton />
          <IconBtn label={t('mainMenu')} onClick={() => go('menu')}>
            <Home size={22} />
          </IconBtn>
        </>
      }
    >
      <GameSteps current={1} />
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
      <SoundBoard />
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
      <GameSteps current={2} />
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
        <>
          <HelpButton />
          <IconBtn label={t('mainMenu')} onClick={() => go('menu')}>
            <Home size={22} />
          </IconBtn>
        </>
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
      {finished ? <Confetti /> : <GameSteps current={3} />}
      {finished && <WinnerBanner players={game.players} totals={game.totals} />}
      <p className="mb-2 font-display text-muted">
        {game.config.roundsLimit > 0 ? t('roundsOf', { n: game.rounds.length, total: game.config.roundsLimit }) : t('roundsPlayed', { n: game.rounds.length })}
      </p>
      <ScoreTable players={game.players} totals={game.totals} lastRound={last?.scores} quiet={finished} />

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
