import { randomInt } from 'node:crypto';
import type { WebSocket } from 'ws';
import { createGame, results, type Seat, step } from '../../src/game/engine';
import { isMapId, type MapId, mapById } from '../../src/game/map';
import { isGlowId } from '../../src/game/glow';
import { TUNING } from '../../src/game/tuning';
import { EMPTY_INPUT, type GameEvent, type GameMode, type GameState, type Input, isGameMode } from '../../src/game/types';
import {
  type ClientMsg,
  GOLGE_IDS,
  isReportReason,
  isRoomCode,
  isSayId,
  KACAK_IDS,
  MAX_FRIENDS,
  makeRoomCode,
  type Profile,
  PROTOCOL_VERSION,
  type RoomInfo,
  type ServerMsg,
  snapshotFor,
} from '../../src/net/protocol';
import type { Db } from './db';
import type { Voice } from './voice';

const TICK_HZ = 30;
const SNAP_EVERY = 2; // 15 snapshots a second
const DRAW_SECONDS = Number(process.env.DRAW_SECONDS) || 4.5;
const MAX_PLAYERS = 6;
const MIN_SEATS = 4;
const EMPTY_ROOM_TTL = 60_000;
/** Tests shorten rounds with this; production leaves it unset. */
const ROUND_SECONDS = Number(process.env.ROUND_SECONDS) || undefined;
// names that read naturally in both Turkish and English
const BOT_NAMES = ['Ada', 'Can', 'Ela', 'Mia', 'Leo', 'Kai'];

const rand = () => randomInt(0, 1_000_000) / 1_000_000;
const pick = <T>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];

type Member = {
  profile: Profile;
  conn: Conn | null;
  joinedAt: number;
  /** Last radio permission sent to the voice server, so unchanged states are not re-sent. */
  radio?: boolean;
  /** Pressed Rematch after the last round. */
  again?: boolean;
};

type Room = {
  code: string;
  hostId: string;
  members: Map<string, Member>;
  phase: 'lobby' | 'draw' | 'play';
  fillBots: boolean;
  map: MapId;
  mode: GameMode;
  round: number;
  game: GameState | null;
  inputs: Record<string, Input>;
  pending: GameEvent[];
  timer: NodeJS.Timeout | null;
  emptySince: number | null;
};

export type Conn = {
  ws: WebSocket;
  profile: Profile | null;
  roomCode: string | null;
  msgCount: number;
  windowStart: number;
  /** Lantern colour this player picked; only for looks. */
  glow?: string;
  /** Last quick message, for rate limiting. */
  lastSay?: number;
  /** Last invite by friend id, for rate limiting. */
  invites?: Map<string, number>;
};

/** Seconds between two quick messages, and between two invites to the same friend. */
const SAY_GAP = 1000;
/** Reports one player can file in a day. */
const REPORTS_PER_DAY = 20;
const INVITE_GAP = 10_000;

/** Re-sends the radio bans this often during a round, in case someone joined late with an older token. */
const RADIO_REFRESH_TICKS = TICK_HZ * 5;

export const createRooms = (db: Db, voice: Voice | null = null) => {
  const rooms = new Map<string, Room>();
  let closed = false;
  /** Who has the app connected right now, for friends' online dots and invites. */
  const online = new Map<string, Set<Conn>>();
  const goOnline = (c: Conn) => {
    const id = c.profile!.id;
    const set = online.get(id) ?? new Set<Conn>();
    set.add(c);
    online.set(id, set);
  };
  const goOffline = (c: Conn) => {
    if (!c.profile) return;
    const set = online.get(c.profile.id);
    set?.delete(c);
    if (set && !set.size) online.delete(c.profile.id);
  };
  const isBusy = (id: string) =>
    [...(online.get(id) ?? [])].some((x) => {
      const r = x.roomCode ? rooms.get(x.roomCode) : null;
      return !!r && r.phase !== 'lobby';
    });

  const send = (c: Conn | null, msg: ServerMsg) => {
    if (c && c.ws.readyState === c.ws.OPEN) c.ws.send(JSON.stringify(msg));
  };

  const info = (r: Room): RoomInfo => ({
    code: r.code,
    phase: r.phase,
    fillBots: r.fillBots,
    map: r.map,
    mode: r.mode,
    round: r.round,
    players: [...r.members.values()]
      .sort((a, b) => a.joinedAt - b.joinedAt)
      .map((m) => ({
        id: m.profile.id,
        name: m.profile.name,
        kacakChar: m.profile.kacakChar,
        golgeChar: m.profile.golgeChar,
        host: m.profile.id === r.hostId,
        connected: !!m.conn,
        ...(m.again ? { again: true } : null),
      })),
  });

  const broadcastRoom = (r: Room) => {
    const msg: ServerMsg = { t: 'room', room: info(r) };
    for (const m of r.members.values()) send(m.conn, msg);
  };

  /**
   * Team radio rule: in the lobby everyone talks; once roles are drawn only runners who are
   * still free may talk and listen. The shadow and caught runners are silent and deaf.
   */
  const radioAllowed = (r: Room, id: string) => {
    if (r.phase === 'lobby' || !r.game) return true;
    return r.game.actors.find((a) => a.id === id)?.role === 'kacak';
  };

  const applyRadio = (r: Room, force = false) => {
    if (!voice) return;
    for (const m of r.members.values()) {
      const allowed = radioAllowed(r, m.profile.id);
      if (!force && m.radio === allowed) continue;
      m.radio = allowed;
      void voice.setAllowed(r.code, m.profile.id, allowed);
    }
  };

  const stopLoop = (r: Room) => {
    if (r.timer) clearInterval(r.timer);
    r.timer = null;
  };

  const endRound = (r: Room) => {
    const s = r.game!;
    stopLoop(r);
    const rows = results(s);
    for (const row of rows) {
      if (!r.members.has(row.id)) continue;
      const a = s.actors.find((x) => x.id === row.id)!;
      const won = (s.winner === 'golge') === (a.role === 'golge');
      db.addResult(row.id, row.points, won);
    }
    const msg: ServerMsg = {
      t: 'end',
      winner: s.winner ?? 'golge',
      rows,
      collected: s.collected,
      goal: s.goal,
      seconds: Math.round(s.t),
    };
    for (const m of r.members.values()) send(m.conn, msg);
    r.game = null;
    r.phase = 'lobby';
    applyRadio(r);
    broadcastRoom(r);
  };

  const tickRoom = (r: Room, tick: number) => {
    const s = r.game;
    if (!s) return;
    step(s, r.inputs, 1 / TICK_HZ);
    // one-shot buttons fire once
    for (const id of Object.keys(r.inputs)) {
      const i = r.inputs[id];
      r.inputs[id] = { ...i, toggleLantern: false, dash: false, blackout: false };
    }
    r.pending.push(...s.events);
    if (s.events.some((e) => e.type === 'caught' || e.type === 'freed') || tick % RADIO_REFRESH_TICKS === 0) applyRadio(r, tick % RADIO_REFRESH_TICKS === 0);
    if (tick % SNAP_EVERY === 0 || s.phase === 'end') {
      for (const m of r.members.values()) {
        if (!m.conn) continue;
        send(m.conn, { t: 's', ...snapshotFor(s, m.profile.id, r.pending, TUNING.nearSense) });
      }
      r.pending = [];
    }
    if (s.phase === 'end') endRound(r);
  };

  const startRound = (r: Room) => {
    const humans = [...r.members.values()].filter((m) => m.conn).sort((a, b) => a.joinedAt - b.joinedAt);
    if (humans.length < 1) return;
    const golge = pick(humans);
    const seats: Seat[] = humans.map((m) => {
      const side = m === golge ? 'golge' : 'kacak';
      return {
        id: m.profile.id,
        name: m.profile.name,
        side,
        charId: side === 'golge' ? m.profile.golgeChar : m.profile.kacakChar,
        isPlayer: false,
        human: true,
        ...(m.conn?.glow ? { glow: m.conn.glow } : null),
      };
    });
    if (r.fillBots) {
      const used = new Set(seats.map((x) => x.name));
      const names = BOT_NAMES.filter((n) => !used.has(n));
      for (let i = 0; seats.length < MIN_SEATS; i++) {
        seats.push({
          id: `bot${i}`,
          name: names[i] ?? `Bot ${i + 1}`,
          side: 'kacak',
          charId: pick(KACAK_IDS),
          isPlayer: false,
          human: false,
        });
      }
    }
    r.round += 1;
    r.phase = 'draw';
    for (const m of r.members.values()) m.again = false;
    r.inputs = Object.fromEntries(humans.map((m) => [m.profile.id, { ...EMPTY_INPUT }]));
    r.pending = [];
    r.game = createGame(seats, { rand, duration: ROUND_SECONDS, map: mapById(r.map), mode: r.mode });
    applyRadio(r);
    const draw: ServerMsg = { t: 'draw', seats, golgeId: golge.profile.id, startsIn: DRAW_SECONDS, map: r.map, mode: r.mode };
    for (const m of r.members.values()) send(m.conn, draw);
    broadcastRoom(r);
    setTimeout(() => {
      if (closed || r.phase !== 'draw' || !r.game) return;
      r.phase = 'play';
      broadcastRoom(r);
      let tick = 0;
      r.timer = setInterval(() => tickRoom(r, ++tick), 1000 / TICK_HZ);
    }, DRAW_SECONDS * 1000);
  };

  /** A person who drops out mid-round is played by a bot until they come back. */
  const setControl = (r: Room, id: string, human: boolean) => {
    const a = r.game?.actors.find((x) => x.id === id);
    if (a) a.controlled = human;
  };

  const leave = (c: Conn, keepSeat: boolean) => {
    const r = c.roomCode ? rooms.get(c.roomCode) : null;
    c.roomCode = null;
    if (!r || !c.profile) return;
    const m = r.members.get(c.profile.id);
    if (!m || m.conn !== c) return;
    if (keepSeat && r.phase !== 'lobby') {
      m.conn = null;
      setControl(r, c.profile.id, false);
    } else {
      r.members.delete(c.profile.id);
      setControl(r, c.profile.id, false);
      void voice?.remove(r.code, c.profile.id);
    }
    if (r.hostId === c.profile.id) {
      const next = [...r.members.values()].filter((x) => x.conn).sort((a, b) => a.joinedAt - b.joinedAt)[0];
      if (next) r.hostId = next.profile.id;
    }
    const anyone = [...r.members.values()].some((x) => x.conn);
    if (!anyone) r.emptySince = Date.now();
    broadcastRoom(r);
  };

  const attach = (c: Conn, r: Room) => {
    const p = c.profile!;
    const existing = r.members.get(p.id);
    if (existing?.conn && existing.conn !== c) {
      send(existing.conn, { t: 'left' });
      existing.conn.roomCode = null;
    }
    if (existing) {
      existing.conn = c;
      existing.profile = p;
    } else {
      r.members.set(p.id, { profile: p, conn: c, joinedAt: Date.now() });
    }
    c.roomCode = r.code;
    r.emptySince = null;
    setControl(r, p.id, true);
    if (r.phase !== 'lobby' && r.game && !r.inputs[p.id]) r.inputs[p.id] = { ...EMPTY_INPUT };
    broadcastRoom(r);
  };

  const handle = (c: Conn, raw: string) => {
    const now = Date.now();
    if (now - c.windowStart > 1000) {
      c.windowStart = now;
      c.msgCount = 0;
    }
    if (++c.msgCount > 90) return; // a client flooding the server is ignored, not answered
    if (raw.length > 2048) return;
    let msg: ClientMsg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;

    if (msg.t === 'hello') {
      if (msg.v !== PROTOCOL_VERSION) {
        send(c, { t: 'err', code: 'version', msg: 'Uygulamayı güncellemen gerekiyor.' });
        return;
      }
      const p = db.byToken(msg.token);
      if (!p) {
        send(c, { t: 'err', code: 'auth', msg: 'Hesap bulunamadı.' });
        return;
      }
      goOffline(c);
      c.profile = p;
      goOnline(c);
      send(c, { t: 'hi', profile: p });
      return;
    }
    if (msg.t === 'ping') {
      send(c, { t: 'pong', n: Number(msg.n) || 0 });
      return;
    }
    if (!c.profile) {
      send(c, { t: 'err', code: 'auth', msg: 'Önce giriş yapılmalı.' });
      return;
    }
    // profile edits made over HTTP show up in the next room
    c.profile = db.byId(c.profile.id) ?? c.profile;

    switch (msg.t) {
      case 'create': {
        if (c.roomCode) leave(c, false);
        let code = makeRoomCode(rand);
        while (rooms.has(code)) code = makeRoomCode(rand);
        const r: Room = {
          code,
          hostId: c.profile.id,
          members: new Map(),
          phase: 'lobby',
          fillBots: true,
          map: 'kosk',
          mode: 'klasik',
          round: 0,
          game: null,
          inputs: {},
          pending: [],
          timer: null,
          emptySince: null,
        };
        rooms.set(code, r);
        attach(c, r);
        return;
      }
      case 'join': {
        const code = String(msg.code ?? '').toUpperCase().trim();
        const r = isRoomCode(code) ? rooms.get(code) : undefined;
        if (!r) {
          send(c, { t: 'err', code: 'no-room', msg: 'Bu kodla bir oda yok.' });
          return;
        }
        const returning = r.members.has(c.profile.id);
        if (!returning && r.phase !== 'lobby') {
          send(c, { t: 'err', code: 'started', msg: 'Bu odada tur başladı. Bitince tekrar dene.' });
          return;
        }
        if (!returning && r.members.size >= MAX_PLAYERS) {
          send(c, { t: 'err', code: 'full', msg: 'Oda dolu.' });
          return;
        }
        // a host who blocked this player (or was blocked by them) keeps them out
        if (!returning && (db.isBlocked(r.hostId, c.profile.id) || db.isBlocked(c.profile.id, r.hostId))) {
          send(c, { t: 'err', code: 'blocked', msg: 'Bu odaya giremezsin.' });
          return;
        }
        if (c.roomCode && c.roomCode !== code) leave(c, false);
        attach(c, r);
        return;
      }
      case 'leave':
        leave(c, false);
        send(c, { t: 'left' });
        return;
      case 'look':
        c.glow = isGlowId(msg.glow) ? msg.glow : undefined;
        return;
      case 'friends':
        sendFriends(c);
        return;
      case 'friend': {
        const id = typeof msg.id === 'string' ? msg.id.slice(0, 64) : '';
        if (msg.on) {
          const blocked = db.isBlocked(c.profile.id, id) || db.isBlocked(id, c.profile.id);
          if (blocked || !db.addFriend(c.profile.id, id, MAX_FRIENDS)) {
            send(c, { t: 'err', code: 'friend', msg: 'Arkadaş eklenemedi.' });
            return;
          }
        } else db.removeFriend(c.profile.id, id);
        sendFriends(c);
        return;
      }
      case 'block': {
        const id = typeof msg.id === 'string' ? msg.id.slice(0, 64) : '';
        if (msg.on) {
          if (!db.block(c.profile.id, id)) return;
          // a host who blocks someone in the lobby sends them out of the room
          const r = c.roomCode ? rooms.get(c.roomCode) : undefined;
          const m = r?.members.get(id);
          if (r && m && r.hostId === c.profile.id && r.phase === 'lobby') {
            if (m.conn) {
              leave(m.conn, false);
              send(m.conn, { t: 'err', code: 'removed', msg: 'Oda sahibi seni odadan çıkardı.' });
              send(m.conn, { t: 'left' });
            } else {
              r.members.delete(id);
              broadcastRoom(r);
            }
          }
        } else db.unblock(c.profile.id, id);
        sendFriends(c);
        return;
      }
      case 'report': {
        const id = typeof msg.id === 'string' ? msg.id.slice(0, 64) : '';
        if (!isReportReason(msg.reason)) return;
        if (db.report(c.profile.id, id, msg.reason, c.roomCode, REPORTS_PER_DAY)) {
          console.log(`[report] ${c.profile.id} reported ${id} for ${msg.reason} in ${c.roomCode ?? '-'}`);
        }
        // the reporter hears back either way, so a daily limit can't be probed
        send(c, { t: 'reported', id });
        return;
      }
      case 'invite': {
        const to = typeof msg.to === 'string' ? msg.to : '';
        const r = c.roomCode ? rooms.get(c.roomCode) : undefined;
        // only from a room's lobby, and only to someone on your own friends list
        if (!r || r.phase !== 'lobby' || !db.isFriend(c.profile.id, to) || r.members.has(to)) return;
        if (db.isBlocked(to, c.profile.id)) return;
        c.invites ??= new Map();
        if (now - (c.invites.get(to) ?? 0) < INVITE_GAP) return;
        c.invites.set(to, now);
        const from = { id: c.profile.id, name: c.profile.name, kacakChar: c.profile.kacakChar };
        for (const x of online.get(to) ?? []) send(x, { t: 'invited', from, code: r.code });
        return;
      }
    }

    const r = c.roomCode ? rooms.get(c.roomCode) : undefined;
    if (!r) return;
    switch (msg.t) {
      case 'bots':
        if (r.hostId === c.profile.id && r.phase === 'lobby') {
          r.fillBots = !!msg.on;
          broadcastRoom(r);
        }
        return;
      case 'voice':
        if (!voice) {
          send(c, { t: 'err', code: 'no-voice', msg: 'Telsiz şu an kullanılamıyor.' });
          return;
        }
        send(c, {
          t: 'voice',
          url: voice.url,
          token: voice.token(r.code, c.profile.id, c.profile.name, radioAllowed(r, c.profile.id)),
        });
        return;
      case 'map':
        if (r.hostId === c.profile.id && r.phase === 'lobby' && isMapId(msg.id)) {
          r.map = msg.id;
          broadcastRoom(r);
        }
        return;
      case 'mode':
        if (r.hostId === c.profile.id && r.phase === 'lobby' && isGameMode(msg.id)) {
          r.mode = msg.id;
          broadcastRoom(r);
        }
        return;
      case 'again': {
        // rematch: the round starts as soon as everyone still connected has asked for it
        if (r.phase !== 'lobby' || r.round === 0) return;
        const me = r.members.get(c.profile.id);
        if (!me) return;
        me.again = true;
        const humans = [...r.members.values()].filter((m) => m.conn);
        if (humans.every((m) => m.again) && (humans.length >= 2 || r.fillBots)) startRound(r);
        else broadcastRoom(r);
        return;
      }
      case 'say': {
        if (r.phase !== 'play' || !r.game || !isSayId(msg.id)) return;
        if (now - (c.lastSay ?? 0) < SAY_GAP) return;
        c.lastSay = now;
        const a = r.game.actors.find((x) => x.id === c.profile!.id);
        if (!a) return;
        const team = (x: { role: string }) => (x.role === 'golge' ? 'golge' : 'kacak');
        const said: ServerMsg = { t: 'said', from: a.id, id: msg.id, x: Math.round(a.x), y: Math.round(a.y) };
        for (const m of r.members.values()) {
          const b = r.game.actors.find((x) => x.id === m.profile.id);
          if (b && team(b) === team(a) && !db.isBlocked(m.profile.id, a.id)) send(m.conn, said);
        }
        return;
      }
      case 'start': {
        if (r.hostId !== c.profile.id || r.phase !== 'lobby') return;
        const humans = [...r.members.values()].filter((m) => m.conn).length;
        if (humans < 2 && !r.fillBots) {
          send(c, { t: 'err', code: 'few', msg: 'Başlamak için en az 2 oyuncu ya da botlar gerekiyor.' });
          return;
        }
        startRound(r);
        return;
      }
      case 'in': {
        if (r.phase !== 'play' || !r.game) return;
        const prev = r.inputs[c.profile.id] ?? { ...EMPTY_INPUT };
        const mx = Number(msg.mx);
        const my = Number(msg.my);
        const len = Math.hypot(mx, my);
        const k = Number.isFinite(len) && len > 1 ? 1 / len : 1;
        r.inputs[c.profile.id] = {
          mx: Number.isFinite(mx) ? mx * k : 0,
          my: Number.isFinite(my) ? my * k : 0,
          toggleLantern: prev.toggleLantern || msg.l === 1,
          dash: prev.dash || msg.d === 1,
          blackout: prev.blackout || msg.b === 1,
          ...(Number.isFinite(msg.a) && Math.abs(Number(msg.a)) <= 7 ? { aim: Number(msg.a) } : null),
        };
        return;
      }
    }
  };

  // forget rooms nobody has been in for a while
  const sweeper = setInterval(() => {
    const now = Date.now();
    for (const [code, r] of rooms) {
      if (r.emptySince && now - r.emptySince > EMPTY_ROOM_TTL) {
        stopLoop(r);
        rooms.delete(code);
      }
    }
  }, 10_000);

  const sendFriends = (c: Conn) => {
    const list = db.friendsOf(c.profile!.id).map((f) => ({ ...f, online: online.has(f.id), busy: isBusy(f.id) }));
    send(c, { t: 'friends', list });
    send(c, { t: 'blocks', list: db.blocksOf(c.profile!.id) });
  };

  return {
    handle,
    leave,
    /** The connection closed: drop it from the online list too. */
    drop(c: Conn) {
      goOffline(c);
      leave(c, true);
    },
    roomCount: () => rooms.size,
    /** Removes a deleted account from any room it is in. */
    kick(playerId: string) {
      for (const r of rooms.values()) {
        const m = r.members.get(playerId);
        if (m?.conn) {
          send(m.conn, { t: 'left' });
          leave(m.conn, false);
        } else if (m) {
          r.members.delete(playerId);
          void voice?.remove(r.code, playerId);
          broadcastRoom(r);
        }
      }
    },
    close() {
      closed = true;
      clearInterval(sweeper);
      for (const r of rooms.values()) stopLoop(r);
    },
  };
};

export { GOLGE_IDS, KACAK_IDS };
