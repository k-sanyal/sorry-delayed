# Sorry, Delayed: how it works

Notes for the presentation. Part 1 is the rule both versions share. Part 2 is the HTML/CSS prototype. Part 3 is the same rule in the JavaScript + Three.js version. Part 4 lists what Three.js adds.

- Prototype: `public/prototype/` (live at `<site>/prototype/`)
- Final game: `index.html` + `src/`

---

## 1. The core mechanic (both versions)

1. **Plan.** Cities are pins on a sheet of paper. You tie red thread between two pins: that is a route. The day can't start without at least one route.
2. **The day runs.** A clock goes from 06:00 to 20:00 and the light moves with it.
3. **Weather is paint.** Storms are watercolor blots on the paper.
4. **Wet paint grounds planes.** A plane only flies while its whole thread ahead is dry. Otherwise it waits at the gate (or holds in the air). Planes never go around weather.
5. **The hairdryer.** You dry the paint to clear the thread.
6. **The result.** Every flight ends as one of three outcomes, each printed as a poster slip:
   - On Time (blue)
   - Delayed (red)
   - Cancelled (black)

---

## 2. The prototype: HTML + CSS only, no JavaScript

The whole idea: **state lives in checkboxes, rules are CSS selectors, time is a CSS animation.**

### 2.1 State = hidden checkboxes

```html
<input class="state tie" type="checkbox" id="tie-1" />   <!-- route 1 tied? -->
<input class="state" type="checkbox" id="dry-1" />       <!-- storm 1 dried? -->
<input class="state" type="checkbox" id="play" />        <!-- day started? -->
```

Things you click are `<label for="...">`. Clicking a label toggles its checkbox, so no script is needed:

```html
<label for="tie-1" class="thread"></label>          <!-- the dashed line -->
<label for="dry-1" class="storm s1">…</label>        <!-- the paint blot -->
<label for="play" class="start">Start the day</label>
```

### 2.2 Rules = `:has()` selectors

`body:has(#x:checked)` means "if checkbox x is ticked anywhere on the page". Each game rule is one selector.

Tying a thread turns the dashed line red, puts a plane at the gate and promises a slip:

```css
body:has(#tie-1:checked) .r1 .thread::after { border-top: 2px solid var(--thread); }
body:has(#tie-1:checked) .r1 .plane { display: block; }
body:has(#tie-1:checked) .slip-1   { display: block; }
```

No thread, no day:

```css
body:not(:has(.tie:checked)) .start { opacity: .35; pointer-events: none; }
```

The hairdryer dries a storm:

```css
body:has(#dry-1:checked) .s1 { opacity: 0; filter: blur(8px); }
```

### 2.3 Time = paused animations

Everything that moves in time has the class `.day`. It stays paused until the day starts:

```css
.day { animation-play-state: paused; }
body:has(#play:checked) .day { animation-play-state: running; }
```

- **The clock:** a CSS animation of an integer from 6 to 20 (`@property --hour`), printed with a CSS counter.
- **The light:** a stripe pattern for the window blinds, sliding across the page, with a tint that goes white → gold → dusk.

### 2.4 The core rule in one selector

A plane's flight is an animation from one pin to the other. **While the storm on its thread is wet, that animation is paused:**

```css
body:has(#play:checked):has(#dry-1:not(:checked)) .r1-move {
  animation-play-state: paused;
}
```

This works because of a detail of CSS: a paused animation does not count down its `animation-delay` either. So the plane, and the "landed" slip that shares the class `.r1-move`, are late by exactly as long as the paint stayed wet.

### 2.5 Outcomes without JavaScript

Each slip has three stacked faces:

- **Black "Cancelled"** is underneath and always there.
- **"Landed"** fades in after `departure + flight time`. It pauses with the plane, so it appears exactly when the plane lands. If the plane never lands, black stays on top: **Cancelled**.
- **Inside "Landed", blue "On time" and red "Delayed".** The red face has its own small clock that runs **only while the plane is grounded by wet paint**. After 1.5 s of waiting it turns on: **Delayed**.

At 20:00 the board fades in (`animation-delay: var(--day)`). The city name is cut into two slices with `::before` and `::after`. The slices are pushed apart more for Delayed, and most for Cancelled.

### 2.6 Limits of the prototype (why JavaScript came next)

- Routes are pre-drawn. CSS can't do "click a pin, then another".
- Storms are fixed in place; there's no new weather each day.
- "Wet" is a yes/no per storm, not real paint on the paper.
- There's no randomness, no saving and no downloads.

---

## 3. The final version: the same rule in JavaScript + Three.js

### 3.1 One seed makes the whole day: `src/rng.js`, `src/rules.js`, `src/airports.js`

- The day number in the URL (`?seed=20261209`) is hashed into a seeded random generator (mulberry32). `Math.random()` is never used, so the same seed always gives the same day.
- **Airports** (`generateAirports`): 6–9 towns from a fixed list of 10, placed by "dart throwing". Random points are rejected if they land too close to an existing pin.
- **Storms** (`stormsForDay`): 4–7 storm cells, each with a start time, a length, a position, a colour and a drift with the wind.
- **Wind** (`windAt`): a direction and strength for the day.

### 3.2 Routes: `src/ui/routeEditor.js`

- Clicking projects every pin to the screen. The pin nearest the mouse is picked.
- The first click selects a pin. The second click ties a route between the two.
- Routes are saved per seed in `localStorage` (`src/share.js`).
- `buildSchedule` (`src/flights.js`) makes 3 flights per route, at 07, 11 and 15 h, alternating direction.

### 3.3 The day loop: `src/main.js`

- Every frame, the in-game hour advances: 180 real seconds = 06:00 → 20:00, times the 1x/2x/4x speed.
- `advanceSim()` then runs fixed **simulation steps** (600 per in-game hour) until the simulation catches up with the clock. Each step:
  1. Drops the storm paint due in this step into the watercolor (`dropsBetween` → `sim.splat`).
  2. If the mouse is held on the paper, blows dry at that point (`sim.dry`).
  3. Every 10 steps (one in-game minute), takes a **wetness snapshot**.
  4. Runs the watercolor one step (`sim.step(wind)`).
- Then the snapshots are read back once, and the flights are stepped with them.

### 3.4 Weather as paint: a GPU simulation (`src/sim/watercolor.js`, `src/sim/shaders.js`)

- The paper is a 512 × 362 grid of pixels in two textures, computed by fragment shaders:
  - A: **water** in the red channel, plus **floating pigment** in the other three.
  - B: **pigment that has dried into the paper**.
- Each step, for every pixel:
  - **Flow:** water spreads to wet neighbours, faster on rough paper grain. Wet paint is pushed by the wind, pigment is pulled toward the edges (dark watercolor rims), and water evaporates.
  - **Deposit:** as water thins out, floating pigment settles into the paper.
- **Dry pass** (the hairdryer): removes water and lifts pigment inside a soft circle around the cursor.
- The paint texture is then drawn on the paper material in the 3D scene (`src/scene/paperPaint.js`).

### 3.5 From paint to "wet thread": `src/nav.js`

- A wetness shader shrinks the water texture to a **64 × 45 grid**, one cell about 6.5 mm.
- That grid is copied from the GPU to JavaScript once per frame, with all of the frame's snapshots packed into one texture. Reading back one at a time was too slow.
- Each cell becomes `FREE` or `WET`, using a threshold on water.
- `lineOfSight(grid, a, b)` walks along a straight line in half-cell steps and answers one question: **is every cell between a and b dry?**

### 3.6 Flights: a small state machine (`src/flights.js`, `stepFlights`)

```
scheduled ──(departure time)──▶ flying ⇄ holding ──▶ arrived
     │                            (in the air)
     └──(thread ahead wet)──▶ waiting ──(over 1.5 h)──▶ cancelled
                             (at the gate)
```

- At departure time: if `lineOfSight(position → destination)` is dry, the plane **flies**. Otherwise it **waits**.
- A waiting plane checks again every in-game minute. After 1.5 h at the gate it is **cancelled**.
- In the air: if paint appears ahead, the plane **holds** (circles in place) until it's dry. Rain on the plane's own cell is ignored; only paint ahead stops it.
- Speed = cruise speed + the wind's component along the thread.
- **Outcome:**
  - On Time, if it arrives at most 15 minutes after the planned arrival.
  - Delayed, if it arrives later than that.
  - Cancelled, if it waited too long or hadn't landed by 20:00 (`closeDay`).

### 3.7 The hairdryer: `src/ui/hairdryer.js`

- Holding the mouse on the paper raycasts from the camera to the paper. The hit point becomes a paper coordinate, which goes to `sim.dry(u, v)` on every step.
- **Heat** rises while blowing (full in 5 s) and falls when idle (7 s).
- At full heat it **overheats** and stops until it cools to 35%. The gauge on the left shows this.
- The 3D model moves to hover over the point and aims its nozzle there with `lookAt`.

### 3.8 Posters: `src/posters.js` + `src/posterCanvas.js`

- `posterSpec(...)` turns a finished flight into plain data:
  - the colour by outcome
  - the city name
  - **distortion** = minutes late / 120 (Cancelled = 1)
  - where to cut the name into slices
  - an apology line
- `drawPoster(spec, width)` draws that data on a `<canvas>`. Each slice of the name is shifted and stretched according to the distortion.
- The same function makes the board texture (480 px), the viewer (1000 px) and the PNG download (1600 px).

### 3.9 Prototype → final, side by side

| Idea | HTML/CSS prototype | JS + Three.js |
|---|---|---|
| State | hidden checkboxes | JS variables (`routes`, `flights`, `hour`) |
| A rule | a `:has()` selector | an `if` in `stepFlights` |
| Time | one paused/running CSS animation | `requestAnimationFrame` loop + fixed sim steps |
| Weather | 3 fixed blots | seeded storms in a GPU paint simulation |
| "Is the thread wet?" | "is this storm's box unticked?" | `lineOfSight` over a 64 × 45 wetness grid |
| Hairdryer | click = dry instantly | hold to blow; heat, overheat, cooldown |
| Delay | animation delay pauses with the plane | real arrival vs planned arrival |
| Poster | two CSS slices of the name | canvas slices, distortion grows with the delay |

---

## 4. What Three.js adds (short)

- **A real 3D desk.** The renderer, camera, shadows and environment lighting are in `src/scene/stage.js`. The desk, mat, paper, cork board, spool, stamp and ink pad are built in code (`src/scene/props.js`), with textures drawn on canvases (`src/scene/textures.js`).
- **Models from files.** The hairdryer, organizer and pins are `.glb` models loaded with `GLTFLoader`, then scaled and oriented in code (`src/scene/models.js`).
- **Light as the clock.** A directional sun moves and changes colour with the hour: white morning, golden afternoon, dusk. It shines through window blinds, so slat shadows sweep across the desk (`src/scene/sun.js`).
- **Paint on the paper.** The watercolor simulation runs in shaders on the GPU, and its texture is mixed into the paper's material.
- **Thread and planes.** Threads are thin tubes between pin tops. The paper planes are a few triangles that sit at the gate, fly, circle while holding, or tip over when cancelled (`src/scene/mapPieces.js`).
- **Camera.** Three views (desk, map, board) with eased moves and a slight parallax that follows the mouse (`src/scene/cameraRig.js`).
- **Raycasting.** Turns mouse positions into pins, threads, paper points for the hairdryer, and slips on the board.
- **Slips on the board.** Each poster canvas becomes a texture on a plane, pinned to the cork with a staggered drop animation (`src/scene/slips.js`).
