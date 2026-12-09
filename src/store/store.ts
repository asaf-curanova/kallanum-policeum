import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  dealRoles,
  DEFAULT_PLAYERS,
  defaultConfig,
  fitCharacters,
  rankPlayers,
  scoreRound,
  uid,
  validateConfig,
  validatePlayers,
} from '../game/engine';
import type { Assignment, GameConfig, Player, RoundOutcome, RoundRecord } from '../game/types';
import type { Lang } from '../lib/i18n';
import { setSoundEnabled } from '../lib/sound';

export type Screen =
  | 'splash'
  | 'menu'
  | 'mode'
  | 'players'
  | 'characters'
  | 'shuffle'
  | 'reveal'
  | 'investigate'
  | 'result'
  | 'scoreboard'
  | 'settings'
  | 'history'
  | 'stats'
  | 'rules'
  | 'online';

export type Theme = 'carnival' | 'midnight' | 'classic';

export interface Settings {
  lang: Lang;
  theme: Theme;
  sound: boolean;
  vibration: boolean;
  /** 0 = off */
  privacySeconds: number;
  onlineName: string;
  /** The first-run "how it works" card has been dismissed. */
  seenIntro: boolean;
}

export type Phase = 'reveal' | 'investigate' | 'result' | 'scoreboard' | 'finished';

export interface LocalGame {
  id: string;
  startedAt: number;
  players: Player[];
  config: GameConfig;
  round: number;
  phase: Phase;
  assignments: Assignment[];
  viewed: string[];
  outcome: RoundOutcome | null;
  rounds: RoundRecord[];
  totals: Record<string, number>;
  recorded: boolean;
}

export interface HistoryEntry {
  id: string;
  mode: 'local' | 'online';
  startedAt: number;
  endedAt: number;
  rounds: number;
  players: { name: string; total: number }[];
  winners: string[];
}

export interface PlayerStats {
  name: string;
  games: number;
  wins: number;
  points: number;
  rounds: number;
  thief: number;
  escapes: number;
  police: number;
  catches: number;
}

interface State {
  screen: Screen;
  settings: Settings;
  setup: { names: string[]; config: GameConfig };
  game: LocalGame | null;
  history: HistoryEntry[];
  stats: Record<string, PlayerStats>;

  go: (s: Screen) => void;
  updateSettings: (s: Partial<Settings>) => void;
  setNames: (names: string[]) => void;
  setConfig: (c: GameConfig) => void;
  startGame: () => boolean;
  markViewed: (playerId: string) => void;
  beginInvestigation: () => void;
  accuse: (accusedId: string) => RoundOutcome | null;
  showScoreboard: () => void;
  nextRound: () => void;
  endGame: () => void;
  restartGame: () => void;
  resumeGame: () => void;
  recordOnlineGame: (e: Omit<HistoryEntry, 'id' | 'mode'> & { id: string }) => void;
  clearData: () => void;
}

const defaultNames = (n: number) => Array.from({ length: n }, () => '');

const statKey = (name: string) => name.trim().toLowerCase();
const blankStats = (name: string): PlayerStats => ({
  name, games: 0, wins: 0, points: 0, rounds: 0, thief: 0, escapes: 0, police: 0, catches: 0,
});

export function limitReached(g: LocalGame): boolean {
  return g.config.roundsLimit > 0 && g.rounds.length >= g.config.roundsLimit;
}

function finalize(state: State, g: LocalGame): Pick<State, 'history' | 'stats'> {
  if (g.recorded || g.rounds.length === 0) return { history: state.history, stats: state.stats };
  const ranked = rankPlayers(g.players, g.totals);
  const winners = ranked.filter((r) => r.rank === 1).map((r) => r.name);
  const entry: HistoryEntry = {
    id: g.id,
    mode: 'local',
    startedAt: g.startedAt,
    endedAt: Date.now(),
    rounds: g.rounds.length,
    players: ranked.map((r) => ({ name: r.name, total: r.total })),
    winners,
  };
  const stats = { ...state.stats };
  for (const p of g.players) {
    const k = statKey(p.name);
    const s = { ...(stats[k] ?? blankStats(p.name)), name: p.name };
    s.games += 1;
    s.points += g.totals[p.id] ?? 0;
    if (winners.includes(p.name)) s.wins += 1;
    stats[k] = s;
  }
  return { history: [entry, ...state.history.filter((h) => h.id !== entry.id)].slice(0, 100), stats };
}

function newGame(names: string[], config: GameConfig): LocalGame {
  const players = names.map((n) => ({ id: uid('p'), name: n.trim() }));
  return {
    id: uid('g'),
    startedAt: Date.now(),
    players,
    config: structuredClone(config),
    round: 1,
    phase: 'reveal',
    assignments: dealRoles(players, config),
    viewed: [],
    outcome: null,
    rounds: [],
    totals: Object.fromEntries(players.map((p) => [p.id, 0])),
    recorded: false,
  };
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      screen: 'splash',
      settings: { lang: 'en', theme: 'carnival', sound: true, vibration: true, privacySeconds: 0, onlineName: '', seenIntro: false },
      setup: { names: defaultNames(DEFAULT_PLAYERS), config: defaultConfig(DEFAULT_PLAYERS) },
      game: null,
      history: [],
      stats: {},

      go: (screen) => set({ screen }),

      updateSettings: (s) => {
        const settings = { ...get().settings, ...s };
        setSoundEnabled(settings.sound);
        set({ settings });
      },

      setNames: (names) => {
        const { setup } = get();
        const config =
          names.length !== setup.names.length
            ? { ...setup.config, characters: fitCharacters(setup.config.characters, names.length) }
            : setup.config;
        set({ setup: { names, config } });
      },

      setConfig: (config) => set({ setup: { ...get().setup, config } }),

      startGame: () => {
        const st = get();
        const { names, config } = st.setup;
        if (validatePlayers(names).length || validateConfig(config, names.length).length) return false;
        const prev = st.game && !st.game.recorded ? finalize(st, st.game) : {};
        set({ ...prev, game: newGame(names, config), screen: 'shuffle' });
        return true;
      },

      markViewed: (playerId) => {
        const g = get().game;
        if (!g || g.phase !== 'reveal' || g.viewed.includes(playerId)) return;
        if (!g.players.some((p) => p.id === playerId)) return;
        set({ game: { ...g, viewed: [...g.viewed, playerId] } });
      },

      beginInvestigation: () => {
        const g = get().game;
        if (!g || g.phase !== 'reveal' || g.viewed.length !== g.players.length) return;
        set({ game: { ...g, phase: 'investigate' }, screen: 'investigate' });
      },

      accuse: (accusedId) => {
        const st = get();
        const g = st.game;
        // Guard against duplicate submissions: only valid once per round, during investigation.
        if (!g || g.phase !== 'investigate' || g.outcome) return null;
        const outcome = scoreRound(g.assignments, accusedId, g.config.rules);
        const totals = { ...g.totals };
        for (const [id, pts] of Object.entries(outcome.scores)) totals[id] = (totals[id] ?? 0) + pts;
        const record: RoundRecord = { ...outcome, round: g.round, assignments: g.assignments };
        const stats = { ...st.stats };
        for (const p of g.players) {
          const k = statKey(p.name);
          const s = { ...(stats[k] ?? blankStats(p.name)), name: p.name };
          s.rounds += 1;
          if (p.id === outcome.thiefId) { s.thief += 1; if (!outcome.correct) s.escapes += 1; }
          if (p.id === outcome.policeId) { s.police += 1; if (outcome.correct) s.catches += 1; }
          stats[k] = s;
        }
        set({ stats, game: { ...g, outcome, totals, rounds: [...g.rounds, record], phase: 'result' } });
        return outcome;
      },

      showScoreboard: () => {
        const g = get().game;
        if (!g) return;
        set({ game: g.phase === 'result' ? { ...g, phase: 'scoreboard' } : g, screen: 'scoreboard' });
      },

      nextRound: () => {
        const g = get().game;
        if (!g || !(g.phase === 'result' || g.phase === 'scoreboard') || limitReached(g)) return;
        set({
          game: {
            ...g,
            round: g.round + 1,
            phase: 'reveal',
            assignments: dealRoles(g.players, g.config),
            viewed: [],
            outcome: null,
          },
          screen: 'shuffle',
        });
      },

      endGame: () => {
        const st = get();
        const g = st.game;
        if (!g || g.phase === 'finished') return;
        const rec = finalize(st, g);
        set({ ...rec, game: { ...g, phase: 'finished', recorded: true }, screen: 'scoreboard' });
      },

      restartGame: () => {
        const st = get();
        const g = st.game;
        if (!g) return;
        const rec = finalize(st, g);
        const fresh = newGame(g.players.map((p) => p.name), g.config);
        set({ ...rec, game: fresh, screen: 'shuffle' });
      },

      resumeGame: () => {
        const g = get().game;
        if (!g) return;
        const screen: Screen =
          g.phase === 'reveal' ? 'reveal' : g.phase === 'investigate' ? 'investigate' : g.phase === 'result' ? 'result' : 'scoreboard';
        set({ screen });
      },

      recordOnlineGame: (e) => {
        const st = get();
        if (st.history.some((h) => h.id === e.id)) return;
        const stats = { ...st.stats };
        for (const p of e.players) {
          const k = statKey(p.name);
          const s = { ...(stats[k] ?? blankStats(p.name)), name: p.name };
          s.games += 1;
          s.points += p.total;
          if (e.winners.includes(p.name)) s.wins += 1;
          stats[k] = s;
        }
        set({ history: [{ ...e, mode: 'online' as const }, ...st.history].slice(0, 100), stats });
      },

      clearData: () => set({ history: [], stats: {} }),
    }),
    {
      name: 'kallanum-policeum-v1',
      version: 2,
      // v2 replaced the themes: everyone moves to the new default look once.
      migrate: (persisted, from) => {
        const p = persisted as { settings?: Omit<Partial<Settings>, 'theme'> & { theme?: string } };
        if (from < 2 && p?.settings) {
          p.settings.theme = p.settings.theme === 'night' ? 'midnight' : 'carnival';
          p.settings.seenIntro = false;
        }
        return p as never;
      },
      partialize: (s) => ({ settings: s.settings, setup: s.setup, game: s.game, history: s.history, stats: s.stats }),
      onRehydrateStorage: () => (s) => {
        if (s) setSoundEnabled(s.settings.sound);
      },
    },
  ),
);
