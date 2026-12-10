import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHmac } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import WebSocket, { WebSocketServer } from 'ws';
import { mapById } from '../../src/game/map';
import { PROTOCOL_VERSION, type ServerMsg } from '../../src/net/protocol';

process.env.SHADOWRUN_NO_AUTOSTART = '1';
process.env.ROUND_SECONDS = '3';
process.env.DRAW_SECONDS = '0.3';
process.env.ADMIN_TOKEN = 'test-admin-token-0123456789abcdef';

// a stand-in LiveKit API that records what the game server asks of it
const FAKE_LK_PORT = 26700 + Math.floor(Math.random() * 1000);
const lkCalls: { method: string; auth: string; body: any }[] = [];
const fakeLk = createHttpServer((req, res) => {
  let data = '';
  req.on('data', (c) => (data += c));
  req.on('end', () => {
    lkCalls.push({ method: String(req.url).split('/').pop()!, auth: String(req.headers.authorization), body: JSON.parse(data || '{}') });
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{}');
  });
});
// the fake LiveKit also answers signalling: an echo WebSocket on /rtc
const fakeLkWs = new WebSocketServer({ noServer: true });
fakeLk.on('upgrade', (req, socket, head) => {
  fakeLkWs.handleUpgrade(req, socket, head, (ws) => {
    ws.send(`hello ${new URL(req.url!, 'http://x').searchParams.get('access_token')}`);
    ws.on('message', (m) => ws.send(`echo ${m}`));
  });
});
process.env.LIVEKIT_API_KEY = 'testkey';
process.env.LIVEKIT_API_SECRET = 'testsecret-0123456789';
process.env.LIVEKIT_PUBLIC_URL = 'wss://ses.example';
process.env.LIVEKIT_API_URL = `http://127.0.0.1:${FAKE_LK_PORT}`;

const PORT = 25670 + Math.floor(Math.random() * 1000);
const base = `http://127.0.0.1:${PORT}`;
let app: { close: () => Promise<void> };

before(async () => {
  await new Promise<void>((r) => fakeLk.listen(FAKE_LK_PORT, '127.0.0.1', () => r()));
  const { startServer } = await import('../src/main');
  app = startServer(PORT, join(mkdtempSync(join(tmpdir(), 'sr-')), 'test.db'));
});
after(async () => {
  await app.close();
  fakeLk.close();
});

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

test('support pages show the contact email in both languages', async () => {
  for (const path of ['/destek', '/support']) {
    const res = await fetch(`${base}${path}`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /mailto:damlanrkorkmaz@gmail\.com/);
  }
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

  // only the host picks the mode, and only a known one
  cb.ws.send(JSON.stringify({ t: 'mode', id: 'bulasma' }));
  ca.ws.send(JSON.stringify({ t: 'mode', id: 'nope' }));
  await new Promise((r) => setTimeout(r, 150));
  assert.equal((ca.got.filter((m) => m.t === 'room').at(-1) as any).room.mode, 'klasik');
  const moded = cb.next('room');
  ca.ws.send(JSON.stringify({ t: 'mode', id: 'bulasma' }));
  assert.equal((await moded).room.mode, 'bulasma');

  const drawB = cb.next('draw');
  ca.ws.send(JSON.stringify({ t: 'start' }));
  const draw = await drawB;
  assert.equal(draw.map, 'sera');
  assert.equal(draw.mode, 'bulasma');
  const net = new NetGame(draw.seats, b.profile.id, mapById(draw.map));
  assert.equal(net.state.map.id, 'sera');
  await ca.next('end', 8000);
  ca.ws.close();
  cb.ws.close();
});

const decodeJwt = (token: string) => {
  const [h, b, sig] = token.split('.');
  const good = createHmac('sha256', process.env.LIVEKIT_API_SECRET!).update(`${h}.${b}`).digest('base64url');
  assert.equal(sig, good, 'jeton imzası doğru olmalı');
  return JSON.parse(Buffer.from(b, 'base64url').toString());
};

test('team radio: lobby open, shadow silenced and deafened in the round, restored after, removed on leave', async () => {
  const a = (await api('POST', '/v1/hesap', { name: 'Telsiz A' })).body;
  const b = (await api('POST', '/v1/hesap', { name: 'Telsiz B' })).body;
  const ca = await client(a.token);
  const cb = await client(b.token);
  const made = ca.next('room');
  ca.ws.send(JSON.stringify({ t: 'create' }));
  const { room } = await made;
  const joined = ca.next('room');
  cb.ws.send(JSON.stringify({ t: 'join', code: room.code }));
  await joined;

  // in the lobby everyone may talk and listen
  const v = cb.next('voice');
  cb.ws.send(JSON.stringify({ t: 'voice' }));
  const voice = await v;
  assert.equal(voice.url, 'wss://ses.example');
  const claims = decodeJwt(voice.token);
  assert.equal(claims.iss, 'testkey');
  assert.equal(claims.sub, b.profile.id);
  assert.equal(claims.video.room, `sr-${room.code}`);
  assert.equal(claims.video.canPublish, true);
  assert.equal(claims.video.canSubscribe, true);
  assert.deepEqual(claims.video.canPublishSources, ['microphone']);
  assert.ok(claims.exp - claims.nbf <= 200, 'katılım jetonu kısa ömürlü olmalı');

  lkCalls.length = 0;
  const drawn = ca.next('draw');
  ca.ws.send(JSON.stringify({ t: 'start' }));
  const draw = await drawn;
  await new Promise((r) => setTimeout(r, 100));
  const golgeId = draw.golgeId;
  const runnerId = golgeId === a.profile.id ? b.profile.id : a.profile.id;
  const byId = (id: string) => lkCalls.filter((x) => x.method === 'UpdateParticipant' && x.body.identity === id).at(-1);
  assert.equal(byId(golgeId)?.body.permission.canSubscribe, false, 'Gölge turda duymamalı');
  assert.equal(byId(golgeId)?.body.permission.canPublish, false, 'Gölge turda konuşmamalı');
  assert.equal(byId(runnerId)?.body.permission.canPublish, true, 'kaçak konuşabilmeli');
  const admin = decodeJwt(byId(golgeId)!.auth.replace('Bearer ', ''));
  assert.equal(admin.video.roomAdmin, true);
  assert.equal(admin.video.room, `sr-${room.code}`);

  // a token asked for during the round already carries the ban
  const golgeConn = golgeId === a.profile.id ? ca : cb;
  const gv = golgeConn.next('voice');
  golgeConn.ws.send(JSON.stringify({ t: 'voice' }));
  const gclaims = decodeJwt((await gv).token);
  assert.equal(gclaims.video.canSubscribe, false);
  assert.equal(gclaims.video.canPublish, false);

  await ca.next('end', 8000);
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(byId(golgeId)?.body.permission.canSubscribe, true, 'tur bitince Gölge yeniden duymalı');

  lkCalls.length = 0;
  cb.ws.send(JSON.stringify({ t: 'leave' }));
  await new Promise((r) => setTimeout(r, 150));
  assert.ok(lkCalls.some((x) => x.method === 'RemoveParticipant' && x.body.identity === b.profile.id), 'odadan çıkan telsizden de çıkmalı');
  ca.ws.close();
  cb.ws.close();
});

test('radio signalling is passed through to LiveKit (HTTP and WebSocket)', async () => {
  lkCalls.length = 0;
  const res = await fetch(`${base}/rtc/validate?access_token=abc`);
  assert.equal(res.status, 200);
  assert.ok(lkCalls.some((x) => x.method.startsWith('validate')), 'HTTP /rtc isteği LiveKit’e gitmeli');

  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/rtc?access_token=tok123`);
  const got: string[] = [];
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('sinyal bağlantısı kurulamadı')), 4000);
    ws.on('message', (m) => {
      got.push(m.toString());
      if (got.length === 1) ws.send('ping');
      if (got.length === 2) {
        clearTimeout(t);
        resolve();
      }
    });
    ws.on('error', reject);
  });
  assert.deepEqual(got, ['hello tok123', 'echo ping']);
  ws.close();
});

test('friends: add, see who is online, invite into a lobby; strangers cannot be invited', async () => {
  const a = (await api('POST', '/v1/hesap', { name: 'Arkadaş A' })).body;
  const b = (await api('POST', '/v1/hesap', { name: 'Arkadaş B' })).body;
  const ca = await client(a.token);
  const cb = await client(b.token);

  let list = ca.next('friends');
  ca.ws.send(JSON.stringify({ t: 'friend', id: b.profile.id, on: true }));
  let got = await list;
  assert.equal(got.list.length, 1);
  assert.equal(got.list[0].name, 'Arkadaş B');
  assert.equal(got.list[0].online, true);

  const bad = ca.next('err');
  ca.ws.send(JSON.stringify({ t: 'friend', id: 'yok-boyle', on: true }));
  assert.equal((await bad).code, 'friend');

  // B never added A, so B's invite to A goes nowhere; A's invite to B arrives
  const made = ca.next('room');
  ca.ws.send(JSON.stringify({ t: 'create' }));
  const { room } = await made;
  const inv = cb.next('invited');
  ca.ws.send(JSON.stringify({ t: 'invite', to: b.profile.id }));
  const invited = await inv;
  assert.equal(invited.code, room.code);
  assert.equal(invited.from.name, 'Arkadaş A');

  cb.ws.close();
  await new Promise((r) => setTimeout(r, 150));
  list = ca.next('friends');
  ca.ws.send(JSON.stringify({ t: 'friends' }));
  got = await list;
  assert.equal(got.list[0].online, false, 'çıkan arkadaş çevrimdışı görünür');

  list = ca.next('friends');
  ca.ws.send(JSON.stringify({ t: 'friend', id: b.profile.id, on: false }));
  assert.equal((await list).list.length, 0);
  ca.ws.close();
});

test('rematch starts when everyone asked, and quick messages reach only the same team', async () => {
  const a = (await api('POST', '/v1/hesap', { name: 'Rövanş A' })).body;
  const b = (await api('POST', '/v1/hesap', { name: 'Rövanş B' })).body;
  const ca = await client(a.token);
  const cb = await client(b.token);
  const made = ca.next('room');
  ca.ws.send(JSON.stringify({ t: 'create' }));
  const { room } = await made;
  const joined = ca.next('room');
  cb.ws.send(JSON.stringify({ t: 'join', code: room.code }));
  await joined;

  // rematch before any round means nothing
  ca.ws.send(JSON.stringify({ t: 'again' }));
  const firstDraw = cb.next('draw');
  ca.ws.send(JSON.stringify({ t: 'start' }));
  const draw = await firstDraw;
  await new Promise((r) => setTimeout(r, 500)); // into play

  // the Shadow and the runners are on different teams: a message stays on its own side
  const golge = draw.golgeId;
  const runner = golge === a.profile.id ? cb : ca;
  const shadow = golge === a.profile.id ? ca : cb;
  const heard = runner.next('said');
  runner.ws.send(JSON.stringify({ t: 'say', id: 'buraya' }));
  assert.equal((await heard).id, 'buraya');
  await new Promise((r) => setTimeout(r, 200));
  assert.ok(!shadow.got.some((m) => m.t === 'said'), 'Gölge Kaçakların mesajını duymaz');

  await ca.next('end', 8000);
  await new Promise((r) => setTimeout(r, 200)); // the end-of-round room update goes by first
  const half = cb.next('room');
  ca.ws.send(JSON.stringify({ t: 'again' }));
  const r1 = (await half).room;
  assert.ok(r1.players.find((p: any) => p.id === a.profile.id).again);
  const second = ca.next('draw');
  cb.ws.send(JSON.stringify({ t: 'again' }));
  await second;
  ca.ws.close();
  cb.ws.close();
});

test('offensive nicknames are refused', async () => {
  assert.equal((await api('POST', '/v1/hesap', { name: 'o r o s p u' })).body.code, 'name-bad');
  assert.equal((await api('POST', '/v1/hesap', { name: 'Fuck you' })).body.code, 'name-bad');
  const ok = await api('POST', '/v1/hesap', { name: 'Aşık Veysel' });
  assert.equal(ok.status, 201);
  assert.equal((await api('PATCH', '/v1/ben', { name: 'siktir' }, ok.body.token)).body.code, 'name-bad');
});

test('block keeps a player out of your room and your invites; reports reach moderation', async () => {
  const a = (await api('POST', '/v1/hesap', { name: 'Engel A' })).body;
  const b = (await api('POST', '/v1/hesap', { name: 'Engel B' })).body;
  const ca = await client(a.token);
  const cb = await client(b.token);
  const made = ca.next('room');
  ca.ws.send(JSON.stringify({ t: 'create' }));
  const { room } = await made;
  const joined = ca.next('room');
  cb.ws.send(JSON.stringify({ t: 'join', code: room.code }));
  await joined;

  // the host blocks B: B is sent out of the room and can't come back
  const out = cb.next('left');
  const blocks = ca.next('blocks');
  ca.ws.send(JSON.stringify({ t: 'block', id: b.profile.id, on: true }));
  await out;
  assert.equal((await blocks).list[0].id, b.profile.id);
  const refused = cb.next('err');
  cb.ws.send(JSON.stringify({ t: 'join', code: room.code }));
  assert.equal((await refused).code, 'blocked');

  // B can't make A a friend any more
  const noFriend = cb.next('err');
  cb.ws.send(JSON.stringify({ t: 'friend', id: a.profile.id, on: true }));
  assert.equal((await noFriend).code, 'friend');

  const ack = ca.next('reported');
  ca.ws.send(JSON.stringify({ t: 'report', id: b.profile.id, reason: 'name' }));
  await ack;
  const admin = { authorization: 'Bearer test-admin-token-0123456789abcdef' };
  const list = await (await fetch(base + '/v1/yonetim/sikayetler', { headers: admin })).json();
  const rep = list.reports.find((r: any) => r.target === b.profile.id);
  assert.equal(rep.reason, 'name');
  assert.equal(rep.target_name, 'Engel B');
  assert.equal((await fetch(base + '/v1/yonetim/sikayetler')).status, 404, 'anahtarsız yönetim yok');
  await fetch(base + `/v1/yonetim/sikayet/${rep.id}`, { method: 'POST', headers: admin });
  const after = await (await fetch(base + '/v1/yonetim/sikayetler', { headers: admin })).json();
  assert.ok(!after.reports.some((r: any) => r.id === rep.id));

  const unblocked = ca.next('blocks');
  ca.ws.send(JSON.stringify({ t: 'block', id: b.profile.id, on: false }));
  assert.equal((await unblocked).list.length, 0);
  ca.ws.close();
  cb.ws.close();
});
