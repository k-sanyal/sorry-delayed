
import {
  CRUISE_SPEED, WIND_GROUND_EFFECT, MIN_GROUND_SPEED_SHARE, DEPARTURE_HOURS, DEPARTURE_JITTER_HOURS,
  MAX_GROUND_WAIT_HOURS, DELAY_THRESHOLD_HOURS,
} from './config.js';
import { hash3 } from './rng.js';
import { toMetres } from './sheet.js';
import { lineOfSight, cellOf } from './nav.js';

export const OUTCOMES = ['On Time', 'Delayed', 'Cancelled'];

/** Unordered key for a route, so A-B and B-A are the same thread. */
export function routeKey(a, b) {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

/** Fresh (not yet flown) flights for routes [[fromId, toId], ...]. */
export function buildSchedule(seed, airports, routes) {
  const byId = new Map(airports.map((a) => [a.id, a]));
  const flights = [];
  for (const [a, b] of routes) {
    const A = byId.get(a);
    const B = byId.get(b);
    if (!A || !B) continue;
    const offset = (hash3(seed, Math.min(a, b), Math.max(a, b)) % 1000) / 1000 * DEPARTURE_JITTER_HOURS;
    DEPARTURE_HOURS.forEach((h, i) => {
      const [from, to] = i % 2 === 0 ? [A, B] : [B, A];
      const p0 = toMetres(from.u, from.v);
      const p1 = toMetres(to.u, to.v);
      const distance = Math.hypot(p1.x - p0.x, p1.y - p0.y);
      flights.push({
        id: flights.length,
        number: `${from.code}${String(100 + flights.length * 7).slice(-3)}`,
        route: routeKey(a, b),
        from,
        to,
        depart: h + offset,
        plannedArrival: h + offset + distance / CRUISE_SPEED,
        distance,
        origin: p0,
        heading: { x: (p1.x - p0.x) / distance, y: (p1.y - p0.y) / distance },
        pos: { ...p0 },
        dest: p1,
        dir: { x: (p1.x - p0.x) / distance, y: (p1.y - p0.y) / distance },
        path: [p1],
        navVersion: -1,
        state: 'scheduled',
        flown: 0,
        groundWait: 0,
        holdTime: 0,
        cause: null,
        departedAt: null,
        arrivedAt: null,
        cancelledAt: null,
        outcome: null,
      });
    });
  }
  return flights.sort((x, y) => x.depart - y.depart);
}

/** Ground speed along the current heading: cruise plus the wind component. */
export function groundSpeed(flight, wind) {
  const along = flight.dir.x * wind.x + flight.dir.y * wind.y;
  return Math.max(CRUISE_SPEED * MIN_GROUND_SPEED_SHARE, CRUISE_SPEED + along * WIND_GROUND_EFFECT);
}

/** Final outcome for a landed or cancelled flight. */
export function outcomeOf(f) {
  if (f.state === 'cancelled') return 'Cancelled';
  if (f.arrivedAt - f.plannedArrival > DELAY_THRESHOLD_HOURS) return 'Delayed';
  return 'On Time';
}

function setDir(f) {
  const t = f.path[0];
  const d = Math.hypot(t.x - f.pos.x, t.y - f.pos.y);
  if (d > 1e-9) f.dir = { x: (t.x - f.pos.x) / d, y: (t.y - f.pos.y) / d };
}

/** Is the rest of the thread dry? (No grid yet, e.g. in tests: yes.) */
function clear(f, nav, airborne) {
  if (!nav) return true;
  f.navVersion = nav.version;
  const { i, j } = cellOf(f.pos);
  const ok = lineOfSight(nav.grid, f.pos, f.dest, airborne ? i + j * nav.grid.w : -1);
  if (!ok) f.cause = 'paint';
  return ok;
}

/**
 * Advance all flights by dt hours starting at `hour`. Mutates the flights.
 * @param nav  { grid, version } or null. The way ahead is re-checked whenever
 *             the version changes (the grid is refreshed every in-game minute).
 */
export function stepFlights(flights, hour, dt, wind, nav) {
  for (const f of flights) {
    const fresh = nav && f.navVersion !== nav.version;

    if (f.state === 'scheduled' && hour >= f.depart) {
      f.state = clear(f, nav, false) ? 'flying' : 'waiting';
      if (f.state === 'flying') f.departedAt = hour;
    } else if (f.state === 'waiting') {
      if (fresh && clear(f, nav, false)) {
        f.state = 'flying';
        f.departedAt = hour;
      } else {
        f.groundWait += dt;
        if (f.groundWait > MAX_GROUND_WAIT_HOURS) {
          f.state = 'cancelled';
          f.cancelledAt = hour;
          f.outcome = outcomeOf(f);
        }
      }
    } else if (f.state === 'flying' || f.state === 'holding') {
      if (fresh) f.state = clear(f, nav, true) ? 'flying' : 'holding';
      if (f.state === 'holding') f.holdTime += dt;
    }

    if (f.state === 'flying') move(f, groundSpeed(f, wind) * dt, hour + dt);
  }
}

function move(f, dist, endHour) {
  while (dist > 0 && f.path.length) {
    const t = f.path[0];
    const d = Math.hypot(t.x - f.pos.x, t.y - f.pos.y);
    if (d <= dist) {
      f.pos = { x: t.x, y: t.y };
      f.flown += d;
      dist -= d;
      f.path.shift();
      if (f.path.length) setDir(f);
    } else {
      f.pos = { x: f.pos.x + f.dir.x * dist, y: f.pos.y + f.dir.y * dist };
      f.flown += dist;
      dist = 0;
    }
  }
  if (!f.path.length) {
    f.state = 'arrived';
    f.arrivedAt = endHour;
    f.outcome = outcomeOf(f);
  }
}

/** At the end of the day, anything not landed is cancelled. */
export function closeDay(flights, hour) {
  for (const f of flights) {
    if (f.state !== 'arrived' && f.state !== 'cancelled') {
      f.state = 'cancelled';
      f.cancelledAt = hour;
      f.cause = f.cause || 'paint';
      f.outcome = 'Cancelled';
    }
  }
}

/** Count flights per outcome. */
export function tally(flights) {
  const t = Object.fromEntries(OUTCOMES.map((o) => [o, 0]));
  for (const f of flights) if (f.outcome) t[f.outcome]++;
  return t;
}
