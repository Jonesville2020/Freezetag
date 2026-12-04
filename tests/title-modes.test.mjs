import test from 'node:test';
import assert from 'node:assert/strict';
import { MODES, MODE_IDS, modeById, easeInOut, damp, lerpPose, lerpHex, lerpMood, cycleIndex, swipeDirection, fitFov } from '../docs/js/title-modes.js';

test('every title mode has a valid camera pose and lighting mood', () => {
  assert.deepEqual(MODE_IDS, ['campaign', 'freeze', 'tag', 'outbreak', 'maze', 'characters', 'options', 'credits']);
  assert.equal(new Set(MODE_IDS).size, MODES.length);
  const moodKeys = Object.keys(MODES[0].mood).sort();
  for (const m of MODES) {
    assert.ok(m.label && m.blurb && ['game', 'panel'].includes(m.kind), m.id);
    assert.equal(m.cam.pos.length, 3); assert.equal(m.cam.look.length, 3);
    assert.ok([...m.cam.pos, ...m.cam.look].every(Number.isFinite), m.id);
    assert.ok(m.cam.fov >= 20 && m.cam.fov <= 60, m.id);
    assert.ok(m.cam.pos.some((v, i) => v !== m.cam.look[i]), `${m.id} looks at itself`);
    assert.deepEqual(Object.keys(m.mood).sort(), moodKeys, m.id);
    for (const [k, v] of Object.entries(m.mood)) assert.ok(Number.isFinite(v) && v >= 0 && (!/Top|Bottom|fog$|ground|Sky|Ground|sun$|rim$/.test(k) || v <= 0xffffff), `${m.id}.${k}`);
    assert.ok(m.mood.fogNear < m.mood.fogFar);
  }
  assert.equal(modeById('nope').id, 'campaign');
});

test('easing hits its endpoints, is monotonic and clamps', () => {
  assert.equal(easeInOut(0), 0); assert.equal(easeInOut(1), 1); assert.equal(easeInOut(0.5), 0.5);
  assert.equal(easeInOut(-3), 0); assert.equal(easeInOut(4), 1);
  let prev = 0;
  for (let t = 0.05; t <= 1; t += 0.05) { const v = easeInOut(t); assert.ok(v >= prev); prev = v; }
  assert.ok(easeInOut(0.05) < 0.05);
});

test('damp is frame-rate independent and never overshoots', () => {
  let a = 0; for (let i = 0; i < 10; i++) a = damp(a, 1, 6, 0.1);
  let b = 0; for (let i = 0; i < 100; i++) b = damp(b, 1, 6, 0.01);
  assert.ok(Math.abs(a - b) < 1e-9 && a < 1);
  assert.equal(damp(2, 5, 6, 0), 2);
});

test('pose and mood interpolation', () => {
  const [a, b] = [MODES[0], MODES[1]];
  assert.deepEqual(lerpPose(a.cam, b.cam, 0), a.cam);
  assert.deepEqual(lerpPose(a.cam, b.cam, 1), b.cam);
  assert.equal(lerpHex(0x000000, 0xfefefe, 0.5), 0x7f7f7f);
  assert.deepEqual(lerpMood(a.mood, b.mood, 1), b.mood);
});

test('mode cycling wraps both ways', () => {
  assert.equal(cycleIndex(6, 1, 7), 0); assert.equal(cycleIndex(0, -1, 7), 6); assert.equal(cycleIndex(2, 1, 7), 3);
});

test('swipe detection needs a quick, mostly horizontal drag', () => {
  assert.equal(swipeDirection({ dx: -120, dy: 10, dt: 200 }), 1);
  assert.equal(swipeDirection({ dx: 120, dy: -10, dt: 200 }), -1);
  assert.equal(swipeDirection({ dx: -20, dy: 0, dt: 100 }), 0);
  assert.equal(swipeDirection({ dx: -120, dy: 100, dt: 200 }), 0);
  assert.equal(swipeDirection({ dx: -120, dy: 0, dt: 1500 }), 0);
});

test('portrait screens widen the vertical fov, landscape is untouched', () => {
  assert.equal(fitFov(34, 1.8), 34);
  assert.ok(fitFov(34, 0.5) > 34 && fitFov(34, 0.5) < 80);
  assert.ok(fitFov(34, 1.3) < fitFov(34, 0.5));
});
