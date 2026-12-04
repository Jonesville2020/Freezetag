import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS, LEVEL_COUNT, LIMITS, GOAL_TYPES, MODES, ROLES, MAP_COUNT, WORLD_SIZE } from '../docs/js/campaign-levels.js';
import { createStats, evaluateLevel, levelConfig, loadProgress, saveProgress, recordResult, isUnlocked, isCleared, totalStars, nextLevelId, STORAGE_KEY, sanitizeProgress } from '../docs/js/campaign.js';
import { createSeries } from '../docs/js/modes.js';

const memory = (init) => { const m = new Map(init ? [[STORAGE_KEY, init]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
const lvl = (stars) => ({ id: 1, stars });
const ev = (stars, stats) => evaluateLevel(lvl(stars), { ...createStats(), ...stats });

test('level data is valid', () => {
  assert.ok(LEVEL_COUNT >= 60);
  assert.equal(LEVELS.length, LEVEL_COUNT);
  assert.equal(new Set(LEVELS.map((l) => l.id)).size, LEVEL_COUNT);
  LEVELS.forEach((l, i) => {
    assert.equal(l.id, i + 1);
    assert.ok(MODES.includes(l.mode) && ROLES.includes(l.role), `level ${l.id}`);
    if (l.mode === 'maze') assert.equal(l.map, null);
    else assert.ok(Number.isInteger(l.map) && l.map >= 0 && l.map < MAP_COUNT);
    assert.equal(l.stars.length, 3);
    assert.ok(l.stars.every((s) => s.type in GOAL_TYPES && s.text));
    assert.ok(['clear', 'survival', 'itTime'].includes(l.stars[0].type));
    if (l.mode !== 'maze') {
      const within = (v, [lo, hi]) => v >= lo && v <= hi;
      assert.ok(within(l.runners, LIMITS.runners) && within(l.seekers, LIMITS.seekers) && within(l.time, LIMITS.time) && within(l.rounds, LIMITS.rounds), `counts ${l.id}`);
    }
    if (l.mode === 'tag' || l.mode === 'outbreak') assert.equal(l.seekers, 1);
  });
});

test('difficulty ramps with bosses every 10th level', () => {
  LEVELS.forEach((l) => assert.equal(l.boss, l.id % 10 === 0));
  assert.ok(LEVELS.slice(0, 3).every((l) => l.difficulty < 2));
  const avg = (w) => LEVELS.slice(w * WORLD_SIZE, (w + 1) * WORLD_SIZE).reduce((a, l) => a + l.difficulty, 0) / WORLD_SIZE;
  for (let w = 1; w < LEVEL_COUNT / WORLD_SIZE; w++) assert.ok(avg(w) > avg(w - 1));
});

test('evaluator: each goal type', () => {
  const g = (type, value) => ({ type, value, text: type });
  const stars = (t, v) => [g('clear'), g(t, v), g('clear')];
  const bonus = (t, v, stats) => ev(stars(t, v), { won: true, ...stats }).stars[1];
  assert.equal(bonus('survive', 0, { humanFrozen: false }), true);
  assert.equal(bonus('survive', 0, { humanFrozen: true }), false);
  assert.equal(bonus('noneFrozen', 0, { frozenAtEnd: 0 }), true);
  assert.equal(bonus('noneFrozen', 0, { frozenAtEnd: 1 }), false);
  assert.equal(bonus('maxTagged', 2, { tagged: 2 }), true);
  assert.equal(bonus('maxTagged', 2, { tagged: 3 }), false);
  assert.equal(bonus('thaws', 3, { thaws: 3 }), true);
  assert.equal(bonus('thaws', 3, { thaws: 2 }), false);
  assert.equal(bonus('noHazard', 1, { hazardEntries: 1 }), true);
  assert.equal(bonus('noHazard', 1, { hazardEntries: 2 }), false);
  assert.equal(bonus('freezeAllBy', 30, { finishTime: 30 }), true);
  assert.equal(bonus('freezeAllBy', 30, { finishTime: 31 }), false);
  assert.equal(bonus('escapeUnder', 40, { finishTime: 39 }), true);
  assert.equal(bonus('escapeUnder', 40, { finishTime: 41 }), false);
  assert.equal(bonus('tagsMade', 4, { tagsMade: 4 }), true);
  assert.equal(bonus('tagsMade', 4, { tagsMade: 3 }), false);
  assert.equal(bonus('itTime', 10, { score: 9 }), true);
  assert.equal(bonus('itTime', 10, { score: 11 }), false);
  assert.equal(bonus('survival', 20, { score: 20 }), true);
  assert.equal(bonus('survival', 20, { score: 19 }), false);
  assert.equal(bonus('maxCloseCalls', 1, { closeCalls: 1 }), true);
  assert.equal(bonus('maxCloseCalls', 1, { closeCalls: 2 }), false);
});

test('evaluator: bonus stars need the clear', () => {
  const r = ev(lvl([{ type: 'clear' }, { type: 'maxTagged', value: 5 }, { type: 'noHazard', value: 9 }]).stars, { won: false });
  assert.equal(r.cleared, false);
  assert.deepEqual(r.stars, [false, false, false]);
  const w = ev([{ type: 'clear' }, { type: 'maxTagged', value: 5 }, { type: 'noHazard', value: 0 }], { won: true, hazardEntries: 1 });
  assert.deepEqual(w.stars, [true, true, false]);
});

test('progress: unlock, best stars kept, totals', () => {
  const p = loadProgress(memory());
  assert.ok(isUnlocked(p, 1) && !isUnlocked(p, 2));
  assert.equal(nextLevelId(p), 1);
  const r = recordResult(p, 1, [true, true, false]);
  assert.equal(r.unlockedNext, 2);
  assert.ok(isUnlocked(p, 2) && isCleared(p, 1));
  recordResult(p, 1, [true, false, true]);
  assert.equal(totalStars(p), 3);
  assert.equal(recordResult(p, 1, [false, false, false]).newStars, 0);
  assert.equal(totalStars(p), 3);
  assert.equal(nextLevelId(p), 2);
  const s = memory();
  saveProgress(p, s);
  assert.equal(totalStars(loadProgress(s)), 3);
});

test('progress: corrupted storage is safe', () => {
  for (const bad of ['{not json', 'null', '"x"', '[1,2]', '{"v":1,"marks":{"abc":7,"5":"z","9999":1}}']) {
    const p = loadProgress(memory(bad));
    assert.equal(totalStars(p), 0);
    assert.ok(isUnlocked(p, 1));
  }
  assert.equal(totalStars(sanitizeProgress({ 1: 1 })), 1);
});

test('levelConfig and series override', () => {
  for (const l of LEVELS) {
    const c = levelConfig(l);
    assert.equal(c.campaign, l.id);
    assert.equal(c.mode, l.mode);
  }
  const l = LEVELS.find((x) => x.mode === 'tag');
  const ents = Array.from({ length: l.runners + l.seekers }, (_, i) => ({ id: i, name: 'n' + i, seeker: false }));
  const s = createSeries('tag', ents, { rounds: 2, duration: 33 });
  assert.equal(s.rounds, 2);
});
