import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hash3, mulberry32 } from '../src/rng.js';
import { fbm } from '../src/noise.js';
import { seedFromText } from '../src/share.js';

test('hash3 is deterministic and sensitive to every input', () => {
  assert.equal(hash3(1, 2, 3), hash3(1, 2, 3));
  assert.notEqual(hash3(1, 2, 3), hash3(1, 2, 4));
  assert.notEqual(hash3(1, 2, 3), hash3(2, 2, 3));
});

test('mulberry32 repeats for the same seed', () => {
  const a = mulberry32(42), b = mulberry32(42);
  for (let i = 0; i < 5; i++) assert.equal(a(), b());
});

test('fbm stays in [0, 1] and is deterministic', () => {
  for (let i = 0; i < 200; i++) {
    const v = fbm(7, i * 0.37, i * -0.21, 4);
    assert.ok(v >= 0 && v <= 1);
    assert.equal(v, fbm(7, i * 0.37, i * -0.21, 4));
  }
});

test('seed text: numbers used as-is, words hashed case-insensitively', () => {
  assert.equal(seedFromText('1234'), 1234);
  assert.equal(seedFromText('Monday'), seedFromText('monday'));
});
