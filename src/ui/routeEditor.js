
import * as THREE from 'three';
import { ROUTE_PICK_DISTANCE, PIN_SCALE } from '../config.js';
import { localToSheet, toMetres, distanceToSegment } from '../sheet.js';
import { routeKey } from '../flights.js';

const PIN_PICK_PX = 18;
const PIN_HEAD_HEIGHT = 0.011 * PIN_SCALE;

export function createRouteEditor({ canvas, camera, paper, pieces, getState, canEdit, onAdd, onRemove, onLocked }) {
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const tmp = new THREE.Vector3();
  let fromId = null;
  let hoverPin = null;
  let hoverRoute = null;
  let lastLocal = null;

  function pickPin(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    let best = null;
    let bestD = PIN_PICK_PX;
    for (const group of pieces.pinObjects()) {
      group.getWorldPosition(tmp);
      tmp.y += PIN_HEAD_HEIGHT;
      tmp.project(camera);
      const sx = rect.left + (tmp.x + 1) / 2 * rect.width;
      const sy = rect.top + (1 - tmp.y) / 2 * rect.height;
      const d = Math.hypot(sx - clientX, sy - clientY);
      if (d < bestD) { bestD = d; best = group.userData.airportId; }
    }
    return best;
  }

  /** Point on the paper under the cursor, in paper-local space (or null). */
  function paperPoint(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObject(paper, false)[0];
    return hit ? paper.worldToLocal(hit.point.clone()) : null;
  }

  function pickRoute(local) {
    if (!local) return null;
    const { airports, routes } = getState();
    const s = localToSheet(local.x, local.z);
    const p = toMetres(s.u, s.v);
    let best = null;
    let bestD = ROUTE_PICK_DISTANCE;
    for (const [a, b] of routes) {
      const A = airports[a], B = airports[b];
      const d = distanceToSegment(p, toMetres(A.u, A.v), toMetres(B.u, B.v));
      if (d < bestD) { bestD = d; best = routeKey(a, b); }
    }
    return best;
  }

  function cancel() {
    fromId = null;
    pieces.setLoose(null, null);
  }

  /** Update hover state for a cursor position. */
  function hoverAt(e) {
    hoverPin = pickPin(e.clientX, e.clientY);
    lastLocal = paperPoint(e.clientX, e.clientY);
    hoverRoute = fromId === null && hoverPin === null ? pickRoute(lastLocal) : null;
    pieces.setHoverPin(hoverPin);
    pieces.setHoverRoute(canEdit() ? hoverRoute : null);
    if (fromId !== null) pieces.setLoose(fromId, lastLocal && new THREE.Vector3(lastLocal.x, 0, lastLocal.z));
    canvas.style.cursor = hoverPin !== null || (hoverRoute && canEdit()) ? 'pointer' : '';
  }

  canvas.addEventListener('pointermove', hoverAt);

  canvas.addEventListener('click', (e) => {
    hoverAt(e);
    if (hoverPin !== null) {
      if (!canEdit()) { onLocked(); return; }
      if (fromId === null) {
        fromId = hoverPin;
      } else if (hoverPin === fromId) {
        cancel();
      } else {
        onAdd(fromId, hoverPin);
        cancel();
      }
    } else if (hoverRoute) {
      if (!canEdit()) { onLocked(); return; }
      onRemove(hoverRoute);
      hoverRoute = null;
      pieces.setHoverRoute(null);
    } else if (fromId !== null) {
      cancel();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cancel();
  });

  return { cancel };
}
