import { AnimatePresence, motion } from 'framer-motion';
import {
  Ban,
  Check,
  ChevronRight,
  Copy,
  Crown,
  Eye,
  Flag,
  Hourglass,
  Loader2,
  LogIn,
  LogOut,
  Plus,
  QrCode,
  ScanLine,
  RotateCcw,
  Share2,
  ServerOff,
  SkipForward,
  UserX,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CharacterEditor } from '../components/CharacterEditor';
import { QrScanner } from '../components/QrScanner';
import { Confetti } from '../components/Confetti';
import { OutcomeBanner, PoliceAnnounce, RevealGrid, SuspectPicker, SuspenseOverlay } from '../components/RoundViews';
import { ScoreTable, WinnerBanner } from '../components/ScoreTable';
import { SecretReveal } from '../components/SecretReveal';
import { Btn, Confirm, GameSteps, HelpButton, IconBtn, Panel, Screen, TextInput, Toast } from '../components/ui';
import { fitCharacters, MAX_PLAYERS, MIN_PLAYERS, rankPlayers, validateConfig } from '../game/engine';
import type { DealtCharacter, GameConfig, Player } from '../game/types';
import type { MsgKey } from '../lib/i18n';
import { sfx } from '../lib/sound';
import { useT } from '../lib/useT';
import { useStore } from '../store/store';
import QRCode from 'qrcode';
import { joinUrl, parseRoomCode, roomCodeFromLocation } from './joinLink';
import { api, isOnlineConfigured, RpcError, type RoleRow } from './supabase';
import { PartyPanel, useVoice, VoiceBar } from './RoomSocial';
import { useRoom, type RoomBus, type RoomSnapshot } from './useRoom';

const ROOM_KEY = 'kp-online-room';

const roleToChar = (r: RoleRow): DealtCharacter => ({
  id: r.char_id,
  nameEn: r.name_en,
  nameMl: r.name_ml,
  points: r.points,
  kind: r.kind,
  icon: r.icon,
});

function useErr() {
  const { t } = useT();
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 3500);
    return () => clearTimeout(id);
  }, [msg]);
  const show = (e: unknown) => {
    if (e instanceof RpcError && e.code !== 'UNKNOWN') {
      const k = ('errors_' + e.code) as MsgKey;
      setMsg(t(k) === k ? t('errors_generic', { msg: e.message }) : t(k));
    } else setMsg(t('errors_generic', { msg: (e as Error)?.message ?? String(e) }));
  };
  return { msg, show, setMsg };
}

export function OnlineFlow() {
  const [roomId, setRoomId] = useState<string | null>(() => (roomCodeFromLocation() ? null : localStorage.getItem(ROOM_KEY)));
  const enter = (id: string | null) => {
    if (id) localStorage.setItem(ROOM_KEY, id);
    else localStorage.removeItem(ROOM_KEY);
    setRoomId(id);
  };
  if (!isOnlineConfigured()) return <BackendMissing />;
  return roomId ? <RoomView key={roomId} roomId={roomId} onExit={() => enter(null)} /> : <Entry onEnter={enter} />;
}

function BackendMissing() {
  const { t } = useT();
  const go = useStore((s) => s.go);
  return (
    <Screen title={t('multiPhone')} onBack={() => go('mode')}>
      <Panel className="mt-6 text-center">
        <ServerOff size={56} className="mx-auto text-maroon" strokeWidth={1.5} />
        <h2 className="mt-3 font-display text-2xl font-bold">{t('backendMissing')}</h2>
        <p className="mt-2 text-muted">{t('backendMissingSub')}</p>
        <Btn className="mt-5 w-full" onClick={() => go('players')}>
          {t('onePhone')} <ChevronRight />
        </Btn>
      </Panel>
    </Screen>
  );
}

/* ---------------- Create / join ---------------- */

function Entry({ onEnter }: { onEnter: (id: string) => void }) {
  const { t } = useT();
  const go = useStore((s) => s.go);
  const savedName = useStore((s) => s.settings.onlineName);
  const updateSettings = useStore((s) => s.updateSettings);
  const setupConfig = useStore((s) => s.setup.config);
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState(() => roomCodeFromLocation() ?? '');
  const [busy, setBusy] = useState<'create' | 'join' | null>(null);
  const [scanning, setScanning] = useState(false);
  const nameInput = useRef<HTMLInputElement>(null);
  const err = useErr();
  const nameOk = name.trim().length > 0;

  const run = async (kind: 'create' | 'join', joinCode = code) => {
    setBusy(kind);
    updateSettings({ onlineName: name.trim() });
    try {
      const res =
        kind === 'create'
          ? await api.createRoom(name.trim(), { ...setupConfig, characters: fitCharacters(setupConfig.characters, MIN_PLAYERS) })
          : await api.joinRoom(joinCode.trim().toUpperCase(), name.trim());
      sfx.paper();
      if (location.search) history.replaceState(null, '', location.pathname);
      onEnter(res.room_id);
    } catch (e) {
      err.show(e);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Screen title={t('multiPhone')} onBack={() => go('mode')}>
      <Panel>
        <label className="block font-display text-lg font-bold">
          {t('yourName')}
          <TextInput ref={nameInput} className="mt-1" value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder={t('yourName')} autoComplete="nickname" />
        </label>
      </Panel>
      <Panel className="mt-4">
        <h2 className="font-display text-xl font-bold">{t('joinRoom')}</h2>
        <TextInput
          className="mt-2 text-center font-mono text-3xl uppercase tracking-[0.4em]"
          value={code}
          maxLength={6}
          inputMode="text"
          autoCapitalize="characters"
          placeholder="ABC123"
          aria-label={t('roomCode')}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        />
        <Btn className="mt-3 w-full" disabled={!nameOk || code.length !== 6 || !!busy} onClick={() => run('join')}>
          {busy === 'join' ? <Loader2 className="animate-spin" /> : <LogIn />} {t('join')}
        </Btn>
        <Btn variant="outline" size="md" className="mt-2 w-full" disabled={!!busy} onClick={() => setScanning(true)}>
          <ScanLine size={18} /> {t('scanQr')}
        </Btn>
      </Panel>
      <div className="my-4 text-center text-muted">— or —</div>
      <Btn variant="outline" className="w-full" disabled={!nameOk || !!busy} onClick={() => run('create')}>
        {busy === 'create' ? <Loader2 className="animate-spin" /> : <Plus />} {t('createRoom')}
      </Btn>
      {scanning && (
        <QrScanner
          accept={parseRoomCode}
          onClose={() => setScanning(false)}
          onResult={(c) => {
            setScanning(false);
            setCode(c);
            // With a name already entered, scanning joins straight away.
            if (nameOk) void run('join', c);
            else {
              err.setMsg(t('yourName'));
              nameInput.current?.focus();
            }
          }}
        />
      )}
      <Toast message={err.msg} />
    </Screen>
  );
}

/* ---------------- Room ---------------- */

function RoomView({ roomId, onExit }: { roomId: string; onExit: () => void }) {
  const { t } = useT();
  const go = useStore((s) => s.go);
  const { state, online, inVoice, bus, refetch } = useRoom(roomId);

  useEffect(() => {
    if (state.kind === 'gone') onExit();
  }, [state.kind, onExit]);

  if (state.kind === 'loading' || state.kind === 'gone')
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-muted">
        <Loader2 className="animate-spin" size={40} />
        {t('connecting')}
      </div>
    );
  if (state.kind === 'error')
    return (
      <Screen title={t('online')} onBack={() => go('menu')}>
        <Panel className="mt-6 text-center">
          <p className="text-maroon">{t('errors_generic', { msg: state.message })}</p>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Btn size="md" onClick={refetch}>
              <RotateCcw size={18} /> Retry
            </Btn>
            <Btn size="md" variant="outline" onClick={onExit}>
              <LogOut size={18} /> {t('leaveRoom')}
            </Btn>
          </div>
        </Panel>
      </Screen>
    );
  return <Room snap={state.snap} online={online} inVoice={inVoice} bus={bus} onExit={onExit} refetch={refetch} />;
}

function Room({
  snap,
  online,
  inVoice,
  bus,
  onExit,
  refetch,
}: {
  snap: RoomSnapshot;
  online: Set<string>;
  inVoice: Set<string>;
  bus: RoomBus;
  onExit: () => void;
  refetch: () => void;
}) {
  const { t } = useT();
  const go = useStore((s) => s.go);
  const err = useErr();
  const [confirmLeave, setConfirmLeave] = useState(false);
  const { room, players, userId } = snap;
  const me = players.find((p) => p.user_id === userId)!;
  const isHost = room.host_user_id === userId;
  const names = useMemo(() => Object.fromEntries(players.map((p) => [p.user_id, p.name])), [players]);
  const voice = useVoice(bus, userId, online, inVoice);

  // Suspense drum-roll for everyone when the result comes in.
  const prevStatus = useRef(room.status);
  const [suspense, setSuspense] = useState(false);
  useEffect(() => {
    if (prevStatus.current === 'investigating' && (room.status === 'result' || room.status === 'finished')) {
      setSuspense(true);
      const id = setTimeout(() => setSuspense(false), 2200);
      prevStatus.current = room.status;
      return () => clearTimeout(id);
    }
    prevStatus.current = room.status;
  }, [room.status]);

  // A chime when someone joins or leaves.
  const prevCount = useRef(players.length);
  useEffect(() => {
    if (players.length > prevCount.current) sfx.join();
    else if (players.length < prevCount.current) sfx.leave();
    prevCount.current = players.length;
  }, [players.length]);

  const act = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
      refetch();
    } catch (e) {
      err.show(e);
    }
  };

  const leave = async () => {
    try {
      await api.leave(room.id);
    } catch {
      /* already gone */
    }
    onExit();
  };

  const body = (() => {
    switch (room.status) {
      case 'lobby':
        return <Lobby snap={snap} online={online} isHost={isHost} act={act} />;
      case 'revealing':
        return <OnlineReveal snap={snap} online={online} isHost={isHost} act={act} />;
      case 'investigating':
        return <OnlineInvestigation snap={snap} isHost={isHost} act={act} />;
      default:
        return suspense ? null : <OnlineResult snap={snap} isHost={isHost} act={act} />;
    }
  })();

  return (
    <Screen
      title={
        <span className="flex items-center gap-2">
          {room.status === 'lobby' ? t('lobby') : `${t('roundShort')} ${room.round}`}
          <span className="rounded-lg border-2 border-edge bg-card px-2 py-0.5 font-mono text-base tracking-widest text-ink">{room.code}</span>
        </span>
      }
      onBack={() => go('menu')}
      right={
        <>
          <HelpButton />
          <IconBtn label={t('leaveRoom')} onClick={() => setConfirmLeave(true)} className="text-maroon">
            <LogOut size={22} />
          </IconBtn>
        </>
      }
    >
      <p className="mb-2 text-sm text-muted">
        {me.name}
        {isHost ? ` · ${t('host')}` : ''}
      </p>
      <VoiceBar voice={voice} myId={userId} names={names} inVoice={inVoice} />
      {room.status !== 'lobby' && room.status !== 'finished' && (
        <GameSteps current={room.status === 'revealing' ? 0 : room.status === 'investigating' ? 1 : 3} />
      )}
      {body}
      <PartyPanel bus={bus} myId={userId} names={names} />
      <SuspenseOverlay show={suspense} />
      <Confirm open={confirmLeave} danger title={t('leaveRoom')} body={t('leaveConfirm')} onCancel={() => setConfirmLeave(false)} onConfirm={leave} />
      <Toast message={err.msg} />
    </Screen>
  );
}

type ActFn = (fn: () => Promise<unknown>) => Promise<void>;

function PlayerList({
  snap,
  online,
  isHost,
  act,
  showSeen,
}: {
  snap: RoomSnapshot;
  online: Set<string>;
  isHost: boolean;
  act?: ActFn;
  showSeen?: boolean;
}) {
  const { t } = useT();
  const { room, players, userId } = snap;
  const canKick = isHost && act && ['lobby', 'result', 'finished'].includes(room.status);
  return (
    <ul className="divide-y divide-line/60 overflow-hidden rounded-2xl border-pop border-edge bg-card shadow-paper">
      <AnimatePresence initial={false}>
        {players.map((p) => {
          const isOnline = online.has(p.user_id) || p.user_id === userId;
          const seen = p.seen_round >= room.round;
          return (
            <motion.li key={p.id} layout initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-3 px-4 py-3">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${isOnline ? 'bg-leaf' : 'bg-line'}`} title={isOnline ? '' : t('offline')} />
              <span className="min-w-0 flex-1 truncate font-display text-lg font-semibold">
                {p.name}
                {p.user_id === userId && <span className="ml-1 text-sm font-normal text-muted">({t('you')})</span>}
              </span>
              {!isOnline && <span className="text-xs text-muted">{t('offline')}</span>}
              {p.user_id === room.host_user_id && (
                <span className="flex items-center gap-1 rounded-full bg-gold/15 px-2 py-0.5 text-xs font-semibold text-gold">
                  <Crown size={12} /> {t('host')}
                </span>
              )}
              {showSeen && (
                <span className={`flex items-center gap-1 text-sm font-semibold ${seen ? 'text-leaf' : 'text-muted'}`}>
                  {seen ? <Check size={16} /> : <Hourglass size={14} />} {seen ? t('seen') : t('notSeen')}
                </span>
              )}
              {canKick && p.user_id !== userId && (
                <IconBtn label={t('kick')} className="h-9 w-9 text-maroon" onClick={() => act!(() => api.kick(room.id, p.id))}>
                  <UserX size={18} />
                </IconBtn>
              )}
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}

/* ---------------- Lobby ---------------- */

function Lobby({ snap, online, isHost, act }: { snap: RoomSnapshot; online: Set<string>; isHost: boolean; act: ActFn }) {
  const { t } = useT();
  const { room, players } = snap;
  const n = players.length;
  const [config, setConfig] = useState<GameConfig>(() => ({ ...room.config, characters: fitCharacters(room.config.characters, Math.max(n, MIN_PLAYERS)) }));
  const [copied, setCopied] = useState(false);
  const [showRules, setShowRules] = useState(false);

  // Keep the deck sized to the number of joined players.
  useEffect(() => {
    if (isHost && n >= MIN_PLAYERS) setConfig((c) => ({ ...c, characters: fitCharacters(c.characters, n) }));
  }, [n, isHost]);

  // Push host edits so other players can see the rules (debounced).
  const first = useRef(true);
  useEffect(() => {
    if (!isHost) return;
    if (first.current) {
      first.current = false;
      return;
    }
    const id = setTimeout(() => void act(() => api.updateConfig(room.id, config)), 700);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, isHost, room.id]);

  const shown = isHost ? config : room.config;
  const valid = validateConfig(config, n).length === 0;

  const share = async () => {
    const url = joinUrl(room.code);
    const text = t('shareText', { code: room.code });
    try {
      if (navigator.share) {
        await navigator.share({ title: t('appName'), text, url });
        return;
      }
    } catch {
      /* cancelled — fall back to copy */
    }
    try {
      await navigator.clipboard.writeText(url ? `${text}\n${url}` : text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div className="space-y-4">
      <Panel className="text-center">
        <p className="text-sm text-muted">{t('roomCode')}</p>
        <p className="font-mono text-5xl font-bold tracking-[0.25em] text-leaf">{room.code}</p>
        <JoinQr code={room.code} />
        <Btn variant="outline" size="md" className="mt-3 w-full" onClick={share}>
          {copied ? <Check size={18} /> : "share" in navigator ? <Share2 size={18} /> : <Copy size={18} />} {copied ? t('copied') : t('shareCode')}
        </Btn>
      </Panel>

      <div>
        <h2 className="mb-2 font-display text-xl font-bold">
          {t('players')} ({n}/{MAX_PLAYERS})
        </h2>
        <PlayerList snap={snap} online={online} isHost={isHost} act={act} />
        {n < MIN_PLAYERS && <p className="mt-2 text-center text-muted">{t('waitingForPlayers', { n, min: MIN_PLAYERS })}</p>}
      </div>

      <Btn variant="ghost" size="md" className="w-full" onClick={() => setShowRules((v) => !v)}>
        {t('editRules')}
      </Btn>
      {showRules && <CharacterEditor config={shown} players={Math.max(n, 1)} onChange={setConfig} readOnly={!isHost} />}

      {isHost ? (
        <div className="sticky bottom-0 bg-paper/90 pb-2 pt-2 backdrop-blur">
          <Btn className="w-full text-xl" disabled={!valid} onClick={() => act(() => api.startRound(room.id, config))}>
            {t('startGame')} <ChevronRight />
          </Btn>
        </div>
      ) : (
        <p className="flex items-center justify-center gap-2 py-4 text-muted">
          <Loader2 className="animate-spin" size={18} /> {t('waitingForHost')}
        </p>
      )}
    </div>
  );
}

/* ---------------- Reveal (own phone) ---------------- */

function OnlineReveal({ snap, online, isHost, act }: { snap: RoomSnapshot; online: Set<string>; isHost: boolean; act: ActFn }) {
  const { t } = useT();
  const { room, players, userId, myRole } = snap;
  const me = players.find((p) => p.user_id === userId)!;
  const seen = me.seen_round >= room.round;
  const [viewing, setViewing] = useState(!seen);
  const [confirm, setConfirm] = useState<'skip' | 'cancel' | null>(null);
  const seenCount = players.filter((p) => p.seen_round >= room.round).length;

  if (viewing && myRole) {
    return (
      <SecretReveal
        key={room.round}
        playerName={me.name}
        character={roleToChar(myRole)}
        // Mark as seen only once the chit is hidden again, so the last player isn't cut off
        // mid-read when the investigation opens.
        onHidden={() => {
          setViewing(false);
          if (!seen) void act(() => api.markSeen(room.id));
        }}
      />
    );
  }

  return (
    <div className="space-y-4">
      <Panel className="text-center">
        <p className="font-display text-lg">{t('waitingOthers')}</p>
        <p className="mt-1 text-muted">{t('viewedCount', { done: seenCount, total: players.length })}</p>
        <Btn variant="outline" size="md" className="mt-3 w-full" onClick={() => setViewing(true)} disabled={!myRole}>
          <Eye size={18} /> {t('yourChit', { name: me.name })}
        </Btn>
        <p className="mt-2 text-xs text-muted">{t('yourChitStays')}</p>
      </Panel>
      <PlayerList snap={snap} online={online} isHost={isHost} showSeen />
      {isHost && (
        <div className="grid grid-cols-2 gap-3">
          <Btn variant="outline" size="md" onClick={() => setConfirm('skip')}>
            <SkipForward size={18} /> {t('skipWaiting')}
          </Btn>
          <Btn variant="ghost" size="md" className="text-maroon" onClick={() => setConfirm('cancel')}>
            <Ban size={18} /> {t('cancelRound')}
          </Btn>
        </div>
      )}
      <Confirm
        open={confirm === 'skip'}
        title={t('skipWaiting')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void act(() => api.forceInvestigation(room.id));
        }}
      />
      <Confirm
        open={confirm === 'cancel'}
        danger
        title={t('cancelRound')}
        body={t('cancelRoundConfirm')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void act(() => api.cancelRound(room.id));
        }}
      />
    </div>
  );
}

/* ---------------- Investigation ---------------- */

function OnlineInvestigation({ snap, isHost, act }: { snap: RoomSnapshot; isHost: boolean; act: ActFn }) {
  const { t } = useT();
  const { room, players, rounds, userId, myRole } = snap;
  const me = players.find((p) => p.user_id === userId)!;
  const current = rounds.find((r) => r.round === room.round);
  const police = players.find((p) => p.id === current?.police_player_id);
  const iAmPolice = !!police && police.id === me.id;
  const [peek, setPeek] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [sending, setSending] = useState(false);
  const suspects: Player[] = players.filter((p) => p.id !== police?.id).map((p) => ({ id: p.id, name: p.name }));

  return (
    <div>
      {police && <PoliceAnnounce name={police.name} />}
      {iAmPolice ? (
        <SuspectPicker
          suspects={suspects}
          disabled={sending}
          onAccuse={(id) => {
            setSending(true);
            void act(() => api.accuse(room.id, id)).finally(() => setSending(false));
          }}
        />
      ) : (
        <div className="mt-6 space-y-4 text-center">
          <motion.p animate={{ opacity: [0.5, 1, 0.5] }} transition={{ repeat: Infinity, duration: 1.6 }} className="font-display text-xl">
            {t('policeChoosing', { name: police?.name ?? '…' })}
          </motion.p>
          {peek && myRole ? (
            <SecretReveal playerName={me.name} character={roleToChar(myRole)} onHidden={() => setPeek(false)} />
          ) : (
            <Btn variant="outline" size="md" className="w-full" onClick={() => setPeek(true)} disabled={!myRole}>
              <Eye size={18} /> {t('yourChit', { name: me.name })}
            </Btn>
          )}
        </div>
      )}
      {isHost && (
        <Btn variant="ghost" size="md" className="mt-4 w-full text-maroon" onClick={() => setConfirmCancel(true)}>
          <Ban size={18} /> {t('cancelRound')}
        </Btn>
      )}
      <Confirm
        open={confirmCancel}
        danger
        title={t('cancelRound')}
        body={t('cancelRoundConfirm')}
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => {
          setConfirmCancel(false);
          void act(() => api.cancelRound(room.id));
        }}
      />
    </div>
  );
}

/* ---------------- Result & scoreboard ---------------- */

function OnlineResult({ snap, isHost, act }: { snap: RoomSnapshot; isHost: boolean; act: ActFn }) {
  const { t } = useT();
  const { room, players, rounds, revealed } = snap;
  const recordOnlineGame = useStore((s) => s.recordOnlineGame);
  const finished = room.status === 'finished';
  const last = rounds[rounds.length - 1];
  const [confirm, setConfirm] = useState<'end' | 'rematch' | null>(null);
  const name = (id: string | null) => players.find((p) => p.id === id)?.name ?? '?';
  const plist: Player[] = useMemo(() => players.map((p) => ({ id: p.id, name: p.name })), [players]);
  const totals = useMemo(() => Object.fromEntries(players.map((p) => [p.id, p.total_score])), [players]);
  const limitHit = room.config.roundsLimit > 0 && room.round >= room.config.roundsLimit;

  useEffect(() => {
    if (!finished || rounds.length === 0) return;
    sfx.celebrate();
    const ranked = rankPlayers(plist, totals);
    recordOnlineGame({
      id: `${room.id}-${rounds[0].created_at}`,
      startedAt: Date.parse(rounds[0].created_at),
      endedAt: Date.now(),
      rounds: rounds.length,
      players: ranked.map((r) => ({ name: r.name, total: r.total })),
      winners: ranked.filter((r) => r.rank === 1).map((r) => r.name),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  const rows =
    last && last.status === 'result'
      ? revealed
          .map((r) => ({ id: r.player_id, name: name(r.player_id), character: roleToChar(r), score: last.scores?.[r.player_id] ?? 0 }))
          .sort((a, b) => (players.find((p) => p.id === a.id)?.seat ?? 0) - (players.find((p) => p.id === b.id)?.seat ?? 0))
      : [];

  return (
    <div className="space-y-4">
      {finished && <Confetti />}
      {finished && <WinnerBanner players={plist} totals={totals} />}
      {last && last.status === 'result' && last.correct !== null && (
        <OutcomeBanner
          playSound={!finished}
          correct={last.correct}
          police={name(last.police_player_id)}
          thief={name(last.thief_player_id)}
          accused={name(last.accused_player_id)}
        />
      )}
      {rows.length > 0 && <RevealGrid key={last?.round} rows={rows} />}
      <div>
        <h2 className="mb-2 font-display text-xl font-bold">{t('scoreboard')}</h2>
        <p className="mb-2 text-sm text-muted">
          {room.config.roundsLimit > 0 ? t('roundsOf', { n: room.round, total: room.config.roundsLimit }) : t('roundsPlayed', { n: room.round })}
        </p>
        <ScoreTable players={plist} totals={totals} lastRound={last?.scores ?? undefined} highlightId={players.find((p) => p.user_id === snap.userId)?.id} quiet={finished} />
      </div>

      {isHost ? (
        <div className="sticky bottom-0 grid grid-cols-2 gap-3 bg-paper/90 pb-2 pt-2 backdrop-blur">
          {finished ? (
            <Btn className="col-span-2" onClick={() => setConfirm('rematch')}>
              <RotateCcw /> {t('rematch')}
            </Btn>
          ) : (
            <>
              <Btn className="col-span-2" disabled={limitHit || players.length < MIN_PLAYERS} onClick={() => act(() => api.startRound(room.id, null))}>
                {t('nextRound')} <ChevronRight />
              </Btn>
              <Btn size="md" variant="outline" onClick={() => setConfirm('end')}>
                <Flag size={18} /> {t('endGame')}
              </Btn>
              <Btn size="md" variant="outline" onClick={() => setConfirm('rematch')}>
                <RotateCcw size={18} /> {t('restart')}
              </Btn>
            </>
          )}
        </div>
      ) : (
        <p className="flex items-center justify-center gap-2 py-3 text-muted">
          <Loader2 className="animate-spin" size={18} /> {t('waitingForHost')}
        </p>
      )}
      <Confirm
        open={confirm === 'end'}
        title={t('endGame')}
        body={t('endConfirm')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void act(() => api.endGame(room.id));
        }}
      />
      <Confirm
        open={confirm === 'rematch'}
        title={t('rematch')}
        body={t('restartConfirm')}
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          setConfirm(null);
          void act(() => api.rematch(room.id));
        }}
      />
    </div>
  );
}


/** QR code of the room's join link, for friends nearby to scan. */
function JoinQr({ code }: { code: string }) {
  const { t } = useT();
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(joinUrl(code), { errorCorrectionLevel: 'M', margin: 1, width: 480, color: { dark: '#1f2a24', light: '#ffffff' } })
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setSrc(null));
    return () => {
      alive = false;
    };
  }, [code]);
  return (
    <div className="mt-3 flex flex-col items-center">
      {/* Always dark-on-white so phone cameras can read it in every theme. */}
      <div className="rounded-2xl bg-white p-2 shadow-paper">
        {src ? (
          <img src={src} alt={`QR code for room ${code}`} width={200} height={200} className="h-[200px] w-[200px]" />
        ) : (
          <div className="flex h-[200px] w-[200px] items-center justify-center text-muted">
            <QrCode size={48} />
          </div>
        )}
      </div>
      <p className="mt-2 text-sm text-muted">{t('scanToJoin')}</p>
    </div>
  );
}
