# Sorry, Delayed: project context

Working title: **Sorry, Delayed**. Other name ideas: Weather Permitting, Subject to Change, Please Hold, Gate Closed, Pending Departure.

Read this whole file before writing code. Build in the phases at the bottom, one phase at a time, and show me the result in the browser between phases.

> Direction changed on 2026-12-09 from a pixel-art tile map to a 3D desk scene ("direction A"). The old pixel version is gone; do not bring it back.

## What this is

A calm, sunlit 3D desk in the browser (Three.js). On a cutting mat lies a sheet of watercolor paper: the map. You plan flights on it, then play the day.

- Every day is generated from a seed number: airports, weather, wind.
- **The light is the clock.** Sunlight comes through window blinds. As the in-game day passes, the shadows sweep across the desk and the light shifts from morning white to golden to dusk.
- **The weather is painted.** Storms are watercolor pigment that blooms on the map paper and drifts with the wind (a GPU watercolor simulation). The map paper is warm, between white paper and kraft.
- **The routes are thread.** Airports are red map pushpins. Click one pin, then another, and a red thread stretches between them. Small folded paper planes ride the threads.
- **Wet paint grounds planes.** A plane only flies while its whole thread ahead is dry. Otherwise it waits at the gate, or circles in the air, until the paint dries. Held at the gate too long, it is cancelled. Planes never go around weather.
- **The hairdryer.** During the day you pick up the hairdryer from the desk (hold the mouse on the paper) and blow the paint off the paper, water and pigment, to clear threads. Its power was cut by 60% on 2026-12-11, so one charge (a few seconds of blowing) clears a smaller patch; then it overheats and must cool down. A large gauge on the left shows its heat.
- **The payoff is a poster per flight.** At the end of the day every flight prints a generative typographic slip: the city name sliced and stretched in proportion to its delay, with a short polite apology in small print. The slips are pinned to the cork board behind the desk and can be downloaded as PNGs.

It is a sandbox toy, not a management game. **No money, no fleet, no upgrades, no score race.** Failing should be funny, not punishing. The loop: try a new seed or a better plan, and collect the posters.

One-line pitch: a quiet sunlit desk where the weather is watercolor, the routes are thread, and every delay becomes a poster.

## References (what to take from each)

- **Oryzo** (screenshot in `references/`): a photographic 3D desk with sunlight through a window, tactile objects, and a straight-faced absurd tone. Take the lighting, the calm, the object quality, and the dry humour. Do not copy its scene, objects, layout or copy.
- **Paint but…** (paintbut.netlify.app): a live watercolor simulation where pigments bleed, mix while wet, and dry with dark edges on grainy paper. Take the simulation-as-material idea for the weather.
- **Shutdown Gallery, Programming Posters** (shutdown.gallery): generative kinetic typography in one bold colour plus white, shown in a calm 3D room. Take the poster language for the delay slips.

## Course context

- University web development course final project (Sogang University, Art & Technology program). The brief: any front-end web project, ideally interesting or experimental.
- The plan may change a little while it progresses, but not dramatically. **Do not change the core concept without asking me.**
- Front-end only. No backend, no database, no accounts. It must run as a static site (GitHub Pages or Netlify).
- Deadline: not set yet.

## How to work with me

- Plain, direct, concise. No flowery language.
- Work in small steps and let me look at each one in the browser. I like iterating by hand.
- For small choices, pick a sensible default and tell me in one line. For the open decisions at the bottom, ask me first.
- Keep the code simple and readable, because this is a university project. Use named constants. No `//` comments in the code (removed on 2026-12-11 at my request; `/** */` summaries above functions stay). Explanations of the code live in `PRESENTATION.md`; update it when the mechanics change.
- Do not add dependencies without asking. Approved: `three` (including its bundled `three/addons`), `vite`.

## Core design

### The scene

- Units are metres. The desk is about 1.8 x 1.0 m, the cutting mat about 60 x 45 cm, the map paper is A3 (42 x 29.7 cm).
- Objects on the desk relate to the theme: a spool of red thread, a rubber stamp and ink pad, a desk organizer, a hairdryer, paper planes. Behind the desk is a cork board for the bulletin and the slips.
- The map paper has a pencil grid of 3 cm blocks, each labelled in small capitals: columns A, B, C… from the left, rows 1, 2, 3… from the far edge.
- Camera: a high three-quarter view of the desk, with slight parallax that follows the mouse. A second view looks up at the cork board. Moves between views are eased and respect `prefers-reduced-motion`.
- Models start procedural (built in code). They can later be replaced by my own Blender models exported as glTF binary (`.glb`), with baked lighting. In use (2026-12-11): `public/models/hairdryer.glb` (80s hair dryer), `organizer.glb` (desk organizer, replaces the cup of brushes) and `pin.glb` (every pushpin). Each loads in the background; there are no procedural fallbacks any more (removed 2026-12-11). Textures were shrunk to JPEG (models 17.5 MB → 6.7 MB). The desk top uses `public/textures/desk-wood.jpg` when present. See `src/scene/models.js`.

### The day

- A day runs from 06:00 to 20:00 in-game. Real-time length is one constant (default: 180 seconds). Controls: play/pause, 1x, 2x, 4x. No restart mid-day; at 20:00 "Again" returns to 06:00 for planning. The day cannot start until at least one route is tied. No flight counters on screen during the day. Time only runs forward: no scrubbing or rewinding (a read-only line shows the day's progress).
- Sun direction, colour and intensity are a pure function of the time of day.
- Each route flies a few departures per day (default: 3).

### Daily rules (seeded)

All rules come from the seed plus the time of day, as pure functions. **Never use `Math.random()` in generation or rules**; use the seeded RNG in `rng.js`.

- **Airports:** 6 to 10 pushpins on the paper, placed by seeded hash with a minimum spacing, named from a fixed list of 10 towns (`TOWNS` in `src/airports.js`).
- **Storms:** seeded pigment drops into the watercolor simulation at set times, carried by the day's wind. `STORM_FREQUENCY` (1.2) scales how many storms a day has.
- **Wind:** a direction and strength for the day. It drifts the paint and changes ground speed.
- **Morning bulletin:** a typed note on the cork board, in a strict bureaucratic voice: wind, storm cells, first rain, departures, equipment.

### Flights

- Routes are thread between pins. Planes follow the thread in a straight line. Wetness comes from a coarse grid (64 x 45 cells) read back from the simulation every in-game minute; if any cell along the rest of the thread is wet, the plane waits (on the ground) or holds (in the air). After a maximum ground wait it is cancelled; anything not landed at 20:00 is cancelled.
- Planned time is distance divided by cruise speed; ground speed is adjusted by the wind component.
- Outcomes: **On Time, Delayed, Cancelled.** All thresholds are named constants in `config.js`.

### Poster slips

- One poster per flight at the end of the day: one bold ink colour plus paper white, the destination name in kinetic, sliced typography whose distortion grows with the delay, the flight data, and a polite apology from a pool of about 20 lines. Tone example: "We apologise for the inconvenience. The weather was not available for comment."
- Pinned to the cork board; downloadable as PNG.

## Visual direction

- Calm, premium, photographic. Warm sunlight, soft shadows, real materials (wood, cork, paper grain, brass, ceramic).
- The interface is minimal: small uppercase sans-serif labels over the scene, no heavy panels. The scene is the hero.
- Tone in copy: dry, polite, slightly absurd.
- **Do not copy assets, models, textures or UI art from any site or game.** All art is original or generated in code.

## Tech spec

- **Stack:** Vite, vanilla JavaScript (ES modules), Three.js. No React, no map libraries.
- **Structure:**

```
src/
  main.js            // boot, loop, UI wiring
  config.js          // all constants and thresholds
  rng.js             // seeded RNG (mulberry32) and hashes
  noise.js           // value noise and fBm
  share.js           // ?seed= URL and localStorage
  scene/
    stage.js         // renderer, camera, environment, resize
    sun.js           // sunlight through blinds, time of day
    textures.js      // procedural canvas textures
    props.js         // desk objects
    cameraRig.js     // views, easing, parallax
  sim/               // watercolor simulation (phase 2)
  ui/                // overlay UI
test/                // node:test, pure functions only
```

- **Seed and sharing:** the seed lives in the URL (`?seed=1234`). Save routes per seed in `localStorage` (wrap in try/catch).
- **Performance:** aim for 60 fps on a normal laptop. Cap pixel ratio at 2.
- **Testing:** keep generation and rules as pure functions and test them with `node --test`.
- **Accessibility:** real `<button>` elements, keyboard controls, readable contrast, `prefers-reduced-motion`.
- **Sound (stretch):** Web Audio. Muted until the user interacts, with a mute toggle.

## Prototype and presentation

- `public/prototype/`: a pure HTML + CSS version of the core mechanic (no JavaScript), presented as the initial prototype. State in hidden checkboxes, rules as `:has()` selectors, time as paused/running CSS animations. Served at `/prototype/`.
- `PRESENTATION.md`: code explanations for both versions.

## Deploy

GitHub Pages via `.github/workflows/deploy.yml` (builds with Vite on every push to `main`). `vite.config.js` uses `base: './'`, so it works from the repository sub-path.

## Phases

1. Desk scene: procedural desk and props, sunlight through blinds, camera views and parallax, minimal UI, seed in the URL.
2. Watercolor weather: GPU simulation on the map paper (water, pigment, drying, paper grain), seeded storms and wind.
3. Airports as pins, routes as thread, paper planes, the day clock driving the light.
4. Planes blocked by wet paint, outcomes. (Revised 2026-12-11: no closures, no rerouting; the hairdryer added.)
5. Poster slips: generative typography, pinned to the board, PNG download, end-of-day view.
6. Polish: sound, share link, saved routes, responsive layout, tests.

**MVP = phases 1 to 5.** If time runs short, cut in this order: sound, responsive layout, extra camera moves, poster animation. Never cut the core loop.

## Open decisions (ask me before locking in)

- Procedural models or my own Blender models.
- Real-time length of a day, and departures per route.
- Final name, and the interface font.

Decided:

- Poster ink: one ink per outcome. On Time ultramarine `#3b2fd1`, Delayed vermilion `#d9462b`, Cancelled black `#1c1a17`.
- Gameplay (2026-12-11): the hairdryer version. No closed airspace, no rerouting. Map paper `#e6d3ae`.
- The user may redesign the posters by hand later, and add another function to the cork board (not specified yet).
- Poster type: Inter Tight Black (900), stretched by scaling canvas slices.
- The deadline.

## Do not

- Add money, fleets, upgrades, or scoring.
- Add a backend or accounts.
- Use a map library or a heavy UI framework.
- Copy any site's or game's assets, models or UI art.
- Change the core concept without asking me.
