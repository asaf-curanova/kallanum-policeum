export type RoleKind = 'police' | 'thief' | 'normal';

export const ICON_KEYS = ['crown', 'scroll', 'shield', 'swords', 'home', 'mask', 'star', 'gem', 'feather', 'user'] as const;
export type IconKey = (typeof ICON_KEYS)[number];

/** A character type in the deck configuration. `count` cards of it are dealt per round. */
export interface Character {
  id: string;
  nameEn: string;
  nameMl: string;
  points: number;
  kind: RoleKind;
  count: number;
  icon: IconKey;
}

/** Snapshot of a character as dealt to one player (independent of later config edits). */
export interface DealtCharacter {
  id: string;
  nameEn: string;
  nameMl: string;
  points: number;
  kind: RoleKind;
  icon: IconKey;
}

export interface ScoringRules {
  /** Points the Police gets when the guess is wrong. */
  policeWrongPoints: number;
  /** Bonus added to the Thief's own points when the Police guesses wrong. */
  thiefBonusOnEscape: number;
  /** Points the Thief gets when caught. */
  thiefPointsWhenCaught: number;
}

export interface GameConfig {
  characters: Character[];
  rules: ScoringRules;
  /** 0 = unlimited rounds; otherwise the game ends after this many rounds. */
  roundsLimit: number;
}

export interface Player {
  id: string;
  name: string;
}

export interface Assignment {
  playerId: string;
  character: DealtCharacter;
}

export interface RoundOutcome {
  policeId: string;
  thiefId: string;
  accusedId: string;
  correct: boolean;
  scores: Record<string, number>;
}

export interface RoundRecord extends RoundOutcome {
  round: number;
  assignments: Assignment[];
}

export type ValidationIssue =
  | { code: 'PLAYER_COUNT'; min: number; max: number }
  | { code: 'CARD_COUNT'; cards: number; players: number }
  | { code: 'POLICE_COUNT'; count: number }
  | { code: 'THIEF_COUNT'; count: number }
  | { code: 'EMPTY_NAME' }
  | { code: 'BAD_POINTS' }
  | { code: 'DUPLICATE_PLAYER'; name: string }
  | { code: 'EMPTY_PLAYER' };
