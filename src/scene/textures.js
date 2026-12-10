
import * as THREE from 'three';
import { mulberry32 } from '../rng.js';
import { fbm } from '../noise.js';
import { MAT_W, MAT_H, PAPER_W, PAPER_H, MAP_PAPER_COLOR, GRID_BLOCK_CM } from '../config.js';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function toTexture(canvas, { color = true, repeat = null } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  return tex;
}

/** Oak-ish desk top: long wavy grain lines over a warm base. */
export function woodTexture() {
  const W = 2048, H = 1024;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  const rand = mulberry32(11);

  g.fillStyle = '#9a6a45';
  g.fillRect(0, 0, W, H);

  const planks = 5;
  for (let i = 0; i < planks; i++) {
    g.fillStyle = `rgba(${rand() < 0.5 ? '60,35,20' : '190,140,95'}, ${0.08 + rand() * 0.1})`;
    g.fillRect(0, (i * H) / planks, W, H / planks);
  }

  for (let i = 0; i < 900; i++) {
    const y0 = rand() * H;
    const amp = 2 + rand() * 6;
    const freq = 0.002 + rand() * 0.004;
    const phase = rand() * Math.PI * 2;
    const dark = rand() < 0.7;
    g.strokeStyle = dark ? `rgba(70,40,20,${0.04 + rand() * 0.16})` : `rgba(220,175,125,${0.04 + rand() * 0.1})`;
    g.lineWidth = 0.6 + rand() * 2.4;
    g.beginPath();
    for (let x = 0; x <= W; x += 16) {
      const y = y0 + Math.sin(x * freq + phase) * amp + Math.sin(x * freq * 3.1 + phase * 2) * amp * 0.3;
      if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.stroke();
  }

  g.fillStyle = 'rgba(40,22,10,0.55)';
  for (let i = 1; i < planks; i++) g.fillRect(0, (i * H) / planks - 1, W, 2);

  return toTexture(c);
}

/**
 * Self-healing cutting mat: teal, 1 cm grid, heavier 5 cm lines, rulers and
 * 45-degree guides. Drawn at a known px-per-cm so lines land in real units.
 */
export function cuttingMatTexture() {
  const PX_PER_CM = 34;
  const wCm = Math.round(MAT_W * 100);
  const hCm = Math.round(MAT_H * 100);
  const W = wCm * PX_PER_CM, H = hCm * PX_PER_CM;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  const margin = 2;

  g.fillStyle = '#2f7f6c';
  g.fillRect(0, 0, W, H);

  const rand = mulberry32(21);
  for (let i = 0; i < 6000; i++) {
    g.fillStyle = `rgba(${rand() < 0.5 ? '0,30,20' : '200,255,235'},${rand() * 0.05})`;
    g.fillRect(rand() * W, rand() * H, 2 + rand() * 6, 2 + rand() * 6);
  }

  const x0 = margin * PX_PER_CM, y0 = margin * PX_PER_CM;
  const x1 = W - x0, y1 = H - y0;

  g.strokeStyle = 'rgba(215,250,238,0.22)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x0, y0); g.lineTo(x0 + (y1 - y0), y1);
  g.moveTo(x1, y0); g.lineTo(x1 - (y1 - y0), y1);
  g.stroke();

  for (let cm = 0; cm <= wCm - 2 * margin; cm++) {
    const x = x0 + cm * PX_PER_CM;
    const major = cm % 5 === 0;
    g.fillStyle = `rgba(215,250,238,${major ? 0.55 : 0.28})`;
    g.fillRect(x - (major ? 1.5 : 0.75), y0, major ? 3 : 1.5, y1 - y0);
  }
  for (let cm = 0; cm <= hCm - 2 * margin; cm++) {
    const y = y0 + cm * PX_PER_CM;
    const major = cm % 5 === 0;
    g.fillStyle = `rgba(215,250,238,${major ? 0.55 : 0.28})`;
    g.fillRect(x0, y - (major ? 1.5 : 0.75), x1 - x0, major ? 3 : 1.5);
  }

  g.fillStyle = 'rgba(225,252,242,0.8)';
  g.font = `600 ${Math.round(PX_PER_CM * 0.42)}px Helvetica, Arial, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let cm = 0; cm <= wCm - 2 * margin; cm += 1) {
    if (cm % 2) continue;
    g.fillText(String(cm), x0 + cm * PX_PER_CM, y1 + PX_PER_CM * 0.9);
  }
  for (let cm = 0; cm <= hCm - 2 * margin; cm += 2) {
    g.fillText(String(cm), x0 - PX_PER_CM * 0.9, y1 - cm * PX_PER_CM);
  }

  return toTexture(c);
}

/**
 * Cold-press paper grain as a greyscale height field. Used as a bump map
 * (and lightly in the colour), so raking sunlight shows the texture.
 */
export function paperGrainCanvas() {
  const S = 512;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const v = 0.65 * fbm(901, x / 6, y / 6, 3) + 0.35 * fbm(902, x / 1.7, y / 1.7, 2);
      const b = Math.max(0, Math.min(255, (v - 0.2) * 1.6 * 255));
      const i = (y * S + x) * 4;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = b;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function paperGrainTexture(grainCanvas, repeat) {
  return toTexture(grainCanvas, { color: false, repeat });
}

/**
 * The map sheet's colour: warm white, faint pencil graticule, a darker edge,
 * and the town names inked next to their pins (so paint washes over them).
 */
export function mapPaperTexture(grainCanvas, airports = []) {
  const PX_PER_CM = 40;
  const W = Math.round(PAPER_W * 100 * PX_PER_CM);
  const H = Math.round(PAPER_H * 100 * PX_PER_CM);
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');

  g.fillStyle = MAP_PAPER_COLOR;
  g.fillRect(0, 0, W, H);

  const fibres = mulberry32(1909);
  g.lineCap = 'round';
  for (let i = 0; i < (W * H) / 900; i++) {
    const x = fibres() * W, y = fibres() * H;
    const len = 4 + fibres() * 14;
    const a = fibres() * Math.PI;
    g.strokeStyle = fibres() < 0.7 ? 'rgba(120,85,45,0.10)' : 'rgba(255,250,235,0.18)';
    g.lineWidth = 0.8 + fibres() * 1.2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }

  g.globalAlpha = 0.09;
  g.globalCompositeOperation = 'multiply';
  for (let y = 0; y < H; y += grainCanvas.height) {
    for (let x = 0; x < W; x += grainCanvas.width) g.drawImage(grainCanvas, x, y);
  }
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1;

  g.strokeStyle = 'rgba(90,85,80,0.10)';
  g.lineWidth = 1.5;
  g.beginPath();
  for (let x = GRID_BLOCK_CM * PX_PER_CM; x < W; x += GRID_BLOCK_CM * PX_PER_CM) { g.moveTo(x, 0); g.lineTo(x, H); }
  for (let y = GRID_BLOCK_CM * PX_PER_CM; y < H; y += GRID_BLOCK_CM * PX_PER_CM) { g.moveTo(0, y); g.lineTo(W, y); }
  g.stroke();

  const BLOCK = GRID_BLOCK_CM * PX_PER_CM;
  g.fillStyle = 'rgba(80, 72, 64, 0.3)';
  g.font = `${Math.round(0.36 * PX_PER_CM)}px Georgia, 'Times New Roman', serif`;
  g.textAlign = 'left';
  g.textBaseline = 'top';
  for (let row = 0; row * BLOCK < H - BLOCK * 0.3; row++) {
    for (let col = 0; col * BLOCK < W - BLOCK * 0.3; col++) {
      g.fillText(`${String.fromCharCode(65 + col)}${row + 1}`, col * BLOCK + 0.15 * PX_PER_CM, row * BLOCK + 0.12 * PX_PER_CM);
    }
  }

  const edge = g.createLinearGradient(0, 0, 0, H);
  edge.addColorStop(0, 'rgba(150,130,100,0.10)');
  edge.addColorStop(0.04, 'rgba(150,130,100,0)');
  edge.addColorStop(0.96, 'rgba(150,130,100,0)');
  edge.addColorStop(1, 'rgba(150,130,100,0.10)');
  g.fillStyle = edge;
  g.fillRect(0, 0, W, H);

  for (const a of airports) {
    const x = a.u * W;
    const y = (1 - a.v) * H;
    const right = a.u < 0.78;
    const dx = (right ? 1 : -1) * 0.75 * PX_PER_CM;
    g.textAlign = right ? 'left' : 'right';
    g.fillStyle = 'rgba(40,34,28,0.85)';
    g.font = `600 ${Math.round(0.42 * PX_PER_CM)}px Helvetica, Arial, sans-serif`;
    g.fillText(a.code.split('').join(' '), x + dx, y - 0.05 * PX_PER_CM);
    g.font = `italic ${Math.round(0.62 * PX_PER_CM)}px Georgia, 'Times New Roman', serif`;
    g.fillText(a.name, x + dx, y + 0.6 * PX_PER_CM);
    g.strokeStyle = 'rgba(40,34,28,0.6)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(x, y, 0.28 * PX_PER_CM, 0, Math.PI * 2);
    g.stroke();
  }
  g.textAlign = 'left';

  return toTexture(c);
}

/** Cork board: dense speckles of browns. */
export function corkTexture() {
  const W = 2048, H = 1216;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  const rand = mulberry32(31);
  g.fillStyle = '#b98a5c';
  g.fillRect(0, 0, W, H);
  const tones = ['#94653d', '#a2713f', '#cfa676', '#7c5130', '#c79866'];
  for (let i = 0; i < 220000; i++) {
    g.fillStyle = tones[(rand() * tones.length) | 0];
    g.globalAlpha = 0.15 + rand() * 0.35;
    const s = 1 + rand() * 2.2;
    g.fillRect(rand() * W, rand() * H, s, s * (0.6 + rand() * 0.8));
  }
  g.globalAlpha = 1;
  return toTexture(c);
}

/** Plaster wall: very soft mottling. */
export function plasterTexture() {
  const S = 256;
  const c = makeCanvas(S, S);
  const g = c.getContext('2d');
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const v = fbm(41, x / 24, y / 24, 4);
      const i = (y * S + x) * 4;
      img.data[i] = 226 + v * 18;
      img.data[i + 1] = 214 + v * 16;
      img.data[i + 2] = 196 + v * 14;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return toTexture(c, { repeat: [3, 2] });
}

/** Red thread wound on the spool: fine diagonal stripes. */
export function threadTexture() {
  const W = 64, H = 256;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = '#b3262a';
  g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 3) {
    g.fillStyle = y % 6 ? 'rgba(255,190,180,0.18)' : 'rgba(60,0,0,0.25)';
    g.fillRect(0, y, W, 1);
  }
  return toTexture(c, { repeat: [6, 1] });
}

/** A typed note for the cork board. */
export function bulletinTexture(seedText, entries) {
  const W = 800, H = 1040;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = '#f6f1e4';
  g.fillRect(0, 0, W, H);

  g.fillStyle = '#2b2620';
  g.font = 'bold 46px "Courier New", Courier, monospace';
  g.fillText('MORNING BULLETIN', 60, 120);
  g.fillRect(60, 145, W - 120, 4);

  g.font = '30px "Courier New", Courier, monospace';
  const LABEL_COLS = 12;
  const lines = [
    `Day No. ${seedText}`,
    '',
    ...entries.map(([label, value]) => `${label} ${'.'.repeat(Math.max(2, LABEL_COLS - label.length))} ${value}`),
    '',
    'The sky is subject to change.',
    'We apologise in advance.',
  ];
  g.font = '27px "Courier New", Courier, monospace';
  lines.forEach((l, i) => g.fillText(l, 60, 220 + i * 50));

  g.save();
  g.translate(W - 230, H - 170);
  g.rotate(-0.18);
  g.strokeStyle = 'rgba(168,54,43,0.75)';
  g.fillStyle = 'rgba(168,54,43,0.75)';
  g.lineWidth = 6;
  g.strokeRect(-150, -55, 300, 110);
  g.font = 'bold 64px "Courier New", Courier, monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('DRAFT', 0, 4);
  g.restore();

  return toTexture(c);
}

/** Phase 1 stand-in for a flight poster: one bold ink colour plus paper white. */
export function posterPlaceholderTexture(word, ink) {
  const W = 600, H = 840;
  const c = makeCanvas(W, H);
  const g = c.getContext('2d');
  g.fillStyle = ink;
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#f4efe3';
  g.font = '600 22px Helvetica, Arial, sans-serif';
  g.fillText('SORRY, DELAYED', 36, 52);
  g.fillText('FLIGHT —', W - 160, 52);
  g.font = '800 120px Helvetica, Arial, sans-serif';
  for (let i = 0; i < 5; i++) {
    g.save();
    g.translate(36, 210 + i * 118);
    g.scale(1 + i * 0.22, 1);
    g.fillText(word, 0, 0);
    g.restore();
  }
  g.font = '500 20px Helvetica, Arial, sans-serif';
  g.fillText('We apologise for the inconvenience.', 36, H - 40);
  return toTexture(c);
}

