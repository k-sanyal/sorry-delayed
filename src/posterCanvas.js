
import { POSTER_ASPECT, SLIP_PAPER } from './config.js';

const FONT = '"Inter Tight", "Helvetica Neue", Arial, sans-serif';
const M = 0.06;
const TYPE_TOP = 0.22;
const TYPE_BOTTOM = 1.03;
const CAP_HEIGHT = 0.73;

/** Load the poster weight before drawing (canvas won't wait for web fonts). */
export function loadPosterFont() {
  return document.fonts ? document.fonts.load(`900 100px ${FONT}`).catch(() => {}) : Promise.resolve();
}

/**
 * Render the name once, tightly cropped to its cap height, squeezed or
 * widened to fill exactly `w` pixels. Slices are cut from this image.
 */
function wordImage(word, w, capPx) {
  const fontPx = capPx / CAP_HEIGHT;
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w);
  cv.height = Math.ceil(capPx);
  const g = cv.getContext('2d');
  g.font = `900 ${fontPx}px ${FONT}`;
  g.textBaseline = 'alphabetic';
  g.fillStyle = SLIP_PAPER;
  const natural = g.measureText(word).width;
  g.scale(w / natural, 1);
  g.fillText(word, 0, capPx);
  return cv;
}

function wrap(g, text, maxW) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const test = line ? `${line} ${word}` : word;
    if (g.measureText(test).width > maxW && line) { lines.push(line); line = word; } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/**
 * @param spec   from posterSpec()
 * @param width  canvas width in pixels
 * @returns HTMLCanvasElement
 */
export function drawPoster(spec, width) {
  const W = Math.round(width);
  const H = Math.round(width * POSTER_ASPECT);
  const u = W;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');

  g.fillStyle = spec.ink;
  g.fillRect(0, 0, W, H);
  g.fillStyle = SLIP_PAPER;
  g.strokeStyle = SLIP_PAPER;
  const text = (s, x, y, size, weight = 600, align = 'left') => {
    g.font = `${weight} ${size * u}px ${FONT}`;
    g.textAlign = align;
    g.fillText(s, x * u, y * u);
  };
  const rule = (y, t = 0.003) => g.fillRect(M * u, y * u, (1 - 2 * M) * u, t * u);

  g.textBaseline = 'alphabetic';
  text('SORRY, DELAYED', M, 0.095, 0.032, 900);
  text(spec.number, 1 - M, 0.095, 0.032, 600, 'right');
  rule(0.115);
  text(spec.route, M, 0.17, 0.042, 600);
  text(spec.outcome, 1 - M, 0.17, 0.042, 900, 'right');

  const typeW = (1 - 2 * M) * u;
  const areaTop = TYPE_TOP * u;
  const areaH = (TYPE_BOTTOM - TYPE_TOP) * u;
  const gap = 0.12;
  const rowUnits = spec.rows.map((r) => r.slices.reduce((s, sl) => s + (sl.y1 - sl.y0) * sl.stretch, 0));
  const totalUnits = rowUnits.reduce((a, b) => a + b, 0) + gap * (spec.rows.length - 1);
  const rowPx = areaH / totalUnits;
  const img = wordImage(spec.word, typeW, rowPx);

  g.save();
  g.beginPath();
  g.rect(M * u, areaTop, typeW, areaH);
  g.clip();
  let y = areaTop;
  spec.rows.forEach((row, r) => {
    const lean = spec.shear * (r / Math.max(1, spec.rows.length - 1));
    for (const sl of row.slices) {
      const sh = (sl.y1 - sl.y0) * img.height;
      const dh = (sl.y1 - sl.y0) * rowPx * sl.stretch;
      const shift = sl.dx * typeW + lean * (y - areaTop) * 0.5;
      const x = M * u + shift;
      g.drawImage(img, 0, sl.y0 * img.height, img.width, sh, x, y, typeW, dh);
      if (shift !== 0) g.drawImage(img, 0, sl.y0 * img.height, img.width, sh, x - Math.sign(shift) * (typeW + 0.04 * u), y, typeW, dh);
      y += dh;
    }
    y += gap * rowPx;
  });
  g.restore();

  rule(1.065);
  const cols = [M, M + 0.22, M + 0.44, M + 0.6];
  spec.data.forEach(([label, value], i) => {
    text(label.toUpperCase(), cols[i], 1.1, 0.019, 600);
    text(value, cols[i], 1.135, 0.024, 600);
  });
  rule(1.16, 0.0015);

  g.font = `600 ${0.024 * u}px ${FONT}`;
  g.textAlign = 'left';
  let ly = 1.2;
  for (const line of wrap(g, spec.note, (1 - 2 * M) * u)) { g.fillText(line, M * u, ly * u); ly += 0.032; }
  g.font = `400 ${0.024 * u}px ${FONT}`;
  for (const line of wrap(g, spec.apology, (1 - 2 * M) * u)) { g.fillText(line, M * u, ly * u); ly += 0.032; }
  text(spec.footer.toUpperCase(), M, POSTER_ASPECT - 0.045, 0.017, 600);

  return cv;
}

/** Save a slip as PNG (user-initiated download). */
export function downloadPoster(spec, width) {
  drawPoster(spec, width).toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = spec.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}
