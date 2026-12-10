import { test } from 'node:test';
import assert from 'node:assert/strict';
import { windAt, stormsForDay, dropsBetween, describeWind } from '../src/rules.js';
import { STORMS_MIN, STORMS_MAX, STORM_FREQUENCY } from '../src/config.js';

test('wind is deterministic per seed and hour', () => {
  assert.deepEqual(windAt(12, 9.5), windAt(12, 9.5));
  assert.notDeepEqual(windAt(12, 9.5), windAt(13, 9.5));
  assert.match(describeWind(windAt(12, 9.5)), /^from the (N|NE|E|SE|S|SW|W|NW), (light|moderate|brisk)$/);
});

test('storm count stays in range and is deterministic', () => {
  for (let seed = 1; seed < 50; seed++) {
    const s = stormsForDay(seed);
    assert.ok(s.length >= Math.round(STORMS_MIN * STORM_FREQUENCY) && s.length <= Math.round(STORMS_MAX * STORM_FREQUENCY));
    assert.deepEqual(s, stormsForDay(seed));
  }
});

test('drops over split intervals equal drops over the whole day', () => {
  const seed = 2024;
  const storms = stormsForDay(seed);
  const whole = dropsBetween(seed, storms, 6, 20);
  const parts = [];
  for (let h = 6; h < 20; h += 0.37) parts.push(...dropsBetween(seed, storms, h, Math.min(20, h + 0.37)));
  assert.equal(parts.length, whole.length);
  assert.ok(whole.length > 0);
  assert.deepEqual(parts.map((d) => d.time), whole.map((d) => d.time));
});
