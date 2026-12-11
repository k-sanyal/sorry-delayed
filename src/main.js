
import './style.css';
import {
  DAY_START_HOUR, DAY_END_HOUR, DAY_LENGTH_SECONDS, SIM_STEPS_PER_HOUR, SIM_MAX_STEPS_PER_FRAME,
  NAV_READ_INTERVAL_STEPS, WET_BLOCK_THRESHOLD, POSTER_TEXTURE_PX, POSTER_EXPORT_PX,
} from './config.js';
import { Raycaster, Vector2 } from 'three';
import { createStage } from './scene/stage.js';
import { createSun } from './scene/sun.js';
import { buildProps, PAPER_GRAIN_REPEAT, setPinModel } from './scene/props.js';
import { createCameraRig } from './scene/cameraRig.js';
import { applyWatercolor } from './scene/paperPaint.js';
import { createMapPieces } from './scene/mapPieces.js';
import { createWatercolor } from './sim/watercolor.js';
import {
  windAt, describeWind, stormsForDay, dropsBetween,
} from './rules.js';
import { createGrid, FREE, WET } from './nav.js';
import { generateAirports } from './airports.js';
import { buildSchedule, stepFlights, routeKey, closeDay, tally } from './flights.js';
import { readSeedText, writeSeedText, seedFromText, randomSeedText, loadRoutes, saveRoutes } from './share.js';
import { createRouteEditor } from './ui/routeEditor.js';
import { createHairdryer } from './ui/hairdryer.js';
import { posterSpec } from './posters.js';
import { drawPoster, loadPosterFont, downloadPoster } from './posterCanvas.js';
import { createSlips } from './scene/slips.js';
import { useHairdryerModel, useOrganizerModel, loadPinTemplate } from './scene/models.js';
import { createSound } from './sound.js';

const $ = (id) => document.getElementById(id);
const canvas = $('scene');
const seedForm = $('seed-form');
const seedInput = $('seed-input');
const playBtn = $('play');
const daylineFill = $('dayline-fill');
const dayline = $('dayline');
const clockOut = $('clock');
const statusOut = $('status');
const toast = $('toast');
const intro = document.querySelector('.intro');
const viewBtns = [...document.querySelectorAll('.view-btn[data-view]')];
const speedBtns = [...document.querySelectorAll('.speed-btn')];

const { renderer, scene, camera } = createStage(canvas);
const sun = createSun(scene);
const props = buildProps(scene);
const rig = createCameraRig(camera);
const sim = createWatercolor(renderer, props.grainTexture, PAPER_GRAIN_REPEAT);
const paint = applyWatercolor(props.paperMaterial, sim, props.grainTexture, props.grainTexture.repeat);
const pieces = createMapPieces(props.paper);
const slips = createSlips(props.board, props.placeholders);
useHairdryerModel(props.hairdryer);
useOrganizerModel(props.organizer);
loadPinTemplate().then((t) => { if (t) setPinModel(t); });
const dryer = createHairdryer({ canvas, camera, paper: props.paper, prop: props.hairdryer, isLive: () => playing });
const dryerBox = $('dryer');
const dryerHeat = $('dryer-heat');
const dryerState = $('dryer-state');
const slipDialog = $('slip-view');
const slipFrame = $('slip-frame');
const slipCount = $('slip-count');

const STEP_HOURS = 1 / SIM_STEPS_PER_HOUR;
const HOURS_PER_SECOND = (DAY_END_HOUR - DAY_START_HOUR) / DAY_LENGTH_SECONDS;

let seedText = '';
let seed = 0;
let storms = [];
let airports = [];
let routes = [];
let flights = [];
let hour = DAY_START_HOUR;
let playing = false;
let speed = 1;
let simStep = 0;
let dayClosed = false;
let slipSpecs = [];
let slipSeedText = '';
let slipIndex = 0;

const nav = { grid: createGrid(), version: 0 };

function formatHour(h) {
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/** Routes may only be filed before the day starts. */
const canEdit = () => !playing && hour <= DAY_START_HOUR + 1e-6;

function openDay(text) {
  seedText = text.trim().slice(0, 32) || randomSeedText();
  seed = seedFromText(seedText);
  seedInput.value = seedText;
  writeSeedText(seedText);
  storms = stormsForDay(seed);
  airports = generateAirports(seed);
  props.setMapLabels(airports);
  pieces.setAirports(airports);
  if (seedText !== slipSeedText) clearSlips();

  const seen = new Set();
  routes = loadRoutes(seedText).filter(([a, b]) => {
    const ok = a !== b && airports[a] && airports[b] && !seen.has(routeKey(a, b));
    seen.add(routeKey(a, b));
    return ok;
  });

  setPlaying(false);
  setHour(DAY_START_HOUR);
  resetDay();
  routesChanged(false);
}

/** Back to a clean sheet at 06:00 state (paint and flights). */
function resetDay() {
  sim.reset();
  simStep = 0;
  nav.grid.cells.fill(FREE);
  nav.version = 0;
  dayClosed = false;
  flights = buildSchedule(seed, airports, routes);
}

function routesChanged(save = true) {
  if (save) saveRoutes(seedText, routes);
  pieces.setRoutes(routes);
  flights = buildSchedule(seed, airports, routes);
  props.setBulletin(seedText, [
    ['Wind', describeWind(windAt(seed, 9))],
    ['Storm cells', `${storms.length} expected`],
    ['First rain', formatHour(storms[0].start)],
    ['Hairdryer', '1 unit, on the desk'],
    ['Departures', flights.length ? `${flights.length} scheduled` : 'none filed'],
  ]);
  updateStatus();
}

function updateStatus() {
  if (canEdit()) {
    statusOut.textContent = routes.length
      ? `${routes.length} route${routes.length > 1 ? 's' : ''} filed · ${flights.length} departures`
      : 'Click a pin, then another, to tie a route';
    return;
  }
  if (!flights.length) { statusOut.textContent = 'No flights filed today'; return; }
  if (dayClosed) {
    const t = tally(flights);
    statusOut.textContent = `On time ${t['On Time']} · Delayed ${t.Delayed} · Cancelled ${t.Cancelled}`;
    return;
  }
  statusOut.textContent = '';
}

function setHour(h) {
  hour = Math.min(DAY_END_HOUR, Math.max(DAY_START_HOUR, h));
  if (DAY_START_HOUR + simStep * STEP_HOURS > hour + STEP_HOURS) resetDay();
  sun.setHour(hour);
  const share = (hour - DAY_START_HOUR) / (DAY_END_HOUR - DAY_START_HOUR);
  daylineFill.style.transform = `scaleX(${share.toFixed(4)})`;
  dayline.setAttribute('aria-valuenow', hour.toFixed(2));
  clockOut.textContent = formatHour(hour);
}

function setPlaying(on) {
  playing = on && hour < DAY_END_HOUR;
  playBtn.textContent = playing ? 'Pause' : hour >= DAY_END_HOUR ? 'Again' : 'Play';
  playBtn.setAttribute('aria-label', playing ? 'Pause the day' : 'Play the day');
  intro.classList.toggle('is-hidden', !canEdit() || rig.view !== 'desk');
  if (playing) editor.cancel();
}

function setSpeed(s) {
  speed = s;
  speedBtns.forEach((b) => b.classList.toggle('is-active', Number(b.dataset.speed) === s));
}

function setView(name) {
  rig.setView(name);
  viewBtns.forEach((b) => b.classList.toggle('is-active', b.dataset.view === name));
  setPlaying(playing);
}

let toastTimer = 0;
function say(text) {
  toast.textContent = text;
  toast.classList.add('is-shown');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('is-shown'), 3200);
}

/** Run fixed steps (paint + flights) until the sim reaches the clock. */
function advanceSim() {
  const target = Math.floor((hour - DAY_START_HOUR) * SIM_STEPS_PER_HOUR);
  const steps = [];
  const live = playing ? dryer.target : null;
  while (simStep + steps.length < target && steps.length < SIM_MAX_STEPS_PER_FRAME) {
    const s = simStep + steps.length;
    const h0 = DAY_START_HOUR + s * STEP_HOURS;
    const wind = windAt(seed, h0);
    for (const drop of dropsBetween(seed, storms, h0, h0 + STEP_HOURS)) sim.splat(drop);
    if (live) sim.dry(live.u, live.v);
    const slot = s % NAV_READ_INTERVAL_STEPS === 0 ? sim.snapshotWetness() : -1;
    sim.step(wind);
    steps.push({ h0, wind, slot });
  }
  if (steps.length) {
    const wetness = sim.readSnapshots();
    for (const { h0, wind, slot } of steps) {
      if (slot >= 0) refreshObstacles(h0, (k) => wetness(slot, k));
      stepFlights(flights, h0, STEP_HOURS, wind, nav);
    }
  }
  const n = steps.length;
  simStep += n;
  if (n) paint.sync();
}

/** Rebuild the nav grid from a wetness snapshot. */
function refreshObstacles(h, water) {
  const cells = nav.grid.cells;
  for (let k = 0; k < cells.length; k++) cells[k] = water(k) > WET_BLOCK_THRESHOLD ? WET : FREE;
  nav.version++;
}

/** Once the sim reaches 20:00: cancel what didn't land and report the day. */
function finishDay() {
  closeDay(flights, DAY_END_HOUR);
  dayClosed = true;
  if (!flights.length) return;
  const t = tally(flights);
  say(`The day is closed. On time ${t['On Time']}, delayed ${t.Delayed}, cancelled ${t.Cancelled}. The slips are on the board.`);
  printSlips();
}

const sound = createSound($('mute'));

function updateDryerMeter() {
  dryerBox.hidden = canEdit() || hour >= DAY_END_HOUR;
  dryerHeat.style.transform = `scaleX(${dryer.heat.toFixed(3)})`;
  dryerBox.classList.toggle('is-hot', dryer.overheated);
  dryerBox.classList.toggle('is-blowing', !!dryer.target);
  const label = dryer.overheated ? `Cooling ${Math.ceil(dryer.coolSeconds)} s` : dryer.target ? 'Blowing' : 'Ready';
  if (dryerState.textContent !== label) dryerState.textContent = label;
}

/** One slip per finished flight, pinned to the board; then look at the board. */
async function printSlips() {
  const day = seedText;
  const done = flights.filter((f) => f.outcome);
  const specs = done.map((f, i) => posterSpec(seed, day, f, i, done.length));
  await loadPosterFont();
  if (day !== seedText) return;
  slipSpecs = specs;
  slipSeedText = day;
  slips.setSlips(specs.map((s) => drawPoster(s, POSTER_TEXTURE_PX)));
  setView('board');
}

function clearSlips() {
  slipSpecs = [];
  slipSeedText = '';
  slips.clear();
  if (slipDialog.open) slipDialog.close();
}

/** Open (or move) the slip viewer, drawn large. */
function showSlip(i) {
  if (!slipSpecs.length) return;
  slipIndex = (i + slipSpecs.length) % slipSpecs.length;
  const spec = slipSpecs[slipIndex];
  const cv = drawPoster(spec, 1000);
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', `${spec.outcome} slip for flight ${spec.number}, ${spec.routeLong}. ${spec.note} ${spec.apology}`);
  slipFrame.replaceChildren(cv);
  slipCount.textContent = `${slipIndex + 1} / ${slipSpecs.length}`;
  if (!slipDialog.open) slipDialog.showModal();
}

$('slip-prev').addEventListener('click', () => showSlip(slipIndex - 1));
$('slip-next').addEventListener('click', () => showSlip(slipIndex + 1));
$('slip-close').addEventListener('click', () => slipDialog.close());
$('slip-download').addEventListener('click', () => downloadPoster(slipSpecs[slipIndex], POSTER_EXPORT_PX));
slipDialog.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowLeft') showSlip(slipIndex - 1);
  else if (e.key === 'ArrowRight') showSlip(slipIndex + 1);
});
slipDialog.addEventListener('click', (e) => { if (e.target === slipDialog) slipDialog.close(); });

const raycaster = new Raycaster();
const ndc = new Vector2();
function slipAt(e) {
  if (rig.view !== 'board' || !slips.count) return -1;
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  return slips.pick(raycaster);
}
canvas.addEventListener('pointermove', (e) => {
  if (rig.view !== 'board') { slips.setHover(-1); return; }
  const i = slipAt(e);
  slips.setHover(i);
  canvas.style.cursor = i >= 0 ? 'pointer' : '';
});
canvas.addEventListener('click', (e) => {
  const i = slipAt(e);
  if (i >= 0) showSlip(i);
});

const editor = createRouteEditor({
  canvas,
  camera,
  paper: props.paper,
  pieces,
  getState: () => ({ airports, routes }),
  canEdit,
  onAdd(a, b) {
    if (routes.some(([x, y]) => routeKey(x, y) === routeKey(a, b))) {
      say(`${airports[a].name} and ${airports[b].name} are already tied.`);
      return;
    }
    routes.push([a, b]);
    routesChanged();
    say(`Route filed: ${airports[a].name} to ${airports[b].name}.`);
  },
  onRemove(key) {
    routes = routes.filter(([x, y]) => routeKey(x, y) !== key);
    routesChanged();
    say('Route withdrawn. The thread has been returned to stores.');
  },
  onLocked() {
    if (playing) return;
    say('Routes are filed for the day. They can be revised once the day is over.');
  },
});

seedForm.addEventListener('submit', (e) => {
  e.preventDefault();
  openDay(seedInput.value);
  seedInput.blur();
});
$('new-day').addEventListener('click', () => openDay(randomSeedText()));
playBtn.addEventListener('click', () => {
  if (!playing && canEdit() && !routes.length) {
    say('No routes filed. Connect two cities with thread before the day can start.');
    return;
  }
  if (hour >= DAY_END_HOUR) {
    setHour(DAY_START_HOUR);
    setPlaying(false);
    updateStatus();
    return;
  }
  setPlaying(!playing);
});
speedBtns.forEach((b) => b.addEventListener('click', () => setSpeed(Number(b.dataset.speed))));

viewBtns.forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

window.addEventListener('keydown', (e) => {
  if (slipDialog.open) return;
  if (e.target.tagName === 'INPUT' && e.target.type === 'text') return;
  if (e.key === '1') setView('desk');
  else if (e.key === '2') setView('map');
  else if (e.key === '3') setView('board');
  else if (e.key === ' ') {
    e.preventDefault();
    playBtn.click();
  }
});

let last = performance.now();
let statusTime = last;

function tick(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  if (playing) {
    setHour(hour + dt * speed * HOURS_PER_SECOND);
    if (hour >= DAY_END_HOUR) setPlaying(false);
  }
  dryer.update(dt);
  updateDryerMeter();
  sound.update(dt, !!dryer.target);
  advanceSim();
  const caughtUp = simStep >= Math.floor((DAY_END_HOUR - DAY_START_HOUR) * SIM_STEPS_PER_HOUR);
  if (hour >= DAY_END_HOUR && caughtUp && !dayClosed) finishDay();
  pieces.updatePlanes(flights, hour);
  slips.update(dt);
  rig.update(dt);
  renderer.render(scene, camera);

  if (now - statusTime >= 500) {
    statusTime = now;
    updateStatus();
  }
  requestAnimationFrame(tick);
}

openDay(readSeedText());
requestAnimationFrame(tick);
