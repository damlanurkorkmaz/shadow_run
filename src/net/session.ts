import { AppState } from 'react-native';
import { getToken } from '../account';
import { WS_URL } from './api';
import {
  type ClientMsg,
  type DrawInfo,
  type EndInfo,
  type BlockedInfo,
  type FriendInfo,
  PROTOCOL_VERSION,
  type RoomInfo,
  type ServerMsg,
  type Snapshot,
} from './protocol';
import { serverError, t } from '../i18n';
import { getStore } from '../store';

export type SessionStatus = 'idle' | 'connecting' | 'online' | 'offline';

export type Invite = { from: { id: string; name: string; kacakChar: string }; code: string };
export type Said = Extract<ServerMsg, { t: 'said' }>;

type State = {
  status: SessionStatus;
  room: RoomInfo | null;
  draw: DrawInfo | null;
  error: string | null;
  /** The friends list, once the server sent it. */
  friends: FriendInfo[] | null;
  /** A friend calling this player into their room. */
  invite: Invite | null;
  /** Players this one blocked, once the server sent the list. */
  blocks: BlockedInfo[] | null;
  /** Last player this one reported (the server confirmed it). */
  reported: string | null;
};

type Listener = () => void;

/**
 * One WebSocket to the game server for the whole app. It reconnects on its own and, after a
 * reconnect, rejoins the room it was in, so a short drop does not cost a player their seat.
 */
let ws: WebSocket | null = null;
let state: State = { status: 'idle', room: null, draw: null, error: null, friends: null, invite: null, blocks: null, reported: null };
let wanted = false;
let retry = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let rejoinCode: string | null = null;
const queue: ClientMsg[] = [];
const listeners = new Set<Listener>();
const snapListeners = new Set<(s: Snapshot) => void>();
const endListeners = new Set<(e: EndInfo) => void>();
const drawListeners = new Set<(d: DrawInfo) => void>();
export type VoiceReply = { url: string; token: string } | { error: string };
const voiceListeners = new Set<(v: VoiceReply) => void>();
const saidListeners = new Set<(m: Said) => void>();

const emit = () => listeners.forEach((l) => l());
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  emit();
};

const rawSend = (msg: ClientMsg) => {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(msg));
    return true;
  }
  return false;
};

const open = () => {
  const token = getToken();
  if (!token) {
    set({ status: 'offline', error: t.needNickname });
    return;
  }
  set({ status: 'connecting' });
  const sock = new WebSocket(WS_URL);
  ws = sock;
  sock.onopen = () => {
    retry = 0;
    sock.send(JSON.stringify({ t: 'hello', token, v: PROTOCOL_VERSION } satisfies ClientMsg));
  };
  sock.onmessage = (ev) => {
    let msg: ServerMsg;
    try {
      msg = JSON.parse(String(ev.data));
    } catch {
      return;
    }
    switch (msg.t) {
      case 'hi': {
        set({ status: 'online', error: null });
        rawSend({ t: 'look', glow: getStore().glow });
        if (rejoinCode) rawSend({ t: 'join', code: rejoinCode });
        while (queue.length) rawSend(queue.shift()!);
        break;
      }
      case 'room':
        rejoinCode = msg.room.code;
        set({ room: msg.room, error: null });
        break;
      case 'left':
        rejoinCode = null;
        set({ room: null, draw: null });
        break;
      case 'draw': {
        const d: DrawInfo = { seats: msg.seats, golgeId: msg.golgeId, startsIn: msg.startsIn, map: msg.map, mode: msg.mode };
        set({ draw: d });
        drawListeners.forEach((l) => l(d));
        break;
      }
      case 's':
        snapListeners.forEach((l) => l(msg));
        break;
      case 'end':
        endListeners.forEach((l) => l(msg));
        break;
      case 'said':
        saidListeners.forEach((l) => l(msg));
        break;
      case 'friends':
        set({ friends: msg.list });
        break;
      case 'blocks':
        set({ blocks: msg.list });
        break;
      case 'reported':
        set({ reported: msg.id });
        break;
      case 'invited':
        // an invite into the room this player is already in, or one during a round, is not shown
        if (state.room?.code === msg.code) break;
        set({ invite: { from: msg.from, code: msg.code } });
        break;
      case 'voice':
        voiceListeners.forEach((l) => l({ url: msg.url, token: msg.token }));
        break;
      case 'err':
        if (msg.code === 'no-voice') {
          voiceListeners.forEach((l) => l({ error: serverError(msg.code, msg.msg) }));
          break;
        }
        if (msg.code === 'no-room' || msg.code === 'started' || msg.code === 'full') rejoinCode = null;
        set({ error: serverError(msg.code, msg.msg) });
        break;
    }
  };
  sock.onclose = () => {
    if (ws !== sock) return;
    ws = null;
    if (!wanted) {
      set({ status: 'idle' });
      return;
    }
    set({ status: 'offline' });
    const delay = Math.min(8000, 500 * 2 ** retry++);
    retryTimer = setTimeout(open, delay);
  };
  sock.onerror = () => {
    // onclose follows and handles the retry
  };
};

export const session = {
  get: () => state,
  subscribe(l: Listener) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  },
  onSnapshot(l: (s: Snapshot) => void) {
    snapListeners.add(l);
    return () => {
      snapListeners.delete(l);
    };
  },
  onEnd(l: (e: EndInfo) => void) {
    endListeners.add(l);
    return () => {
      endListeners.delete(l);
    };
  },
  onDraw(l: (d: DrawInfo) => void) {
    drawListeners.add(l);
    return () => {
      drawListeners.delete(l);
    };
  },
  /** Replies to a team radio token request. */
  onVoice(l: (v: VoiceReply) => void) {
    voiceListeners.add(l);
    return () => {
      voiceListeners.delete(l);
    };
  },
  /** Quick messages from teammates during an online round. */
  onSaid(l: (m: Said) => void) {
    saidListeners.add(l);
    return () => {
      saidListeners.delete(l);
    };
  },
  dismissInvite() {
    set({ invite: null });
  },
  connect() {
    wanted = true;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) return;
    if (retryTimer) clearTimeout(retryTimer);
    open();
  },
  /** Sends now if connected, otherwise right after the next successful sign-in. */
  send(msg: ClientMsg) {
    if (state.status === 'online' && rawSend(msg)) return;
    if (msg.t !== 'in') queue.push(msg);
    session.connect();
  },
  /** Stick input goes only when connected; stale movement is useless later. */
  sendInput(msg: Extract<ClientMsg, { t: 'in' }>) {
    if (state.status === 'online') rawSend(msg);
  },
  clearError() {
    set({ error: null });
  },
  leaveRoom() {
    rejoinCode = null;
    rawSend({ t: 'leave' });
    set({ room: null, draw: null });
  },
  disconnect() {
    wanted = false;
    rejoinCode = null;
    if (retryTimer) clearTimeout(retryTimer);
    queue.length = 0;
    ws?.close();
    ws = null;
    set({ status: 'idle', room: null, draw: null, friends: null, invite: null, blocks: null, reported: null });
  },
};

// coming back to the app after the phone slept: reconnect straight away
AppState.addEventListener('change', (s) => {
  if (s === 'active' && wanted && (!ws || ws.readyState === WebSocket.CLOSED)) {
    retry = 0;
    if (retryTimer) clearTimeout(retryTimer);
    open();
  }
});
