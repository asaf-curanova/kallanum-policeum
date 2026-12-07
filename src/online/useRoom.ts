import type { RealtimeChannel } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ensureUser, supabase, type RoleRow, type RoomPlayerRow, type RoomRow, type RoundRow } from './supabase';

export interface RoomSnapshot {
  userId: string;
  room: RoomRow;
  players: RoomPlayerRow[];
  rounds: RoundRow[];
  /** My own chit for the current round (RLS only returns my row). */
  myRole: RoleRow | null;
  /** Everyone's chit for the latest resolved round (RLS only allows this after resolution). */
  revealed: RoleRow[];
}

export type RoomState =
  | { kind: 'loading' }
  | { kind: 'gone' } // room deleted or I was removed
  | { kind: 'error'; message: string }
  | { kind: 'ready'; snap: RoomSnapshot };

/**
 * Loads a room and keeps it in sync. Realtime change events trigger a refetch, so the
 * server (with RLS) is always the source of truth. Presence tracks who is connected.
 */
export function useRoom(roomId: string) {
  const [state, setState] = useState<RoomState>({ kind: 'loading' });
  const [online, setOnline] = useState<Set<string>>(new Set());
  const timer = useRef<number | undefined>(undefined);
  const alive = useRef(true);

  const load = useCallback(async () => {
    if (!supabase) return;
    try {
      const userId = await ensureUser();
      const { data: room, error: e1 } = await supabase.from('rooms').select('*').eq('id', roomId).maybeSingle();
      if (e1) throw e1;
      if (!room) {
        if (alive.current) setState({ kind: 'gone' });
        return;
      }
      const [pl, rd, mine] = await Promise.all([
        supabase.from('room_players').select('*').eq('room_id', roomId).order('seat'),
        supabase.from('rounds').select('*').eq('room_id', roomId).order('round'),
        supabase.from('round_roles').select('*').eq('room_id', roomId).eq('round', room.round).eq('user_id', userId).maybeSingle(),
      ]);
      if (pl.error) throw pl.error;
      if (rd.error) throw rd.error;
      if (mine.error) throw mine.error;
      const players = (pl.data ?? []) as RoomPlayerRow[];
      if (!players.some((p) => p.user_id === userId)) {
        if (alive.current) setState({ kind: 'gone' });
        return;
      }
      const rounds = (rd.data ?? []) as RoundRow[];
      const last = rounds[rounds.length - 1];
      let revealed: RoleRow[] = [];
      if (last && last.status === 'result') {
        const all = await supabase.from('round_roles').select('*').eq('room_id', roomId).eq('round', last.round);
        if (all.error) throw all.error;
        revealed = (all.data ?? []) as RoleRow[];
      }
      if (alive.current)
        setState({ kind: 'ready', snap: { userId, room: room as RoomRow, players, rounds, myRole: (mine.data as RoleRow) ?? null, revealed } });
    } catch (e) {
      if (alive.current) setState({ kind: 'error', message: (e as Error).message });
    }
  }, [roomId]);

  const refetch = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(load, 120);
  }, [load]);

  useEffect(() => {
    alive.current = true;
    if (!supabase) return;
    let channel: RealtimeChannel | null = null;
    void load();

    (async () => {
      const userId = await ensureUser();
      channel = supabase!
        .channel(`room:${roomId}`, { config: { presence: { key: userId } } })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` }, refetch)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'room_players', filter: `room_id=eq.${roomId}` }, refetch)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'rounds', filter: `room_id=eq.${roomId}` }, refetch)
        .on('presence', { event: 'sync' }, () => {
          if (!channel) return;
          setOnline(new Set(Object.keys(channel.presenceState())));
        })
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            await channel?.track({ at: Date.now() });
            refetch(); // catch up on anything missed while (re)connecting
          }
        });
    })();

    const onVis = () => document.visibilityState === 'visible' && refetch();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', refetch);
    // Safety net in case a realtime event is dropped.
    const poll = window.setInterval(refetch, 15000);

    return () => {
      alive.current = false;
      window.clearTimeout(timer.current);
      window.clearInterval(poll);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', refetch);
      if (channel) void supabase!.removeChannel(channel);
    };
  }, [roomId, load, refetch]);

  return { state, online, refetch };
}
