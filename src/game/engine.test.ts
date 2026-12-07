import { describe, expect, it } from 'vitest';
import {
  buildDeck,
  cardCount,
  dealRoles,
  defaultConfig,
  DEFAULT_RULES,
  fitCharacters,
  BASE_CHARACTERS,
  rankPlayers,
  scoreRound,
  secureRandomInt,
  secureShuffle,
  validateConfig,
  validatePlayers,
} from './engine';
import type { Player } from './types';

const players = (n: number): Player[] => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i }));

describe('randomness', () => {
  it('secureRandomInt stays in range and covers all values', () => {
    const seen = new Set<number>();
    for (let i = 0; i < 2000; i++) {
      const v = secureRandomInt(6);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
      seen.add(v);
    }
    expect(seen.size).toBe(6);
  });
  it('shuffle is a permutation', () => {
    const a = [1, 2, 3, 4, 5, 6, 7];
    expect(secureShuffle(a).sort()).toEqual(a);
  });
});

describe('deck fitting', () => {
  for (let n = 4; n <= 10; n++) {
    it(`default config is valid for ${n} players`, () => {
      const cfg = defaultConfig(n);
      expect(cardCount(cfg.characters)).toBe(n);
      expect(validateConfig(cfg, n)).toEqual([]);
    });
  }
  it('4 players → King, Minister, Police, Thief', () => {
    const c = fitCharacters(BASE_CHARACTERS, 4).filter((x) => x.count > 0).map((x) => x.id);
    expect(c).toEqual(['king', 'minister', 'police', 'thief']);
  });
  it('8 players adds citizens', () => {
    const c = fitCharacters(BASE_CHARACTERS, 8);
    expect(c.find((x) => x.id === 'citizen')!.count).toBe(3);
  });
  it('shrinking then growing restores characters', () => {
    const c = fitCharacters(fitCharacters(BASE_CHARACTERS, 4), 6);
    expect(c.every((x) => x.count === 1)).toBe(true);
  });
});

describe('validation', () => {
  it('detects card mismatch and missing thief', () => {
    const cfg = defaultConfig(6);
    cfg.characters = cfg.characters.map((c) => (c.kind === 'thief' ? { ...c, count: 0 } : c));
    const codes = validateConfig(cfg, 6).map((i) => i.code);
    expect(codes).toContain('CARD_COUNT');
    expect(codes).toContain('THIEF_COUNT');
  });
  it('detects two police', () => {
    const cfg = defaultConfig(6);
    cfg.characters = cfg.characters.map((c) => (c.id === 'police' ? { ...c, count: 2 } : c.id === 'citizen' ? { ...c, count: 0 } : c));
    expect(validateConfig(cfg, 6).map((i) => i.code)).toContain('POLICE_COUNT');
  });
  it('validates player names', () => {
    expect(validatePlayers(['a', 'b', 'c']).map((i) => i.code)).toContain('PLAYER_COUNT');
    expect(validatePlayers(['a', 'b', 'c', 'A']).map((i) => i.code)).toContain('DUPLICATE_PLAYER');
    expect(validatePlayers(['a', 'b', 'c', ' ']).map((i) => i.code)).toContain('EMPTY_PLAYER');
    expect(validatePlayers(['a', 'b', 'c', 'd'])).toEqual([]);
  });
});

describe('dealing', () => {
  it('gives every player one card with exactly one police and thief', () => {
    for (let n = 4; n <= 10; n++) {
      const ps = players(n);
      const a = dealRoles(ps, defaultConfig(n));
      expect(a.map((x) => x.playerId)).toEqual(ps.map((p) => p.id));
      expect(a.filter((x) => x.character.kind === 'police')).toHaveLength(1);
      expect(a.filter((x) => x.character.kind === 'thief')).toHaveLength(1);
      expect(a.map((x) => x.character.id).sort()).toEqual(buildDeck(defaultConfig(n).characters).map((c) => c.id).sort());
    }
  });
  it('refuses invalid config', () => {
    expect(() => dealRoles(players(5), defaultConfig(6))).toThrow();
  });
  it('distributes the thief roughly uniformly', () => {
    const ps = players(6);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 3000; i++) {
      const t = dealRoles(ps, defaultConfig(6)).find((x) => x.character.kind === 'thief')!.playerId;
      counts[t] = (counts[t] ?? 0) + 1;
    }
    for (const p of ps) expect(counts[p.id]).toBeGreaterThan(350);
  });
});

describe('scoring', () => {
  const ps = players(6);
  const a = ps.map((p, i) => ({ playerId: p.id, character: buildDeck(BASE_CHARACTERS)[i] }));
  // p0 king, p1 minister, p2 police, p3 soldier, p4 citizen, p5 thief
  it('correct guess', () => {
    const r = scoreRound(a, 'p5', DEFAULT_RULES);
    expect(r.correct).toBe(true);
    expect(r.scores).toEqual({ p0: 1000, p1: 800, p2: 500, p3: 300, p4: 100, p5: 0 });
  });
  it('wrong guess gives thief the bonus', () => {
    const r = scoreRound(a, 'p1', DEFAULT_RULES);
    expect(r.correct).toBe(false);
    expect(r.scores).toEqual({ p0: 1000, p1: 800, p2: 0, p3: 300, p4: 100, p5: 500 });
  });
  it('custom rules', () => {
    const r = scoreRound(a, 'p0', { policeWrongPoints: -100, thiefBonusOnEscape: 250, thiefPointsWhenCaught: 0 });
    expect(r.scores.p2).toBe(-100);
    expect(r.scores.p5).toBe(250);
  });
  it('police cannot accuse self', () => {
    expect(() => scoreRound(a, 'p2', DEFAULT_RULES)).toThrow();
  });
  it('ranks with ties', () => {
    const r = rankPlayers(ps.slice(0, 3), { p0: 100, p1: 100, p2: 50 });
    expect(r.map((x) => x.rank)).toEqual([1, 1, 3]);
  });
});
