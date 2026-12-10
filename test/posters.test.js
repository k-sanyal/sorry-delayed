import { test } from 'node:test';
import assert from 'node:assert/strict';
import { posterSpec, distortionOf, APOLOGIES } from '../src/posters.js';
import { OUTCOME_INK, POSTER_ROWS } from '../src/config.js';

const town = (name, code) => ({ name, code });
function flight(over) {
  return {
    id: 3, number: 'LNL121', from: town('Lunley', 'LNL'), to: town('Belmouth', 'BLM'),
    depart: 7.2, plannedArrival: 8.0, departedAt: 7.2, arrivedAt: 8.0,
    distance: 0.16, flown: 0.16, outcome: 'On Time', cause: null, ...over,
  };
}
const maxShift = (spec) => Math.max(...spec.rows.flatMap((r) => r.slices.map((s) => Math.abs(s.dx) + (s.stretch - 1))));

test('same flight, same slip', () => {
  assert.deepEqual(posterSpec(7, '7', flight(), 0, 3), posterSpec(7, '7', flight(), 0, 3));
});

test('on time is clean; distortion grows with delay', () => {
  const clean = posterSpec(7, '7', flight(), 0, 1);
  assert.equal(clean.distortion, 0);
  assert.equal(maxShift(clean), 0);
  assert.equal(clean.ink, OUTCOME_INK['On Time']);
  const late = (h) => flight({ arrivedAt: 8 + h, outcome: 'Delayed' });
  assert.ok(distortionOf(late(0.5)) < distortionOf(late(1.5)));
  assert.equal(distortionOf(flight({ outcome: 'Cancelled', arrivedAt: null })), 1);
  const torn = posterSpec(7, '7', late(1.5), 0, 1);
  assert.equal(torn.rows.length, POSTER_ROWS);
  assert.equal(torn.rows[0].slices.length, 1);
  assert.ok(maxShift(torn) > 0.2);
});

test('slices cover each row exactly; apology comes from the pool', () => {
  const spec = posterSpec(11, '11', flight({ arrivedAt: 9.5, outcome: 'Delayed' }), 2, 5);
  for (const { slices } of spec.rows) {
    assert.equal(slices[0].y0, 0);
    assert.equal(slices[slices.length - 1].y1, 1);
    for (let i = 1; i < slices.length; i++) assert.equal(slices[i].y0, slices[i - 1].y1);
  }
  assert.ok(APOLOGIES.includes(spec.apology));
  assert.match(spec.footer, /Slip 3 of 5/);
  assert.ok(APOLOGIES.length >= 10);
});

test('cancelled slips say why', () => {
  const c = posterSpec(1, '1', flight({ outcome: 'Cancelled', departedAt: null, arrivedAt: null, cause: 'paint' }), 0, 1);
  assert.match(c.note, /paint was still wet/);
});
