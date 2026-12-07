import type {
  Assignment,
  Character,
  DealtCharacter,
  GameConfig,
  Player,
  RoundOutcome,
  ScoringRules,
  ValidationIssue,
} from './types';

export const MIN_PLAYERS = 4;
export const MAX_PLAYERS = 10;
export const DEFAULT_PLAYERS = 6;
export const MAX_POINTS = 100000;

/* ---------------- Secure randomness ---------------- */

/** Uniform random integer in [0, max) using crypto.getRandomValues with rejection sampling. */
export function secureRandomInt(max: number): number {
  if (!Number.isInteger(max) || max <= 0) throw new Error('max must be a positive integer');
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
}

/** Fisher–Yates shuffle (returns a new array). */
export function secureShuffle<T>(items: readonly T[]): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function uid(prefix = ''): string {
  const b = new Uint8Array(8);
  globalThis.crypto.getRandomValues(b);
  return prefix + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/* ---------------- Defaults ---------------- */

export const BASE_CHARACTERS: Character[] = [
  { id: 'king', nameEn: 'King', nameMl: 'രാജാവ്', points: 1000, kind: 'normal', count: 1, icon: 'crown' },
  { id: 'minister', nameEn: 'Minister', nameMl: 'മന്ത്രി', points: 800, kind: 'normal', count: 1, icon: 'scroll' },
  { id: 'police', nameEn: 'Police', nameMl: 'പോലീസ്', points: 500, kind: 'police', count: 1, icon: 'shield' },
  { id: 'soldier', nameEn: 'Soldier', nameMl: 'സൈനികൻ', points: 300, kind: 'normal', count: 1, icon: 'swords' },
  { id: 'citizen', nameEn: 'Citizen', nameMl: 'പൗരൻ', points: 100, kind: 'normal', count: 1, icon: 'home' },
  { id: 'thief', nameEn: 'Thief', nameMl: 'കള്ളൻ', points: 0, kind: 'thief', count: 1, icon: 'mask' },
];

export const DEFAULT_RULES: ScoringRules = {
  policeWrongPoints: 0,
  thiefBonusOnEscape: 500,
  thiefPointsWhenCaught: 0,
};

export function defaultConfig(players = DEFAULT_PLAYERS): GameConfig {
  return {
    characters: fitCharacters(BASE_CHARACTERS.map((c) => ({ ...c })), players),
    rules: { ...DEFAULT_RULES },
    roundsLimit: 0,
  };
}

export function cardCount(chars: Character[]): number {
  return chars.reduce((s, c) => s + Math.max(0, c.count), 0);
}

/**
 * Adjust card counts so the deck size equals the player count.
 * Police and Thief always stay at exactly 1. Extra cards go to the lowest-value
 * normal character (Citizen by default); cards are removed from the lowest-value
 * normal characters first.
 */
export function fitCharacters(chars: Character[], players: number): Character[] {
  const out = chars.map((c) => ({ ...c, count: c.kind === 'normal' ? Math.max(0, c.count) : 1 }));
  // Ensure exactly one police and one thief exist (kept in place if present).
  if (!out.some((c) => c.kind === 'police')) out.push({ ...BASE_CHARACTERS[2] });
  if (!out.some((c) => c.kind === 'thief')) out.push({ ...BASE_CHARACTERS[5] });
  let seenPolice = false;
  let seenThief = false;
  for (const c of out) {
    if (c.kind === 'police') { c.count = seenPolice ? 0 : 1; seenPolice = true; }
    if (c.kind === 'thief') { c.count = seenThief ? 0 : 1; seenThief = true; }
  }
  const normals = out.filter((c) => c.kind === 'normal');
  let diff = players - cardCount(out);
  if (diff > 0) {
    if (normals.length === 0) {
      const citizen = { ...BASE_CHARACTERS[4], count: 0 };
      out.splice(out.length - 1, 0, citizen);
      normals.push(citizen);
    }
    // Restore characters at zero in config order first (e.g. Minister, Soldier), then pile onto the filler.
    for (const c of normals) {
      if (diff <= 0) break;
      if (c.count === 0) { c.count = 1; diff--; }
    }
    const filler = normals.reduce((a, b) => (b.points < a.points ? b : a));
    filler.count += diff;
  } else if (diff < 0) {
    const byLowest = normals.slice().sort((a, b) => a.points - b.points);
    for (const c of byLowest) {
      while (diff < 0 && c.count > 0) { c.count--; diff++; }
      if (diff === 0) break;
    }
  }
  return out;
}

/* ---------------- Validation ---------------- */

export function validatePlayers(names: string[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS)
    issues.push({ code: 'PLAYER_COUNT', min: MIN_PLAYERS, max: MAX_PLAYERS });
  if (names.some((n) => !n.trim())) issues.push({ code: 'EMPTY_PLAYER' });
  const seen = new Set<string>();
  for (const n of names) {
    const k = n.trim().toLowerCase();
    if (!k) continue;
    if (seen.has(k)) { issues.push({ code: 'DUPLICATE_PLAYER', name: n.trim() }); break; }
    seen.add(k);
  }
  return issues;
}

export function validateConfig(config: GameConfig, players: number): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const chars = config.characters;
  if (players < MIN_PLAYERS || players > MAX_PLAYERS)
    issues.push({ code: 'PLAYER_COUNT', min: MIN_PLAYERS, max: MAX_PLAYERS });
  const cards = cardCount(chars);
  if (cards !== players) issues.push({ code: 'CARD_COUNT', cards, players });
  const police = chars.filter((c) => c.kind === 'police').reduce((s, c) => s + c.count, 0);
  const thief = chars.filter((c) => c.kind === 'thief').reduce((s, c) => s + c.count, 0);
  if (police !== 1) issues.push({ code: 'POLICE_COUNT', count: police });
  if (thief !== 1) issues.push({ code: 'THIEF_COUNT', count: thief });
  if (chars.some((c) => c.count > 0 && !c.nameEn.trim() && !c.nameMl.trim())) issues.push({ code: 'EMPTY_NAME' });
  const nums = [
    ...chars.map((c) => c.points),
    config.rules.policeWrongPoints,
    config.rules.thiefBonusOnEscape,
    config.rules.thiefPointsWhenCaught,
  ];
  if (nums.some((n) => !Number.isInteger(n) || Math.abs(n) > MAX_POINTS)) issues.push({ code: 'BAD_POINTS' });
  return issues;
}

/* ---------------- Dealing ---------------- */

export function snapshot(c: Character): DealtCharacter {
  return { id: c.id, nameEn: c.nameEn, nameMl: c.nameMl, points: c.points, kind: c.kind, icon: c.icon };
}

export function buildDeck(chars: Character[]): DealtCharacter[] {
  const deck: DealtCharacter[] = [];
  for (const c of chars) for (let i = 0; i < c.count; i++) deck.push(snapshot(c));
  return deck;
}

/** Randomly deal one character card to each player. Throws if the config is invalid. */
export function dealRoles(players: Player[], config: GameConfig): Assignment[] {
  const issues = validateConfig(config, players.length);
  if (issues.length) throw new Error('Invalid configuration: ' + issues.map((i) => i.code).join(', '));
  const deck = secureShuffle(buildDeck(config.characters));
  return players.map((p, i) => ({ playerId: p.id, character: deck[i] }));
}

/* ---------------- Scoring ---------------- */

export function findByKind(assignments: Assignment[], kind: 'police' | 'thief'): Assignment {
  const a = assignments.find((x) => x.character.kind === kind);
  if (!a) throw new Error(`No ${kind} in this round`);
  return a;
}

export function scoreRound(assignments: Assignment[], accusedId: string, rules: ScoringRules): RoundOutcome {
  const police = findByKind(assignments, 'police');
  const thief = findByKind(assignments, 'thief');
  if (accusedId === police.playerId) throw new Error('Police cannot accuse themselves');
  if (!assignments.some((a) => a.playerId === accusedId)) throw new Error('Unknown suspect');
  const correct = accusedId === thief.playerId;
  const scores: Record<string, number> = {};
  for (const a of assignments) {
    const c = a.character;
    if (c.kind === 'police') scores[a.playerId] = correct ? c.points : rules.policeWrongPoints;
    else if (c.kind === 'thief') scores[a.playerId] = correct ? rules.thiefPointsWhenCaught : c.points + rules.thiefBonusOnEscape;
    else scores[a.playerId] = c.points;
  }
  return { policeId: police.playerId, thiefId: thief.playerId, accusedId, correct, scores };
}

export interface Ranked {
  id: string;
  name: string;
  total: number;
  rank: number;
}

/** Standard competition ranking (1, 2, 2, 4). */
export function rankPlayers(players: Player[], totals: Record<string, number>): Ranked[] {
  const rows = players
    .map((p) => ({ id: p.id, name: p.name, total: totals[p.id] ?? 0, rank: 0 }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  rows.forEach((r, i) => {
    r.rank = i > 0 && rows[i - 1].total === r.total ? rows[i - 1].rank : i + 1;
  });
  return rows;
}
