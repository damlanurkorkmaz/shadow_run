import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { mapById } from '../../src/game/map';
import { PROTOCOL_VERSION, type ServerMsg } from '../../src/net/protocol';

process.env.SHADOWRUN_NO_AUTOSTART = '1';
process.env.ROUND_SECONDS = '3';
process.env.DRAW_SECONDS = '0.3';

const PORT = 25670 + Math.floor(Math.random() * 1000);
const base = `http://127.0.0.1:${PORT}`;
let app: { close: () => Promise<void> };

before(async () => {
  const { startServer } = await import('../src/main');
  app = startServer(PORT, join(mkdtempSync(join(tmpdir(), 'sr-')), 'test.db'));
});
after(async () => app.close());

const api = async (method: string, path: string, body?: unknown, token?: string) => {
  const res = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: (await res.json()) as any };
};

/** A tiny test client that records every message it gets. */
const client = (token: string) =>
  new Promise<{ ws: WebSocket; got: ServerMsg[]; next: (t: ServerMsg['t'], ms?: number) => Promise<any> }>((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${PORT}/v1/ws`);
    const got: ServerMsg[] = [];
    const waiters: { t: string; res: (m: any) => void }[] = [];
    ws.on('message', (d) => {
      const m = JSON.parse(d.toString()) as ServerMsg;
      got.push(m);
      for (const w of [...waiters]) if (w.t === m.t) {
        waiters.splice(waiters.indexOf(w), 1);
        w.res(m);
      }
    });
    const next = (t: ServerMsg['t'], ms = 5000) =>
      new Promise<any>((res, rej) => {
        const timer = setTimeout(() => rej(new Error(`'${t}' gelmedi`)), ms);
        waiters.push({ t, res: (m) => { clearTimeout(timer); res(m); } });
      });
    ws.on('open', async () => {
      const hi = next('hi');
      ws.send(JSON.stringify({ t: 'hello', token, v: PROTOCOL_VERSION }));
      await hi;
      resolve({ ws, got, next });
    });
  });

test('accounts: create, read, rename, reject bad names, delete', async () => {
  const bad = await api('POST', '/v1/hesap', { name: 'x' });
  assert.equal(bad.status, 400);
  const made = await api('POST', '/v1/hesap', { name: 'Damla', kacakChar: 'bocu' });
  assert.equal(made.status, 201);
  const { token } = made.body;
  const me = await api('GET', '/v1/ben', undefined, token);
  assert.equal(me.body.profile.name, 'Damla');
  assert.equal(me.body.profile.kacakChar, 'bocu');
  const renamed = await api('PATCH', '/v1/ben', { name: 'Damla K', golgeChar: 'dolap', kacakChar: 'yok-boyle' }, token);
  assert.equal(renamed.body.profile.name, 'Damla K');
  assert.equal(renamed.body.profile.golgeChar, 'dolap');
  assert.equal(renamed.body.profile.kacakChar, 'bocu');
  assert.equal((await api('DELETE', '/v1/ben', undefined, token)).status, 200);
  assert.equal((await api('GET', '/v1/ben', undefined, token)).status, 401);
});

test('two friends play a full online round with bots and their stats are saved', async () => {
  const a = (await api('POST', '/v1/hesap', { name: 'Ayşe' })).body;
  const b = (await api('POST', '/v1/hesap', { name: 'Burak' })).body;
  const ca = await client(a.token);
  const cb = await client(b.token);

  const roomA = ca.next('room');
  ca.ws.send(JSON.stringify({ t: 'create' }));
  const { room } = await roomA;
  assert.equal(room.players.length, 1);
  assert.ok(room.players[0].host);

  const both = ca.next('room');
  cb.ws.send(JSON.stringify({ t: 'join', code: room.code }));
  assert.equal((await both).room.players.length, 2);

  // only the host can start
  cb.ws.send(JSON.stringify({ t: 'start' }));
  const drawA = ca.next('draw');
  ca.ws.send(JSON.stringify({ t: 'start' }));
  const draw = await drawA;
  assert.equal(draw.seats.length, 4, 'botlar 4 kişiye tamamlamalı');
  assert.ok([a.profile.id, b.profile.id].includes(draw.golgeId), 'Gölge insanlardan biri olmalı');

  const snap = await cb.next('s', 4000);
  assert.equal(snap.a.length, 4);
  const bIsKacak = draw.golgeId !== b.profile.id;
  if (bIsKacak) {
    const g = snap.a.find((x: any) => x.r === 'golge');
    assert.equal(g.h, 1, 'kaçak, ışıksız Gölge’nin yerini görmemeli');
  }

  // move B for a moment and check that the server moved it
  const me0 = snap.a.find((x: any) => x.id === b.profile.id);
  for (let i = 0; i < 10; i++) {
    cb.ws.send(JSON.stringify({ t: 'in', mx: 1, my: 0 }));
    await new Promise((r) => setTimeout(r, 50));
  }
  const later = cb.got.filter((m) => m.t === 's').at(-1) as any;
  const me1 = later.a.find((x: any) => x.id === b.profile.id);
  assert.ok(me1.x > me0.x + 15 || me1.r === 'kucuk', `B hareket etmeli (${me0.x} → ${me1.x})`);

  const end = await ca.next('end', 8000);
  assert.ok(['kacak', 'golge'].includes(end.winner));
  await new Promise((r) => setTimeout(r, 100));
  const room2 = ca.got.filter((m) => m.t === 'room').at(-1) as any;
  assert.equal(room2.room.phase, 'lobby', 'tur bitince oda lobiye dönmeli');

  const after = (await api('GET', '/v1/ben', undefined, a.token)).body.profile;
  assert.equal(after.rounds, 1);
  ca.ws.close();
  cb.ws.close();
});

test('joining a missing room and old app versions get clear errors', async () => {
  const c = (await api('POST', '/v1/hesap', { name: 'Can' })).body;
  const cc = await client(c.token);
  const err = cc.next('err');
  cc.ws.send(JSON.stringify({ t: 'join', code: 'ZZZZ' }));
  assert.equal((await err).code, 'no-room');
  cc.ws.close();

  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/v1/ws`);
  const msg = await new Promise<any>((res) => {
    ws.on('open', () => ws.send(JSON.stringify({ t: 'hello', token: c.token, v: 999 })));
    ws.on('message', (d) => res(JSON.parse(d.toString())));
  });
  assert.equal(msg.code, 'version');
  ws.close();
});

test('privacy page is served', async () => {
  const res = await fetch(`${base}/gizlilik`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Hesabımı sil/);
});

test('invite page links into the app', async () => {
  const res = await fetch(`${base}/oda/ab2c`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /shadowrun:\/\/oda\/AB2C/);
});

test('the app-side view follows server snapshots and predicts its own player', async () => {
  const { NetGame } = await import('../../src/net/netGame');
  const p = (await api('POST', '/v1/hesap', { name: 'Ece' })).body;
  const c = await client(p.token);
  const roomMsg = c.next('room');
  c.ws.send(JSON.stringify({ t: 'create' }));
  await roomMsg;
  const drawMsg = c.next('draw');
  c.ws.send(JSON.stringify({ t: 'start' }));
  const draw = await drawMsg;
  const net = new NetGame(draw.seats, p.profile.id, mapById(draw.map));
  let t0 = 0;
  const first = await c.next('s', 4000);
  net.apply(first, (t0 = performance.now()));
  const startX = net.me.x;
  // move right locally for half a second while feeding real snapshots
  const input = { mx: 1, my: 0, toggleLantern: false, dash: false, blackout: false };
  for (let i = 0; i < 30; i++) {
    c.ws.send(JSON.stringify({ t: 'in', mx: 1, my: 0 }));
    await new Promise((r) => setTimeout(r, 16));
    const snaps = c.got.filter((m) => m.t === 's');
    net.apply(snaps.at(-1) as any, performance.now());
    net.frame(performance.now(), input, 1 / 60);
  }
  assert.ok(net.me.x > startX + 20, `yerel oyuncu hemen hareket etmeli (${startX} → ${net.me.x})`);
  assert.ok(performance.now() - t0 > 0);
  assert.ok(net.state.orbs.length > 0, 'ışıklar sunucudan gelmeli');
  c.ws.close();
});

test('the host picks the map; others and bad ids cannot change it; the round uses it', async () => {
  const { NetGame } = await import('../../src/net/netGame');
  const a = (await api('POST', '/v1/hesap', { name: 'Harita' })).body;
  const b = (await api('POST', '/v1/hesap', { name: 'Misafir' })).body;
  const ca = await client(a.token);
  const cb = await client(b.token);
  const made = ca.next('room');
  ca.ws.send(JSON.stringify({ t: 'create' }));
  const { room } = await made;
  assert.equal(room.map, 'kosk', 'oda eski köşkle başlamalı');
  const joined = ca.next('room');
  cb.ws.send(JSON.stringify({ t: 'join', code: room.code }));
  await joined;

  // a guest and a prototype key are both ignored
  cb.ws.send(JSON.stringify({ t: 'map', id: 'sera' }));
  ca.ws.send(JSON.stringify({ t: 'map', id: '__proto__' }));
  await new Promise((r) => setTimeout(r, 150));
  const still = ca.got.filter((m) => m.t === 'room').at(-1) as any;
  assert.equal(still.room.map, 'kosk');

  const changed = cb.next('room');
  ca.ws.send(JSON.stringify({ t: 'map', id: 'sera' }));
  assert.equal((await changed).room.map, 'sera', 'misafir de yeni haritayı görmeli');

  const drawB = cb.next('draw');
  ca.ws.send(JSON.stringify({ t: 'start' }));
  const draw = await drawB;
  assert.equal(draw.map, 'sera');
  const net = new NetGame(draw.seats, b.profile.id, mapById(draw.map));
  assert.equal(net.state.map.id, 'sera');
  await ca.next('end', 8000);
  ca.ws.close();
  cb.ws.close();
});
