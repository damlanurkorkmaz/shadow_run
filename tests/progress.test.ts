/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyRound,
  dailyQuests,
  freshProgress,
  parseProgress,
  questById,
  repairDay,
  type RoundStats,
  unlock,
} from '../src/progress';

const round = (o: Partial<RoundStats> = {}): RoundStats => ({
  role: 'kacak',
  team: 'kacak',
  won: false,
  caught: true,
  orbs: 3,
  catches: 0,
  points: 10,
  lightTime: 0,
  map: 'kosk',
  online: false,
  timeLeft: 60,
  allCaught: false,
  blackout: false,
  ...o,
});

test('each day has three quests, never two shadow or two map quests', () => {
  for (let d = 1; d <= 28; d++) {
    const day = `2026-02-${String(d).padStart(2, '0')}`;
    const qs = dailyQuests(day);
    assert.equal(qs.length, 3);
    assert.equal(new Set(qs).size, 3);
    assert.ok(qs.filter((q) => questById(q).shadow).length <= 1);
    assert.ok(qs.filter((q) => questById(q).map).length <= 1);
    assert.deepEqual(dailyQuests(day), qs);
  }
});

test('a round pays its lights, the first-round badge and finished quests', () => {
  const p = { ...freshProgress(0, [], '2026-03-01'), quests: ['play', 'lights', 'survive'] as const } as ReturnType<
    typeof freshProgress
  >;
  const a = applyRound(p, round({ orbs: 15, caught: false }), '2026-03-01');
  assert.deepEqual(a.progress.qdone, [false, true, true]);
  assert.equal(a.progress.streak, 1);
  assert.deepEqual(
    a.rewards.badges.map((b) => b.id),
    ['first'],
  );
  // 10 points + 200 badge + (400 + 300) × 1.1 streak boost
  assert.equal(a.progress.wallet, 10 + 200 + 440 + 330);
  const b = applyRound(a.progress, round(), '2026-03-01');
  assert.equal(b.rewards.bonus, 600);
  assert.ok(b.progress.bonus);
});

test('the streak grows on consecutive days and resets after a gap', () => {
  let p = { ...freshProgress(0, [], '2026-03-01'), quests: ['play', 'lights', 'survive'] } as ReturnType<
    typeof freshProgress
  >;
  const play = (day: string) => {
    p = { ...p, day, quests: ['play', 'lights', 'survive'], qp: [1, 0, 0], qdone: [false, false, false], bonus: false };
    p = applyRound(p, round(), day).progress;
  };
  play('2026-03-01');
  play('2026-03-02');
  assert.equal(p.streak, 2);
  play('2026-03-05');
  assert.equal(p.streak, 1);
});

test('unlocking spends lights and refuses what is free, owned or too dear', () => {
  const p = freshProgress(2500, [], '2026-03-01');
  assert.equal(unlock(p, 'fener'), null);
  assert.equal(unlock(p, 'kivilcim'), null);
  const a = unlock(p, 'baykus')!;
  assert.equal(a.progress.wallet, 500);
  assert.ok(a.progress.unlocked.includes('baykus'));
  assert.equal(unlock(a.progress, 'baykus'), null);
});

test('old profiles keep their chosen characters and saved progress survives a round trip', () => {
  const p = freshProgress(120, ['dolap'], '2026-03-01');
  assert.ok(p.unlocked.includes('dolap'));
  assert.equal(p.wallet, 120);
  const back = parseProgress(JSON.parse(JSON.stringify(p)))!;
  assert.deepEqual(back, p);
  assert.equal(parseProgress({ nope: 1 }), null);
  const broken = repairDay({ ...p, quests: [] }, '2026-03-01');
  assert.equal(broken.quests.length, 3);
});

test('hard bots pay a quarter more lights, and a turned runner does not count as a runner win', () => {
  const p = { ...freshProgress(0, [], '2026-03-01'), quests: ['winRunner', 'lights', 'play'] } as ReturnType<typeof freshProgress>;
  const hard = applyRound(p, round({ points: 400, difficulty: 'zor' }), '2026-03-01');
  assert.equal(hard.rewards.hard, 100);
  const turned = applyRound(p, round({ team: 'golge', won: true }), '2026-03-01');
  assert.equal(turned.progress.qdone[0], false);
});
