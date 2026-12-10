
import { hash3, hashString, mulberry32 } from './rng.js';
import { OUTCOME_INK, POSTER_ROWS, POSTER_FULL_DISTORTION_MINUTES } from './config.js';

export const APOLOGIES = [
  'We apologise for the inconvenience. The weather was not available for comment.',
  'The sky has been informed of your complaint.',
  'Your patience has been noted and filed in triplicate.',
  'The delay was within normal limits for abnormal weather.',
  'We thank you for waiting. The waiting thanks you too.',
  'Paint takes the time it takes.',
  'Your flight was briefly a watercolour. We apologise.',
  'Refunds are available in the form of this poster.',
  'The pilot wishes it known that it was not their idea.',
  'Lost time cannot be returned, but it has been carefully recorded.',
  'We regret everything, in the order in which it occurred.',
  'Weather is banned now, this will not happen again.',
  'No passengers were harmed. There were no passengers.',
  'Delays are temporary. This poster is permanent.',
  'The forecast has fooled us.',
];

const pad = (n) => String(n).padStart(2, '0');

export function formatClock(h) {
  if (h == null) return '--:--';
  const m = Math.round(h * 60);
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

/** Minutes late (cancelled flights count as fully late). */
export function delayMinutes(f) {
  if (f.outcome === 'Cancelled') return POSTER_FULL_DISTORTION_MINUTES;
  return Math.max(0, Math.round((f.arrivedAt - f.plannedArrival) * 60));
}

/** 0 = clean type, 1 = fully torn. */
export function distortionOf(f) {
  return Math.min(1, delayMinutes(f) / POSTER_FULL_DISTORTION_MINUTES);
}

function outcomeLine(f) {
  const late = delayMinutes(f);
  switch (f.outcome) {
    case 'On Time': return 'Arrived as planned. We apologise for any disappointment.';
    case 'Delayed': return `Arrived ${late} minutes after it said it would.`;
    default: return f.departedAt == null
      ? `Did not leave ${f.from.name}. The paint was still wet.`
      : `Left ${f.from.name} and did not arrive. Its whereabouts are a matter for the weather.`;
  }
}

/**
 * Cut the rows into slices.
 * Each slice: { y0, y1 } (0..1 of the letter height), dx (share of type width),
 * stretch (vertical scale). Row 0 is one clean slice.
 */
function sliceRows(rand, k) {
  const rows = [];
  for (let r = 0; r < POSTER_ROWS; r++) {
    const rowK = k * (r / (POSTER_ROWS - 1));
    const cuts = 1 + Math.round(rowK * 9);
    const edges = [0, 1];
    for (let c = 1; c < cuts; c++) edges.push(0.05 + rand() * 0.9);
    edges.sort((a, b) => a - b);
    const slices = [];
    for (let s = 0; s < edges.length - 1; s++) {
      slices.push({
        y0: edges[s],
        y1: edges[s + 1],
        dx: (rand() - 0.5) * 2 * rowK * 0.16,
        stretch: 1 + rowK * rand() * 2.6,
      });
    }
    rows.push({ slices });
  }
  return rows;
}

/**
 * Everything printed on one slip.
 * @param seed      day seed number
 * @param seedText  day number as typed (printed in the footer)
 * @param f         a finished flight (arrived or cancelled), see flights.js
 * @param index     position in the day (0-based) and `count` flights in all
 */
export function posterSpec(seed, seedText, f, index, count) {
  const rand = mulberry32(hash3(seed, f.id, hashString(f.number)));
  const k = distortionOf(f);
  const late = delayMinutes(f);
  return {
    ink: OUTCOME_INK[f.outcome],
    word: f.to.name.toUpperCase(),
    outcome: f.outcome.toUpperCase(),
    number: f.number,
    route: `${f.from.code} → ${f.to.code}`,
    routeLong: `${f.from.name} to ${f.to.name}`,
    distortion: k,
    shear: 0,
    rows: sliceRows(rand, k),
    data: [
      ['Scheduled', `${formatClock(f.depart)} – ${formatClock(f.plannedArrival)}`],
      ['Actual', f.outcome === 'Cancelled' ? 'Cancelled' : `${formatClock(f.departedAt)} – ${formatClock(f.arrivedAt)}`],
      ['Delay', f.outcome === 'Cancelled' ? '—' : late ? `+${late} min` : 'None'],
      ['Flown', f.outcome === 'Cancelled' ? '—' : `${(f.flown * 100).toFixed(1)} cm of ${(f.distance * 100).toFixed(1)}`],
    ],
    note: outcomeLine(f),
    apology: APOLOGIES[Math.floor(rand() * APOLOGIES.length)],
    footer: `Day ${seedText} · Slip ${index + 1} of ${count}`,
    filename: `sorry-delayed-${seedText}-${f.number}.png`.replace(/[^\w.-]+/g, '-'),
  };
}
