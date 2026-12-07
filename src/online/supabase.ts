import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { GameConfig, IconKey, RoleKind } from '../game/types';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

const looksReal = (s?: string) => !!s && !s.includes('YOUR-PROJECT') && !s.includes('your-anon');

export const supabase: SupabaseClient | null =
  looksReal(url) && looksReal(key) ? createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true } }) : null;

export const isOnlineConfigured = () => supabase !== null;

export type RoomStatus = 'lobby' | 'revealing' | 'investigating' | 'result' | 'finished';

export interface RoomRow {
  id: string;
  code: string;
  host_user_id: string;
  status: RoomStatus;
  round: number;
  config: GameConfig;
  updated_at: string;
}

export interface RoomPlayerRow {
  id: string;
  room_id: string;
  user_id: string;
  name: string;
  seat: number;
  total_score: number;
  seen_round: number;
}

export interface RoundRow {
  room_id: string;
  round: number;
  status: 'revealing' | 'investigating' | 'result';
  police_player_id: string | null;
  accused_player_id: string | null;
  thief_player_id: string | null;
  correct: boolean | null;
  scores: Record<string, number> | null;
  created_at: string;
}

export interface RoleRow {
  room_id: string;
  round: number;
  player_id: string;
  user_id: string;
  char_id: string;
  name_en: string;
  name_ml: string;
  points: number;
  kind: RoleKind;
  icon: IconKey;
}

/** Signs in anonymously (once per device) so RLS can identify the player. */
export async function ensureUser(): Promise<string> {
  if (!supabase) throw new Error('BACKEND_NOT_CONFIGURED');
  const { data } = await supabase.auth.getSession();
  if (data.session?.user) return data.session.user.id;
  const res = await supabase.auth.signInAnonymously();
  if (res.error || !res.data.user) throw new Error(res.error?.message ?? 'AUTH_FAILED');
  return res.data.user.id;
}

const KNOWN = [
  'ROOM_NOT_FOUND',
  'ROOM_FULL',
  'NAME_TAKEN',
  'GAME_IN_PROGRESS',
  'NOT_HOST',
  'INVALID_STATE',
  'INVALID_CONFIG',
  'NOT_POLICE',
  'GAME_OVER',
  'NOT_IN_ROOM',
  'INVALID_NAME',
  'INVALID_SUSPECT',
] as const;
export type RpcErrorCode = (typeof KNOWN)[number] | 'UNKNOWN';

export class RpcError extends Error {
  constructor(public code: RpcErrorCode, message: string) {
    super(message);
  }
}

async function rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new RpcError('UNKNOWN', 'Backend not configured');
  await ensureUser();
  const { data, error } = await supabase.rpc(fn, args);
  if (error) {
    const code = KNOWN.find((k) => error.message.includes(k)) ?? 'UNKNOWN';
    throw new RpcError(code, error.message);
  }
  return data as T;
}

export const api = {
  createRoom: (name: string, config: GameConfig) => rpc<{ room_id: string; code: string }>('create_room', { p_name: name, p_config: config }),
  joinRoom: (code: string, name: string) => rpc<{ room_id: string; code: string }>('join_room', { p_code: code, p_name: name }),
  startRound: (room: string, config: GameConfig | null) => rpc('start_round', { p_room: room, p_config: config }),
  updateConfig: (room: string, config: GameConfig) => rpc('update_config', { p_room: room, p_config: config }),
  markSeen: (room: string) => rpc('mark_seen', { p_room: room }),
  forceInvestigation: (room: string) => rpc('force_investigation', { p_room: room }),
  accuse: (room: string, suspect: string) => rpc('submit_accusation', { p_room: room, p_suspect: suspect }),
  cancelRound: (room: string) => rpc('cancel_round', { p_room: room }),
  endGame: (room: string) => rpc('end_game', { p_room: room }),
  rematch: (room: string) => rpc('rematch', { p_room: room }),
  kick: (room: string, player: string) => rpc('kick_player', { p_room: room, p_player: player }),
  leave: (room: string) => rpc('leave_room', { p_room: room }),
};
