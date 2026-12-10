
import * as THREE from 'three';
import {
  PIN_SCALE, PIN_THREAD_HEIGHT, THREAD_RADIUS, PLANE_LENGTH, PLANE_ALTITUDE, PLANE_STAND_OFF,
  BOARDING_HOURS, LINGER_HOURS, PAPER_W, PAPER_H, HOLD_RADIUS,
} from '../config.js';
import { toLocal } from '../sheet.js';
import { routeKey } from '../flights.js';
import { makePushpin, makePaperPlane } from './props.js';

const PIN_HOVER_LIFT = 0.003;
const TAKEOFF_SHARE = 0.12;

const threadMat = new THREE.MeshStandardMaterial({ color: '#a8232a', roughness: 0.65 });
const threadHoverMat = new THREE.MeshStandardMaterial({ color: '#e46a5c', roughness: 0.6 });

/** Metres on the sheet (flights.js, nav.js) -> paper-local x/z. */
function metresToLocal(p) {
  return { x: p.x - PAPER_W / 2, z: -(p.y - PAPER_H / 2) };
}

/** A thread lying on the paper: tied up on the pins, flat in between. */
function threadGeometry(a, b) {
  const lift = PIN_THREAD_HEIGHT;
  const flat = THREAD_RADIUS * 1.2;
  const p = (t, y) => new THREE.Vector3(a.x + (b.x - a.x) * t, y, a.z + (b.z - a.z) * t);
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const knee = Math.min(0.2, 0.012 / Math.max(len, 1e-6));
  const curve = new THREE.CatmullRomCurve3([p(0, lift), p(knee, flat), p(0.5, flat), p(1 - knee, flat), p(1, lift)]);
  return new THREE.TubeGeometry(curve, Math.max(24, Math.round(len * 300)), THREAD_RADIUS, 6, false);
}

export function createMapPieces(paper) {
  const root = new THREE.Group();
  paper.add(root);

  const pins = new Map();
  const threads = new Map();
  const planes = [];
  let loose = null;
  let hoverPinId = null;
  let hoverRouteKey = null;

  function setAirports(airports) {
    for (const { group } of pins.values()) root.remove(group);
    pins.clear();
    for (const a of airports) {
      const group = makePushpin(PIN_SCALE);
      const { x, z } = toLocal(a.u, a.v);
      group.position.set(x, 0, z);
      group.traverse((o) => { o.userData.airportId = a.id; });
      root.add(group);
      pins.set(a.id, { group, airport: a });
    }
  }

  function setRoutes(routes) {
    for (const mesh of threads.values()) { root.remove(mesh); mesh.geometry.dispose(); }
    threads.clear();
    for (const [a, b] of routes) {
      const A = pins.get(a), B = pins.get(b);
      if (!A || !B) continue;
      const mesh = new THREE.Mesh(threadGeometry(A.group.position, B.group.position), threadMat);
      mesh.castShadow = true;
      root.add(mesh);
      threads.set(routeKey(a, b), mesh);
    }
    hoverRouteKey = null;
  }

  function setLoose(fromId, toPoint) {
    if (loose) { root.remove(loose); loose.geometry.dispose(); loose = null; }
    const A = pins.get(fromId);
    if (!A || !toPoint) return;
    loose = new THREE.Mesh(threadGeometry(A.group.position, toPoint), threadMat);
    loose.castShadow = true;
    root.add(loose);
  }

  function setHoverPin(id) {
    if (id === hoverPinId) return;
    if (pins.has(hoverPinId)) pins.get(hoverPinId).group.position.y = 0;
    hoverPinId = id;
    if (pins.has(id)) pins.get(id).group.position.y = PIN_HOVER_LIFT;
  }

  function setHoverRoute(key) {
    if (key === hoverRouteKey) return;
    if (threads.has(hoverRouteKey)) threads.get(hoverRouteKey).material = threadMat;
    hoverRouteKey = key;
    if (threads.has(key)) threads.get(key).material = threadHoverMat;
  }

  function poolItem(pool, make) {
    return (i) => {
      while (pool.length <= i) { const m = make(); m.visible = false; root.add(m); pool.push(m); }
      return pool[i];
    };
  }
  const planeAt = poolItem(planes, () => makePaperPlane(PLANE_LENGTH));

  function park(m, p, dir, roll = 0) {
    const l = metresToLocal(p);
    m.position.set(l.x, 0.0004, l.z);
    m.rotation.set(0, Math.atan2(-dir.x, dir.y), roll);
  }

  /** Pose every plane for this hour. */
  function updatePlanes(flights, hour) {
    let n = 0;
    for (const f of flights) {
      const gate = { x: f.origin.x + f.heading.x * PLANE_STAND_OFF, y: f.origin.y + f.heading.y * PLANE_STAND_OFF };

      if ((f.state === 'scheduled' && hour >= f.depart - BOARDING_HOURS) || f.state === 'waiting') {
        park(planeAt(n++), gate, f.heading);
      } else if (f.state === 'cancelled') {
        park(planeAt(n++), gate, f.heading, 1.25);
      } else if (f.state === 'arrived' && hour < f.arrivedAt + LINGER_HOURS) {
        park(planeAt(n++), { x: f.dest.x - f.dir.x * PLANE_STAND_OFF, y: f.dest.y - f.dir.y * PLANE_STAND_OFF }, f.dir);
      } else if (f.state === 'flying' || f.state === 'holding') {
        const m = planeAt(n++);
        const fromStart = Math.hypot(f.pos.x - f.origin.x, f.pos.y - f.origin.y);
        const toEnd = Math.hypot(f.dest.x - f.pos.x, f.dest.y - f.pos.y);
        const ramp = Math.min(1, fromStart / (TAKEOFF_SHARE * f.distance), toEnd / (TAKEOFF_SHARE * f.distance));
        const y = PLANE_ALTITUDE * ramp * ramp * (3 - 2 * ramp);
        let p = f.pos;
        let dir = f.dir;
        let roll = Math.sin(hour * 30 + f.id) * 0.12 * ramp;
        if (f.state === 'holding') {
          const a = hour * 25 + f.id;
          p = { x: f.pos.x + Math.cos(a) * HOLD_RADIUS, y: f.pos.y + Math.sin(a) * HOLD_RADIUS };
          dir = { x: -Math.sin(a), y: Math.cos(a) };
          roll = -0.45;
        }
        const l = metresToLocal(p);
        m.position.set(l.x, y + 0.0004, l.z);
        m.rotation.set(0, Math.atan2(-dir.x, dir.y), roll);

      } else {
        continue;
      }
      planes[n - 1].visible = true;
    }
    for (let i = n; i < planes.length; i++) planes[i].visible = false;
  }

  return {
    setAirports, setRoutes, setLoose, setHoverPin, setHoverRoute,
    updatePlanes,
    pinObjects: () => [...pins.values()].map((p) => p.group),
  };
}
