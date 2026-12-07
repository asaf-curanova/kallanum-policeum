// End-to-end test of the online backend against a real Supabase project.
// Simulates several phones (separate anonymous users) and checks game flow + security.
// Usage: node scripts/online-smoke-test.mjs   (reads .env.local)
import { createClient } from '@supabase/supabase-js';
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8')
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]),
);
const URL = env.VITE_SUPABASE_URL;
const KEY = env.VITE_SUPABASE_ANON_KEY;

let failures = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${msg}`);
  if (!cond) failures++;
};
const expectErr = async (p, code, msg) => {
  const { error } = await p;
  ok(!!error && error.message.includes(code), `${msg} → ${error ? error.message : 'no error'}`);
};

const memStorage = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
};

async function phone(name) {
  const sb = createClient(URL, KEY, { auth: { storage: memStorage(), persistSession: true, autoRefreshToken: false } });
  const { data, error } = await sb.auth.signInAnonymously();
  if (error) throw new Error(`sign-in failed for ${name}: ${error.message}`);
  return { name, sb, uid: data.user.id };
}

const config = {
  characters: [
    { id: 'king', nameEn: 'King', nameMl: 'രാജാവ്', points: 1000, kind: 'normal', count: 1, icon: 'crown' },
    { id: 'minister', nameEn: 'Minister', nameMl: 'മന്ത്രി', points: 800, kind: 'normal', count: 1, icon: 'scroll' },
    { id: 'police', nameEn: 'Police', nameMl: 'പോലീസ്', points: 500, kind: 'police', count: 1, icon: 'shield' },
    { id: 'thief', nameEn: 'Thief', nameMl: 'കള്ളൻ', points: 0, kind: 'thief', count: 1, icon: 'mask' },
  ],
  rules: { policeWrongPoints: 0, thiefBonusOnEscape: 500, thiefPointsWhenCaught: 0 },
  roundsLimit: 2,
};

const players = await Promise.all(['Host', 'Anu', 'Babu', 'Chinnu'].map(phone));
const [host, ...guests] = players;
ok(true, `4 anonymous players signed in`);

// Create & join
const created = await host.sb.rpc('create_room', { p_name: 'Host', p_config: config });
ok(!created.error && /^[A-Z0-9]{6}$/.test(created.data?.code), `host created room ${created.data?.code}`);
const roomId = created.data.room_id;
const code = created.data.code;

await expectErr(guests[0].sb.rpc('join_room', { p_code: 'ZZZZZZ', p_name: 'Anu' }), 'ROOM_NOT_FOUND', 'wrong code rejected');
for (const g of guests) {
  const r = await g.sb.rpc('join_room', { p_code: code.toLowerCase(), p_name: g.name });
  ok(!r.error, `${g.name} joined (lowercase code accepted)`);
}
const outsider = await phone('Outsider');
await expectErr(outsider.sb.rpc('join_room', { p_code: code, p_name: 'anu' }), 'NAME_TAKEN', 'duplicate name rejected (case-insensitive)');
const rejoin = await guests[0].sb.rpc('join_room', { p_code: code, p_name: 'Anu' });
ok(!rejoin.error && rejoin.data.room_id === roomId, 'rejoining same seat works (reconnect)');

// Outsider cannot see the room
const { data: outsiderRooms } = await outsider.sb.from('rooms').select('*').eq('id', roomId);
ok(outsiderRooms.length === 0, 'non-member cannot read the room');

// Direct writes are blocked
const ins = await guests[0].sb.from('room_players').update({ total_score: 99999 }).eq('room_id', roomId).select();
ok(!!ins.error || (ins.data ?? []).length === 0, 'direct table write blocked');

// Only host can start, config must be valid
await expectErr(guests[0].sb.rpc('start_round', { p_room: roomId, p_config: config }), 'NOT_HOST', 'non-host cannot start');
const bad = structuredClone(config);
bad.characters[3].count = 2;
await expectErr(host.sb.rpc('start_round', { p_room: roomId, p_config: bad }), 'INVALID_CONFIG', 'invalid deck (2 thieves) rejected');
const st = await host.sb.rpc('start_round', { p_room: roomId, p_config: config });
ok(!st.error, `host started round 1 ${st.error?.message ?? ''}`);

// Each player sees only their own chit
const mine = {};
for (const p of players) {
  const { data } = await p.sb.from('round_roles').select('*').eq('room_id', roomId).eq('round', 1);
  ok(data.length === 1 && data[0].user_id === p.uid, `${p.name} can read only their own chit (${data.length} row)`);
  mine[p.name] = data[0];
}
const kinds = Object.values(mine).map((r) => r.kind).sort();
ok(JSON.stringify(kinds) === JSON.stringify(['normal', 'normal', 'police', 'thief']), 'exactly one police and one thief dealt');

const { data: r1 } = await guests[0].sb.from('rounds').select('*').eq('room_id', roomId).eq('round', 1).single();
ok(r1.police_player_id === null && r1.status === 'revealing', 'police identity hidden while revealing');

// Everyone marks seen → investigation opens automatically
for (const p of players) await p.sb.rpc('mark_seen', { p_room: roomId });
const { data: roomAfterSeen } = await host.sb.from('rooms').select('*').eq('id', roomId).single();
ok(roomAfterSeen.status === 'investigating', 'all seen → investigating');

const police = players.find((p) => mine[p.name].kind === 'police');
const thief = players.find((p) => mine[p.name].kind === 'thief');
const notPolice = players.find((p) => p !== police);
const { data: r1b } = await host.sb.from('rounds').select('*').eq('room_id', roomId).eq('round', 1).single();
ok(r1b.police_player_id === mine[police.name].player_id, 'police identity published at investigation');
ok(r1b.thief_player_id === null, 'thief still hidden during investigation');

await expectErr(notPolice.sb.rpc('submit_accusation', { p_room: roomId, p_suspect: mine[thief.name].player_id }), 'NOT_POLICE', 'non-police cannot accuse');
await expectErr(police.sb.rpc('submit_accusation', { p_room: roomId, p_suspect: mine[police.name].player_id }), 'INVALID_SUSPECT', 'police cannot accuse self');

// Police accuses correctly; concurrent duplicate is rejected
const [a1, a2] = await Promise.all([
  police.sb.rpc('submit_accusation', { p_room: roomId, p_suspect: mine[thief.name].player_id }),
  police.sb.rpc('submit_accusation', { p_room: roomId, p_suspect: mine[thief.name].player_id }),
]);
ok([a1, a2].filter((x) => !x.error).length === 1, 'double submission → only one accepted');

const { data: r1c } = await host.sb.from('rounds').select('*').eq('room_id', roomId).eq('round', 1).single();
ok(r1c.status === 'result' && r1c.correct === true, 'round resolved: thief caught');
ok(r1c.scores[mine[police.name].player_id] === 500 && r1c.scores[mine[thief.name].player_id] === 0, 'server scoring: police 500, thief 0');

const { data: allRoles } = await guests[1].sb.from('round_roles').select('*').eq('room_id', roomId).eq('round', 1);
ok(allRoles.length === 4, 'after result everyone can see all chits');
const { data: totals } = await host.sb.from('room_players').select('id,total_score').eq('room_id', roomId);
ok(totals.every((t) => t.total_score === r1c.scores[t.id]), 'totals updated from server scores');

// Round 2, police guesses wrong
await host.sb.rpc('start_round', { p_room: roomId, p_config: null });
const mine2 = {};
for (const p of players) {
  const { data } = await p.sb.from('round_roles').select('*').eq('room_id', roomId).eq('round', 2);
  mine2[p.name] = data[0];
}
const { data: r1Still } = await outsider.sb.from('round_roles').select('*').eq('room_id', roomId);
ok(r1Still.length === 0, 'outsider cannot read any chits');
await host.sb.rpc('force_investigation', { p_room: roomId });
const police2 = players.find((p) => mine2[p.name].kind === 'police');
const innocent = players.find((p) => mine2[p.name].kind === 'normal');
const thief2 = players.find((p) => mine2[p.name].kind === 'thief');
const acc2 = await police2.sb.rpc('submit_accusation', { p_room: roomId, p_suspect: mine2[innocent.name].player_id });
ok(!acc2.error, 'host skipped waiting; police accused an innocent player');
const { data: r2 } = await host.sb.from('rounds').select('*').eq('room_id', roomId).eq('round', 2).single();
ok(r2.correct === false && r2.scores[mine2[police2.name].player_id] === 0 && r2.scores[mine2[thief2.name].player_id] === 500, 'wrong guess: police 0, thief +500');
const { data: room2 } = await host.sb.from('rooms').select('*').eq('id', roomId).single();
ok(room2.status === 'finished', 'round limit reached → game finished');
await expectErr(host.sb.rpc('start_round', { p_room: roomId, p_config: null }), 'INVALID_STATE', 'cannot start after game over');

// Rematch, leave, host transfer, cleanup
const rm = await host.sb.rpc('rematch', { p_room: roomId });
const { data: room3 } = await host.sb.from('rooms').select('*').eq('id', roomId).single();
ok(!rm.error && room3.status === 'lobby' && room3.round === 0, 'rematch resets the room');
await host.sb.rpc('leave_room', { p_room: roomId });
const { data: room4 } = await guests[0].sb.from('rooms').select('*').eq('id', roomId).single();
ok(room4.host_user_id === guests[0].uid, 'host left → next player becomes host');
for (const g of guests) await g.sb.rpc('leave_room', { p_room: roomId });
const { data: gone } = await guests[0].sb.rpc('join_room', { p_code: code, p_name: 'Anu' }).then((r) => ({ data: r.error?.message }));
ok(String(gone).includes('ROOM_NOT_FOUND'), 'last player left → room deleted');

console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll online checks passed.');
process.exit(failures ? 1 : 0);
