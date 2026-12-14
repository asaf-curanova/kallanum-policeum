import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Mic, MicOff, Phone, PhoneOff, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BOARD, SoundBoard } from '../components/RoundViews';
import { Btn } from '../components/ui';
import type { MsgKey } from '../lib/i18n';
import { sfx, vibrate, type SfxName } from '../lib/sound';
import { useT } from '../lib/useT';
import { useStore } from '../store/store';
import type { RoomBus, RoomMsg } from './useRoom';

/* =====================================================================================
 * Voice call
 *
 * A peer-to-peer WebRTC audio mesh: every player in the call holds one connection to
 * every other player, and the audio never passes through the game server. The room's
 * realtime channel only carries the short set-up messages:
 *   v-hello  "I am in the call" (also sent again to repair a lost connection)
 *   v-here   reply from a player who is waiting for the newcomer to call them
 *   v-sig    the WebRTC offer / answer, addressed to one player
 *   v-bye    "I left the call"
 * Of any two players, the one with the smaller id always makes the offer, so two
 * players can never call each other at the same moment.
 * ===================================================================================== */

const ICE: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

interface Peer {
  pc: RTCPeerConnection;
  audio: HTMLAudioElement;
  /** When this attempt started; a young attempt is left alone to finish connecting. */
  since: number;
}

/** Setting up a call can take a while on slow networks; do not restart it before this. */
const SETUP_MS = 15000;

/** Resolves once the connection has collected its network routes (or after a short wait). */
function gathered(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      pc.removeEventListener('icegatheringstatechange', check);
      clearTimeout(timer);
      resolve();
    };
    const check = () => pc.iceGatheringState === 'complete' && done();
    const timer = setTimeout(done, 2500);
    pc.addEventListener('icegatheringstatechange', check);
  });
}

export function useVoice(bus: RoomBus, myId: string, online: Set<string>, inVoice: Set<string>) {
  const [joined, setJoined] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mic, setMic] = useState(true);
  const [speaker, setSpeaker] = useState(true);
  const [connected, setConnected] = useState<Set<string>>(new Set());
  const [speaking, setSpeaking] = useState<Set<string>>(new Set());
  const [error, setError] = useState(false);

  const stream = useRef<MediaStream | null>(null);
  const peers = useRef(new Map<string, Peer>());
  const joinedRef = useRef(false);
  const micRef = useRef(true);
  const speakerRef = useRef(true);
  const actx = useRef<AudioContext | null>(null);
  const meters = useRef(new Map<string, AnalyserNode>());
  const inVoiceRef = useRef(inVoice);
  inVoiceRef.current = inVoice;

  const isUp = (id: string) => peers.current.get(id)?.pc.connectionState === 'connected';
  /** Connected, or still within its set-up time. */
  const isBusy = (id: string) => {
    const p = peers.current.get(id);
    return !!p && (p.pc.connectionState === 'connected' || Date.now() - p.since < SETUP_MS);
  };
  const sync = useCallback(() => setConnected(new Set([...peers.current.keys()].filter(isUp))), []);

  /** Watch a stream's loudness so the UI can show who is talking. */
  const meter = (id: string, s: MediaStream) => {
    try {
      const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      actx.current ??= new C();
      const a = actx.current.createAnalyser();
      a.fftSize = 256;
      actx.current.createMediaStreamSource(s).connect(a);
      meters.current.set(id, a);
    } catch {
      /* the "talking" ring is optional */
    }
  };

  const drop = useCallback(
    (id: string) => {
      const p = peers.current.get(id);
      if (!p) return;
      peers.current.delete(id);
      meters.current.delete(id);
      p.pc.onconnectionstatechange = null;
      p.pc.ontrack = null;
      p.pc.close();
      p.audio.srcObject = null;
      p.audio.remove();
      sync();
    },
    [sync],
  );

  const hello = useCallback(() => bus.send({ k: 'v-hello', from: myId, have: [...peers.current.keys()].filter(isUp) }), [bus, myId]);

  const make = useCallback(
    (id: string) => {
      drop(id);
      const pc = new RTCPeerConnection({ iceServers: ICE });
      const audio = document.createElement('audio');
      audio.autoplay = true;
      audio.setAttribute('playsinline', '');
      audio.muted = !speakerRef.current;
      audio.style.display = 'none';
      document.body.appendChild(audio);
      const local = stream.current;
      local?.getTracks().forEach((t) => pc.addTrack(t, local));
      pc.ontrack = (e) => {
        const s = e.streams[0] ?? new MediaStream([e.track]);
        audio.srcObject = s;
        void audio.play().catch(() => undefined);
        meter(id, s);
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          drop(id);
          // Ask again in a moment; whoever has the smaller id will redial.
          setTimeout(() => joinedRef.current && hello(), 1500);
        } else sync();
      };
      peers.current.set(id, { pc, audio, since: Date.now() });
      return pc;
    },
    [drop, hello, sync],
  );

  const send = useCallback(
    async (id: string, pc: RTCPeerConnection) => {
      await gathered(pc);
      // Skip if this connection was replaced while it was collecting routes.
      if (peers.current.get(id)?.pc === pc && pc.localDescription) bus.send({ k: 'v-sig', from: myId, to: id, d: pc.localDescription.toJSON() });
    },
    [bus, myId],
  );

  const offer = useCallback(
    async (id: string) => {
      try {
        const pc = make(id);
        await pc.setLocalDescription(await pc.createOffer());
        await send(id, pc);
      } catch {
        drop(id);
      }
    },
    [make, send, drop],
  );

  const onSignal = useCallback(
    async (from: string, d: RTCSessionDescriptionInit) => {
      try {
        if (d.type === 'offer') {
          const pc = make(from);
          await pc.setRemoteDescription(d);
          await pc.setLocalDescription(await pc.createAnswer());
          await send(from, pc);
        } else if (d.type === 'answer') {
          const p = peers.current.get(from);
          if (p && p.pc.signalingState === 'have-local-offer') await p.pc.setRemoteDescription(d);
        }
      } catch {
        drop(from);
      }
    },
    [make, send, drop],
  );

  useEffect(
    () =>
      bus.on((m: RoomMsg) => {
        if (!joinedRef.current || m.from === myId) return;
        const from = m.from;
        if (m.k === 'v-bye') drop(from);
        else if (m.k === 'v-hello') {
          const have = Array.isArray(m.have) ? (m.have as unknown[]) : [];
          if (have.includes(myId) && isUp(from)) return; // already talking
          if (!have.includes(myId) && isBusy(from) && !isUp(from)) return; // a call to them is already being set up
          if (myId < from) void offer(from);
          else bus.send({ k: 'v-here', from: myId, to: from });
        } else if (m.to !== myId) return;
        else if (m.k === 'v-here') {
          if (myId < from && !isBusy(from)) void offer(from);
        } else if (m.k === 'v-sig' && m.d && typeof m.d === 'object') void onSignal(from, m.d as RTCSessionDescriptionInit);
      }),
    [bus, myId, drop, offer, onSignal],
  );

  const leave = useCallback(() => {
    if (!joinedRef.current && !stream.current) return;
    if (joinedRef.current) bus.send({ k: 'v-bye', from: myId });
    joinedRef.current = false;
    bus.setInVoice(false);
    [...peers.current.keys()].forEach(drop);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    meters.current.clear();
    void actx.current?.close().catch(() => undefined);
    actx.current = null;
    setJoined(false);
    setConnected(new Set());
    setSpeaking(new Set());
  }, [bus, myId, drop]);

  const join = useCallback(async () => {
    if (joinedRef.current || busy) return;
    setBusy(true);
    setError(false);
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      stream.current = s;
      joinedRef.current = true;
      micRef.current = true;
      setMic(true);
      setJoined(true);
      meter(myId, s);
      void actx.current?.resume().catch(() => undefined);
      bus.setInVoice(true);
      hello();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }, [bus, busy, hello, myId]);

  const toggleMic = useCallback(() => {
    micRef.current = !micRef.current;
    stream.current?.getAudioTracks().forEach((t) => (t.enabled = micRef.current));
    setMic(micRef.current);
  }, []);

  const toggleSpeaker = useCallback(() => {
    speakerRef.current = !speakerRef.current;
    peers.current.forEach((p) => (p.audio.muted = !speakerRef.current));
    setSpeaker(speakerRef.current);
  }, []);

  // Hang up on players who went offline.
  useEffect(() => {
    [...peers.current.keys()].filter((id) => !online.has(id)).forEach(drop);
  }, [online, drop]);

  // While in the call: light up whoever is talking, and redial anyone we are missing.
  useEffect(() => {
    if (!joined) return;
    const buf = new Uint8Array(256);
    const talk = setInterval(() => {
      const now = new Set<string>();
      meters.current.forEach((a, id) => {
        if (id === myId && !micRef.current) return;
        a.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += (buf[i] - 128) ** 2;
        if (Math.sqrt(sum / buf.length) / 128 > 0.035) now.add(id);
      });
      setSpeaking((prev) => (prev.size === now.size && [...now].every((id) => prev.has(id)) ? prev : now));
    }, 220);
    const repair = setInterval(() => {
      if ([...inVoiceRef.current].some((id) => id !== myId && !isBusy(id))) hello();
    }, 6000);
    return () => {
      clearInterval(talk);
      clearInterval(repair);
    };
  }, [joined, myId, hello]);

  // Leaving the room ends the call.
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  useEffect(() => () => leaveRef.current(), []);

  return { joined, busy, mic, speaker, connected, speaking, error, join, leave, toggleMic, toggleSpeaker };
}

export type Voice = ReturnType<typeof useVoice>;

function RoundToggle({ on, label, onClick, children, danger }: { on: boolean; label: string; onClick: () => void; children: React.ReactNode; danger?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={on}
      onClick={() => {
        sfx.tap();
        onClick();
      }}
      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-pop border-edge shadow-paper transition-transform active:translate-y-[2px] active:shadow-none ${
        danger ? 'bg-maroon text-maroonink' : on ? 'bg-leaf text-leafink' : 'bg-card text-maroon'
      }`}
    >
      {children}
    </button>
  );
}

/** The call strip at the top of an online room. */
export function VoiceBar({ voice, myId, names, inVoice }: { voice: Voice; myId: string; names: Record<string, string>; inVoice: Set<string> }) {
  const { t } = useT();
  const others = [...inVoice].filter((id) => id !== myId && names[id]);

  if (!voice.joined)
    return (
      <div className="mb-3 rounded-2xl border-pop border-edge bg-card p-3 shadow-paper">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-pop border-edge bg-leaf text-leafink">
            <Phone size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-display text-lg font-bold leading-tight">{t('voiceChat')}</p>
            <p className="truncate text-sm text-muted">{others.length ? t('voiceInCall', { names: others.map((id) => names[id]).join(', ') }) : t('voiceSub')}</p>
          </div>
          <Btn size="md" disabled={voice.busy} onClick={() => void voice.join()}>
            {voice.busy ? <Loader2 size={18} className="animate-spin" /> : <Mic size={18} />} {t('voiceJoin')}
          </Btn>
        </div>
        {voice.error && <p className="mt-2 text-sm font-semibold text-maroon">{t('voiceError')}</p>}
      </div>
    );

  return (
    <div className="mb-3 rounded-2xl border-pop border-edge bg-card p-3 shadow-paper">
      <div className="flex items-center gap-2">
        <RoundToggle on={voice.mic} label={voice.mic ? t('micOn') : t('micOff')} onClick={voice.toggleMic}>
          {voice.mic ? <Mic size={22} /> : <MicOff size={22} />}
        </RoundToggle>
        <RoundToggle on={voice.speaker} label={voice.speaker ? t('speakerOn') : t('speakerOff')} onClick={voice.toggleSpeaker}>
          {voice.speaker ? <Volume2 size={22} /> : <VolumeX size={22} />}
        </RoundToggle>
        <p className="min-w-0 flex-1 px-1 text-sm leading-tight text-muted">
          {!voice.mic ? t('micOff') : others.length === 0 ? t('voiceAlone') : t('voiceLive')}
        </p>
        <RoundToggle danger on label={t('voiceLeave')} onClick={voice.leave}>
          <PhoneOff size={22} />
        </RoundToggle>
      </div>
      <ul className="mt-2 flex flex-wrap gap-1.5">
        {[myId, ...others].map((id) => {
          const me = id === myId;
          const up = me || voice.connected.has(id);
          const talking = voice.speaking.has(id);
          return (
            <li
              key={id}
              className={`flex items-center gap-1 rounded-full border-2 px-2.5 py-0.5 font-display text-sm font-semibold transition ${
                talking ? 'border-edge bg-leaf text-leafink' : 'border-line bg-paper2/60'
              } ${up ? '' : 'opacity-50'}`}
            >
              {!up ? <Loader2 size={12} className="animate-spin" /> : me && !voice.mic ? <MicOff size={12} /> : <Mic size={12} />}
              <span className="max-w-[7rem] truncate">{me ? t('you') : names[id]}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* =====================================================================================
 * Shared sounds, reactions and quick phrases
 * ===================================================================================== */

const REACTIONS = ['👏', '😂', '😡', '🤔', '🙈', '❤️'];
const PHRASES: MsgKey[] = ['sayNotMe', 'sayIKnow', 'sayLiar', 'sayHurry', 'sayGoodGame'];

interface Pop {
  id: number;
  float?: string; // emoji drifting up the screen
  text?: string; // speech bubble
  name: string;
  x: number;
}

let popId = 0;

/** Sound board, emoji reactions and quick phrases that everyone in the room sees and hears. */
export function PartyPanel({ bus, myId, names }: { bus: RoomBus; myId: string; names: Record<string, string> }) {
  const { t } = useT();
  const vibration = useStore((s) => s.settings.vibration);
  const [pops, setPops] = useState<Pop[]>([]);
  const lastSent = useRef(0);
  const seen = useRef(new Map<string, number[]>());
  const namesRef = useRef(names);
  namesRef.current = names;
  const tRef = useRef(t);
  tRef.current = t;

  const show = useCallback((m: RoomMsg) => {
    const name = namesRef.current[m.from];
    if (!name) return; // not a player in this room
    let pop: Omit<Pop, 'id' | 'name' | 'x'> | null = null;
    if (m.k === 'fx') {
      const b = BOARD.find((x) => x.play === m.n);
      if (!b) return;
      (sfx[b.play as SfxName] as () => void)();
      pop = { text: b.emoji };
    } else if (m.k === 'react') {
      const e = REACTIONS[m.e as number];
      if (!e) return;
      pop = { float: e };
    } else if (m.k === 'say') {
      const key = PHRASES[m.p as number];
      if (!key) return;
      pop = { text: tRef.current(key) };
    }
    if (!pop) return;
    const item: Pop = { ...pop, id: ++popId, name, x: 12 + Math.random() * 70 };
    setPops((p) => [...p.slice(-11), item]);
    setTimeout(() => setPops((p) => p.filter((q) => q.id !== item.id)), pop.float ? 2400 : 3000);
  }, []);

  useEffect(
    () =>
      bus.on((m) => {
        if (m.k !== 'fx' && m.k !== 'react' && m.k !== 'say') return;
        // Nobody gets to flood the room: at most 4 a second from one player.
        const now = Date.now();
        const recent = (seen.current.get(m.from) ?? []).filter((x) => now - x < 1000);
        if (recent.length >= 4) return;
        seen.current.set(m.from, [...recent, now]);
        show(m);
      }),
    [bus, show],
  );

  const emit = (m: Omit<RoomMsg, 'from'>) => {
    const now = Date.now();
    if (now - lastSent.current < 300) return;
    lastSent.current = now;
    const msg = { ...m, from: myId } as RoomMsg;
    bus.send(msg);
    show(msg); // my own phone plays it too
    vibrate(20, vibration);
  };

  const bubbles = pops.filter((p) => p.text).slice(-3);
  return (
    <section className="mt-6 rounded-2xl border-pop border-edge bg-card p-3 shadow-paper">
      <p className="text-center font-display text-sm font-bold text-muted">{t('partyTitle')}</p>
      <div className="mt-2 flex justify-between gap-1">
        {REACTIONS.map((e, i) => (
          <motion.button
            key={e}
            type="button"
            aria-label={e}
            whileTap={{ scale: 1.5, rotate: 12 }}
            onClick={() => emit({ k: 'react', e: i })}
            className="flex h-11 flex-1 items-center justify-center rounded-full border-2 border-edge bg-paper2/60 text-2xl"
          >
            {e}
          </motion.button>
        ))}
      </div>
      <div className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">
        {PHRASES.map((k, i) => (
          <button
            key={k}
            type="button"
            onClick={() => emit({ k: 'say', p: i })}
            className="shrink-0 rounded-full border-2 border-edge bg-leaf px-3 py-1.5 font-display text-sm font-bold text-leafink active:translate-y-[1px]"
          >
            {t(k)}
          </button>
        ))}
      </div>
      <SoundBoard title={t('soundboardAll')} onPlay={(n) => emit({ k: 'fx', n })} />

      {/* everything the room sends shows up here, on top of the game */}
      <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-live="polite">
        <div className="safe-top absolute inset-x-0 top-14 flex flex-col items-center gap-1.5 px-4">
          <AnimatePresence>
            {bubbles.map((p) => (
              <motion.div
                key={p.id}
                layout
                initial={{ opacity: 0, y: -16, scale: 0.8 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="max-w-full rounded-2xl border-pop border-edge bg-card px-3 py-1.5 font-display font-bold shadow-paper"
              >
                <span className="text-leaf">{p.name}:</span> {p.text}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
        <AnimatePresence>
          {pops
            .filter((p) => p.float)
            .map((p) => (
              <motion.div
                key={p.id}
                className="absolute bottom-24 flex flex-col items-center"
                style={{ left: `${p.x}%` }}
                initial={{ y: 0, opacity: 0, scale: 0.4 }}
                animate={{ y: '-55vh', opacity: [0, 1, 1, 0], scale: [0.4, 1.3, 1.1, 1], x: [0, 14, -10, 6] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 2.3, ease: 'easeOut' }}
              >
                <span className="text-5xl">{p.float}</span>
                <span className="rounded-full border-2 border-edge bg-card px-2 font-display text-xs font-bold">{p.name}</span>
              </motion.div>
            ))}
        </AnimatePresence>
      </div>
    </section>
  );
}
