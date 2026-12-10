import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateAirports } from '../src/airports.js';
import { buildSchedule, stepFlights, routeKey, closeDay, tally } from '../src/flights.js';
import { createGrid, cellOf, WET } from '../src/nav.js';
import { AIRPORTS_MIN, AIRPORTS_MAX, AIRPORT_MIN_SPACING, PAPER_W, PAPER_H, DEPARTURE_HOURS } from '../src/config.js';

test('airports: deterministic, in range, spaced, unique names and codes', () => {
  for (let seed = 1; seed < 40; seed++) {
    const a = generateAirports(seed);
    assert.deepEqual(a, generateAirports(seed));
    assert.ok(a.length >= AIRPORTS_MIN && a.length <= AIRPORTS_MAX, `seed ${seed}: ${a.length}`);
    assert.equal(new Set(a.map((x) => x.name)).size, a.length);
    assert.equal(new Set(a.map((x) => x.code)).size, a.length);
    for (let i = 0; i < a.length; i++) {
      for (let j = i + 1; j < a.length; j++) {
        const d = Math.hypot((a[i].u - a[j].u) * PAPER_W, (a[i].v - a[j].v) * PAPER_H);
        assert.ok(d >= AIRPORT_MIN_SPACING);
      }
    }
  }
});

test('route keys ignore direction', () => {
  assert.equal(routeKey(3, 1), routeKey(1, 3));
});

test('schedule alternates direction and lands on time with no wind', () => {
  const airports = generateAirports(5);
  const flights = buildSchedule(5, airports, [[0, 1]]);
  assert.equal(flights.length, DEPARTURE_HOURS.length);
  assert.equal(flights[0].from.id, 0);
  assert.equal(flights[1].from.id, 1);

  const dt = 1 / 600;
  for (let h = 6; h < 20; h += dt) stepFlights(flights, h, dt, { x: 0, y: 0 });
  for (const f of flights) {
    assert.equal(f.state, 'arrived');
    assert.equal(f.outcome, 'On Time');
    assert.ok(Math.abs(f.arrivedAt - f.plannedArrival) < 0.01, `${f.arrivedAt} vs ${f.plannedArrival}`);
  }
});

test('a wet origin keeps the plane at the gate, then cancels it', () => {
  const airports = generateAirports(5);
  const flights = buildSchedule(5, airports, [[0, 1]]);
  const grid = createGrid();
  const { i, j } = cellOf(flights[0].pos);
  grid.cells[i + j * grid.w] = WET;
  const nav = { grid, version: 0 };
  const dt = 1 / 600;
  for (let h = 6; h < 12; h += dt) stepFlights([flights[0]], h, dt, { x: 0, y: 0 }, nav);
  assert.equal(flights[0].state, 'cancelled');
  assert.equal(flights[0].cause, 'paint');
});

test('paint across the thread holds the plane until it dries; unfinished flights cancel at day end', () => {
  const airports = generateAirports(5);
  const [f] = buildSchedule(5, airports, [[0, 1]]);
  const grid = createGrid();
  const mid = cellOf({ x: (f.pos.x + f.dest.x) / 2, y: (f.pos.y + f.dest.y) / 2 });
  const nav = { grid, version: 0 };
  const dt = 1 / 600;
  let h = f.depart;
  stepFlights([f], h, dt, { x: 0, y: 0 }, nav); h += dt;
  assert.equal(f.state, 'flying');
  grid.cells[mid.i + mid.j * grid.w] = WET;
  nav.version++;
  for (let k = 0; k < 30; k++, h += dt) stepFlights([f], h, dt, { x: 0, y: 0 }, nav);
  assert.equal(f.state, 'holding');
  grid.cells.fill(0);
  nav.version++;
  for (; h < 20 && f.state !== 'arrived'; h += dt) stepFlights([f], h, dt, { x: 0, y: 0 }, nav);
  assert.equal(f.state, 'arrived');
  assert.ok(Math.abs(f.flown - f.distance) < 1e-6);

  const late = buildSchedule(5, airports, [[0, 1]]);
  closeDay(late, 20);
  assert.equal(tally(late).Cancelled, late.length);
});
