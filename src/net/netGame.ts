import { createGame, cure, infect, type Seat, speedOf } from '../game/engine';
import { collide } from '../game/geom';
import type { GameMap } from '../game/map';
import type { GameEvent, GameState, Input } from '../game/types';
import type { Snapshot } from './protocol';

/** Other players are drawn this far in the past, between two snapshots, so they move smoothly. */
const INTERP_DELAY = 110;
/** Beyond this the local guess is thrown away and the server position is taken as is. */
const SNAP_DISTANCE = 90;

type Timed = { snap: Snapshot; at: number };

/**
 * The online round as this phone shows it. The server decides everything; this only
 * smooths what arrives and moves the local player straight away so the stick feels instant.
 */
export class NetGame {
  readonly state: GameState;
  readonly meId: string;
  private prev: Timed | null = null;
  private next: Timed | null = null;
  private server = { x: 0, y: 0, ok: false };
  private events: GameEvent[] = [];
  private ended = false;

  constructor(seats: Seat[], meId: string, map: GameMap) {
    this.meId = meId;
    this.state = createGame(
      seats.map((s) => ({ ...s, isPlayer: s.id === meId, human: false })),
      { activeOrbs: 0, noCatch: true, map },
    );
  }

  get me() {
    return this.state.actors.find((a) => a.id === this.meId)!;
  }

  apply(snap: Snapshot, now: number) {
    this.prev = this.next ?? { snap, at: now };
    this.next = { snap, at: now };
    const s = this.state;
    s.duration = snap.du;
    s.collected = snap.c;
    s.goal = snap.g;
    s.blackoutUntil = snap.bo;
    s.blackoutUsed = snap.bu === 1;
    s.orbs = snap.o.map(([id, x, y]) => ({ id, x, y, born: 0 }));
    s.footprints = snap.f.map(([x, y, angle, born]) => ({ x, y, angle, born }));
    this.events.push(...snap.e);
    for (const as of snap.a) {
      const a = s.actors.find((x) => x.id === as.id);
      if (!a) continue;
      // infection mode: a runner the server turned into a Shadow takes on its look here too
      if (as.r === 'golge' && a.role === 'kacak') infect(s, a);
      else if (as.r === 'kacak' && a.infected) cure(s, a);
      a.role = as.r;
      a.lanternOn = as.l === 1;
      a.revealed = as.rv === 1;
      a.stillTime = as.st;
      a.dashUntil = as.du;
      a.dashReadyAt = as.dr;
      a.battery = as.b;
      a.orbs = as.o;
      a.caught = as.c;
      if (a.id === this.meId) this.server = { x: as.x, y: as.y, ok: true };
    }
  }

  /** Marks the round as over so the shared game view runs its end-of-round handling. */
  finish(winner: GameState['winner']) {
    this.ended = true;
    this.state.winner = winner;
  }

  frame(now: number, input: Input, dt: number) {
    const s = this.state;
    const a0 = this.prev;
    const a1 = this.next;
    if (a0 && a1) {
      const span = Math.max(1, a1.at - a0.at);
      const k = Math.max(0, Math.min(1, (now - INTERP_DELAY - a0.at) / span));
      s.t = a0.snap.tm + (a1.snap.tm - a0.snap.tm) * k;
      for (const a of s.actors) {
        if (a.id === this.meId) continue;
        const p = a0.snap.a.find((x) => x.id === a.id);
        const q = a1.snap.a.find((x) => x.id === a.id);
        if (!p || !q) continue;
        // a shadow appearing from far away jumps in rather than sliding across the map
        const jump = Math.abs(p.x - q.x) > 300 || Math.abs(p.y - q.y) > 300;
        a.x = jump ? q.x : p.x + (q.x - p.x) * k;
        a.y = jump ? q.y : p.y + (q.y - p.y) * k;
        a.vx = q.vx;
        a.vy = q.vy;
        a.dir = q.d;
      }
    }

    // local player: move now, then lean towards where the server says we are
    const me = this.me;
    const len = Math.hypot(input.mx, input.my);
    const sp = speedOf(s, me);
    const dashing = me.role === 'golge' && s.t < me.dashUntil;
    const tx = dashing ? Math.cos(me.dir) * sp : input.mx * sp;
    const ty = dashing ? Math.sin(me.dir) * sp : input.my * sp;
    const k = Math.min(1, dt * 12);
    me.vx += (tx - me.vx) * k;
    me.vy += (ty - me.vy) * k;
    me.x += me.vx * dt;
    me.y += me.vy * dt;
    collide(me, s.map.colliders);
    if (len > 0.15) me.dir = Math.atan2(input.my, input.mx);
    if (this.server.ok) {
      const ex = this.server.x - me.x;
      const ey = this.server.y - me.y;
      if (Math.hypot(ex, ey) > SNAP_DISTANCE) {
        me.x = this.server.x;
        me.y = this.server.y;
      } else {
        const c = Math.min(1, dt * 4);
        me.x += ex * c;
        me.y += ey * c;
      }
    }

    s.events = this.events;
    this.events = [];
    if (this.ended) s.phase = 'end';
  }
}
