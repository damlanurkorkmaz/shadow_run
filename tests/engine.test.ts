/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGame, goalFor, results, speedOf, step, type Seat } from '../src/game/engine';
import { MAP_LIST, type GameMap, KIS_BAHCESI, KUTUPHANE, mapById } from '../src/game/map';
import { EMPTY_INPUT } from '../src/game/types';

const insideWall = (x: number, y: number, r: number, rects: { x: number; y: number; w: number; h: number }[]) =>
  rects.some((s) => Math.hypot(x - Math.max(s.x, Math.min(x, s.x + s.w)), y - Math.max(s.y, Math.min(y, s.y + s.h))) < r);

const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const seats = (playerSide: 'kacak' | 'golge'): Seat[] => [
  { id: 'p', name: 'Sen', side: playerSide, charId: playerSide === 'golge' ? 'murekkep' : 'fener', isPlayer: false },
  { id: 'a', name: 'Ali', side: 'kacak', charId: 'bocu', isPlayer: false },
  { id: 'b', name: 'Deniz', side: 'kacak', charId: 'kurbaga', isPlayer: false },
  { id: 'c', name: 'Selin', side: playerSide === 'golge' ? 'kacak' : 'golge', charId: 'perde', isPlayer: false },
];

const run = (seed: number, map?: GameMap) => {
  const s = createGame(seats('kacak'), { rand: seeded(seed), map });
  const dt = 1 / 60;
  let maxSteps = 60 * 200;
  while (s.phase === 'play' && maxSteps-- > 0) {
    step(s, EMPTY_INPUT, dt);
    for (const a of s.actors) {
      assert.ok(!insideWall(a.x, a.y, a.r - 3, s.map.colliders), `${a.name} wall içinde: ${a.x},${a.y}`);
    }
  }
  return s;
};

test('bot-only rounds always end with a winner and never clip into walls', () => {
  const tally = { kacak: 0, golge: 0 };
  let orbs = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = run(seed);
    assert.equal(s.phase, 'end');
    assert.ok(s.winner);
    tally[s.winner!] += 1;
    orbs += s.collected;
  }
  console.log('kazananlar', tally, 'ortalama ışık', (orbs / 12).toFixed(1));
  assert.ok(orbs > 0, 'kaçak botlar hiç ışık toplamadı');
});

test('a caught runner becomes a little shadow', () => {
  const s = createGame(seats('kacak'), { rand: seeded(3) });
  const g = s.actors.find((a) => a.role === 'golge')!;
  const k = s.actors.find((a) => a.role === 'kacak')!;
  g.x = k.x + 5;
  g.y = k.y;
  step(s, EMPTY_INPUT, 1 / 60);
  assert.equal(k.role, 'kucuk');
  assert.equal(g.caught, 1);
  assert.ok(s.events.some((e) => e.type === 'caught'));
});

test('lantern reveals and slows the shadow, blackout turns lanterns off', () => {
  const s = createGame(seats('kacak'), { rand: seeded(5) });
  const g = s.actors.find((a) => a.role === 'golge')!;
  const k = s.actors.find((a) => a.role === 'kacak')!;
  k.isPlayer = true;
  k.controlled = true;
  g.x = k.x + 120;
  g.y = k.y;
  step(s, { ...EMPTY_INPUT, toggleLantern: true, aim: 0 }, 1 / 60);
  assert.equal(k.lanternOn, true);
  assert.equal(g.revealed, true);
  s.blackoutUsed = false;
  g.isPlayer = true;
  g.controlled = true;
  k.isPlayer = false;
  k.controlled = false;
  step(s, { ...EMPTY_INPUT, blackout: true }, 1 / 60);
  assert.ok(s.t < s.blackoutUntil);
  assert.ok(s.actors.every((a) => !a.lanternOn));
});

test('tutorial options: no catching, no automatic orbs, frozen shadow', () => {
  const s = createGame(seats('kacak'), { rand: seeded(9), activeOrbs: 0, noCatch: true });
  assert.equal(s.orbs.length, 0);
  const g = s.actors.find((a) => a.role === 'golge')!;
  const k = s.actors.find((a) => a.role === 'kacak')!;
  g.speedScale = 0;
  g.x = k.x + 5;
  g.y = k.y;
  const start = { x: g.x, y: g.y };
  for (let i = 0; i < 30; i++) step(s, EMPTY_INPUT, 1 / 60);
  assert.equal(k.role, 'kacak');
  assert.equal(s.orbs.length, 0);
  assert.ok(Math.hypot(g.x - start.x, g.y - start.y) < 1, 'donmuş Gölge yer değiştirmemeli');
});

test('online: every human seat moves by its own input', () => {
  const s = createGame(
    [
      { id: 'a', name: 'A', side: 'kacak', charId: 'fener', isPlayer: false, human: true },
      { id: 'b', name: 'B', side: 'kacak', charId: 'bocu', isPlayer: false, human: true },
      { id: 'g', name: 'G', side: 'golge', charId: 'perde', isPlayer: false, human: true },
    ],
    { rand: seeded(11) },
  );
  const [a, b] = s.actors;
  const ax = a.x;
  const bx = b.x;
  for (let i = 0; i < 30; i++) step(s, { a: { ...EMPTY_INPUT, mx: 1 }, b: { ...EMPTY_INPUT, mx: -1 } }, 1 / 60);
  assert.ok(a.x > ax + 20, 'A sağa gitmeli');
  assert.ok(b.x < bx - 20, 'B sola gitmeli');
});

test('a held lantern keeps pointing at its spot while the runner backs away', () => {
  const s = createGame(
    [
      { id: 'a', name: 'A', side: 'kacak', charId: 'fener', isPlayer: false, human: true },
      { id: 'g', name: 'G', side: 'golge', charId: 'perde', isPlayer: false, human: true },
    ],
    { rand: seeded(5) },
  );
  const [a] = s.actors;
  const ax = a.x;
  // facing right (0 rad) with the light locked there, walking left
  for (let i = 0; i < 30; i++) step(s, { a: { ...EMPTY_INPUT, mx: -1, aim: 0 } }, 1 / 60);
  assert.ok(a.x < ax - 20, 'geri geri sola gitmeli');
  assert.equal(a.dir, 0, 'fener sağa bakmaya devam etmeli');
  // without the lock the runner turns to where it walks
  for (let i = 0; i < 5; i++) step(s, { a: { ...EMPTY_INPUT, mx: -1 } }, 1 / 60);
  assert.ok(Math.abs(Math.abs(a.dir) - Math.PI) < 0.01, 'kilit yokken yürüdüğü yöne dönmeli');
});

test('every map: spawns are clear of walls and props, all inside the map', () => {
  for (const m of MAP_LIST) {
    for (const p of [...m.kacakSpawns, m.golgeSpawn]) {
      assert.ok(p.x > 0 && p.x < m.w && p.y > 0 && p.y < m.h, `${m.name}: başlangıç harita dışında ${p.x},${p.y}`);
      assert.ok(!insideWall(p.x, p.y, 20, m.colliders), `${m.name}: başlangıç bir engelin içinde ${p.x},${p.y}`);
    }
  }
});

test('Kış Bahçesi: bot rounds end with a winner, never clip, and orbs get collected', () => {
  const tally = { kacak: 0, golge: 0 };
  let orbs = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = run(seed, KIS_BAHCESI);
    assert.equal(s.map.id, 'sera');
    assert.equal(s.phase, 'end');
    tally[s.winner!] += 1;
    orbs += s.collected;
  }
  console.log('sera kazananlar', tally, 'ortalama ışık', (orbs / 12).toFixed(1));
  assert.ok(orbs > 0);
});

test('map ids: unknown or prototype keys fall back to the old house', () => {
  assert.equal(mapById('sera').id, 'sera');
  assert.equal(mapById('__proto__').id, 'kosk');
  assert.equal(mapById('toString').id, 'kosk');
  assert.equal(mapById(42).id, 'kosk');
});

test('Kütüphane: bot rounds end, never clip, and orbs get collected', () => {
  const tally = { kacak: 0, golge: 0 };
  let orbs = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = run(seed, KUTUPHANE);
    assert.equal(s.phase, 'end');
    tally[s.winner!] += 1;
    orbs += s.collected;
  }
  console.log('kutuphane kazananlar', tally, 'ortalama ışık', (orbs / 12).toFixed(1));
  assert.ok(orbs > 0);
});

test('Kütüphane: a candlelight pool shows and slows the shadow; outside it stays hidden', () => {
  const s = createGame(seats('kacak'), { rand: seeded(4), map: KUTUPHANE });
  const g = s.actors.find((a) => a.role === 'golge')!;
  const pool = KUTUPHANE.lights[0];
  for (const k of s.actors) if (k.role === 'kacak') k.lanternOn = false;
  const freeSpeed = speedOf(s, g);
  g.x = pool.x + 30;
  g.y = pool.y - 50;
  step(s, EMPTY_INPUT, 1 / 60);
  assert.equal(g.revealed, true, 'ışık halkasındaki Gölge görünmeli');
  assert.ok(speedOf(s, g) < freeSpeed, 'ışık halkasındaki Gölge yavaşlamalı');
  g.x = 1300;
  g.y = 110;
  step(s, EMPTY_INPUT, 1 / 60);
  assert.equal(g.revealed, false);
});

test('the light goal grows with the runner team', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((n) => goalFor(n)), [6, 11, 15, 22, 26]);
  assert.equal(goalFor(9), 26, 'tablonun dışı son değere sabitlenir');
  const five: Seat[] = [
    ...['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id, side: 'kacak' as const, charId: 'fener', isPlayer: false })),
    { id: 'g', name: 'G', side: 'golge' as const, charId: 'perde', isPlayer: false },
  ];
  assert.equal(createGame(five, { rand: seeded(1) }).goal, 26);
  assert.equal(createGame(seats('kacak'), { rand: seeded(1) }).goal, 15, '3 kaçaklı tur eskisi gibi 15');
  assert.equal(createGame(five, { rand: seeded(1), goal: 99 }).goal, 99, 'açık hedef (eğitim) korunur');
});

test('in infection mode a caught runner turns into a Shadow that looks like it and hunts', () => {
  const s = createGame(seats('kacak'), { rand: seeded(3), mode: 'bulasma' });
  const g = s.actors.find((a) => a.role === 'golge')!;
  const k = s.actors.find((a) => a.id === 'a')!;
  k.x = g.x + 10;
  k.y = g.y;
  step(s, EMPTY_INPUT, 1 / 60);
  assert.equal(k.role, 'golge');
  assert.ok(k.infected);
  assert.equal(k.charId, g.charId);
  assert.equal(k.baseChar, 'bocu');
  assert.equal(g.caught, 1);
  // a fresh Shadow can't tag the runner it was standing next to straight away
  const b = s.actors.find((a) => a.id === 'b')!;
  b.x = k.x + 5;
  b.y = k.y;
  g.x = 9999;
  g.y = 9999;
  step(s, EMPTY_INPUT, 1 / 60);
  assert.equal(b.role, 'kacak');
});

test('a turned Shadow that catches someone is freed and the curse moves on', () => {
  const s = createGame(seats('kacak'), { rand: seeded(4), mode: 'bulasma' });
  const g = s.actors.find((a) => a.role === 'golge')!;
  const k = s.actors.find((a) => a.id === 'a')!;
  const b = s.actors.find((a) => a.id === 'b')!;
  k.x = g.x + 10;
  k.y = g.y;
  step(s, EMPTY_INPUT, 1 / 60);
  assert.ok(k.infected);
  g.x = 9999;
  g.y = 9999;
  s.t += 2; // past the grace time
  b.x = k.x + 5;
  b.y = k.y;
  step(s, EMPTY_INPUT, 1 / 60);
  assert.equal(b.role, 'golge');
  assert.ok(b.infected);
  assert.equal(k.role, 'kacak');
  assert.equal(k.charId, 'bocu', 'kendi görünümüne döner');
  assert.equal(k.infCatches, 1);
  assert.ok(s.events.some((e) => e.type === 'freed' && e.actorId === 'a'));
  // the one it just passed the curse to can't tag it straight back
  step(s, EMPTY_INPUT, 1 / 60);
  assert.equal(k.role, 'kacak');
  s.phase = 'end';
  s.winner = 'kacak';
  const rows = results(s);
  const row = rows.find((r) => r.id === 'a')!;
  assert.equal(row.title, 'salgin');
  assert.ok(row.points >= 250 + 300);
});

test('infection rounds end, and turned runners score as hunters', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const s = createGame(seats('kacak'), { rand: seeded(seed), mode: 'bulasma' });
    let n = 60 * 200;
    while (s.phase === 'play' && n-- > 0) step(s, EMPTY_INPUT, 1 / 60);
    assert.equal(s.phase, 'end');
    assert.ok(s.actors.every((a) => a.role !== 'kucuk'), 'bulaşmada küçük gölge olmaz');
  }
});

test('difficulty changes only the bots on the other side', () => {
  const mine: Seat[] = seats('kacak').map((x) => (x.id === 'p' ? { ...x, isPlayer: true } : x));
  const easy = createGame(mine, { difficulty: 'kolay' });
  assert.equal(easy.actors.find((a) => a.id === 'c')!.skill, 'kolay');
  assert.ok(easy.actors.find((a) => a.id === 'c')!.speedScale < 1);
  assert.equal(easy.actors.find((a) => a.id === 'a')!.skill, undefined, 'takım arkadaşı normal kalır');
  const normal = createGame(mine, { difficulty: 'normal' });
  assert.ok(normal.actors.every((a) => a.speedScale === 1 && !a.skill));
});
