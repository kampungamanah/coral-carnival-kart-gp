// Track definitions and geometry for Coral Carnival Kart GP.
// Each track is a closed Catmull-Rom loop through hand-placed control points,
// sampled into a centerline with arc-length positions. Scenery, item boxes and
// boost pads are derived deterministically from the sampled loop.

export const TRACK_WIDTH = 168;

export const TRACKS = [
  {
    id: 'coral',
    name: 'Coral Coast',
    sub: 'seaside loop',
    swatch: 'linear-gradient(90deg,#ff5d47,#ffc53d,#0e9aa7)',
    ground: '#f7dc9f', groundAlt: '#f2d18c', water: '#17b6c9',
    road: '#4a4e69', roadAlt: '#43465f', edgeA: '#ff5d47', edgeB: '#fff7e6',
    scenery: 'palm',
    points: [
      [0, -560], [420, -520], [700, -300], [640, -40], [820, 220], [620, 470],
      [260, 420], [60, 620], [-330, 560], [-620, 330], [-480, 60], [-720, -200],
      [-520, -470], [-220, -380],
    ],
  },
  {
    id: 'cactus',
    name: 'Cactus Canyon',
    sub: 'desert switchbacks',
    swatch: 'linear-gradient(90deg,#e4572e,#f2a65a,#7fb069)',
    ground: '#f0b27a', groundAlt: '#eaa468', water: '#d97b4f',
    road: '#5d4a52', roadAlt: '#554249', edgeA: '#f2a65a', edgeB: '#fff3e0',
    scenery: 'cactus',
    points: [
      [0, -620], [380, -560], [300, -260], [640, -140], [760, 180], [430, 300],
      [520, 580], [120, 640], [-160, 380], [-520, 520], [-760, 240], [-470, 20],
      [-680, -300], [-380, -540], [-140, -330],
    ],
  },
  {
    id: 'pinewood',
    name: 'Pinewood Circuit',
    sub: 'forest grand prix',
    swatch: 'linear-gradient(90deg,#2ec4a6,#7fb069,#ffc53d)',
    ground: '#8fd07a', groundAlt: '#83c46d', water: '#5aa469',
    road: '#3f4a5a', roadAlt: '#394353', edgeA: '#2ec4a6', edgeB: '#fff7e6',
    scenery: 'pine',
    points: [
      [0, -580], [460, -480], [760, -180], [520, 60], [780, 380], [420, 600],
      [40, 430], [-240, 640], [-640, 460], [-560, 120], [-820, -160], [-540, -420],
      [-200, -300],
    ],
  },
];

// Small deterministic PRNG so scenery is identical on every load / screenshot.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Build the sampled centerline: ~every 14 world units, with tangent + arc length.
export function buildTrack(def, seed = 7) {
  const pts = def.points;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(8, Math.round(segLen / 14));
    for (let j = 0; j < steps; j++) raw.push(catmull(p0, p1, p2, p3, j / steps));
  }
  const samples = [];
  let length = 0;
  for (let i = 0; i < raw.length; i++) {
    const [x, y] = raw[i];
    const [nx, ny] = raw[(i + 1) % raw.length];
    if (i > 0) length += Math.hypot(x - raw[i - 1][0], y - raw[i - 1][1]);
    const ang = Math.atan2(ny - y, nx - x);
    samples.push({ x, y, ang, s: length });
  }
  length += Math.hypot(raw[0][0] - raw[raw.length - 1][0], raw[0][1] - raw[raw.length - 1][1]);

  const track = { def, samples, length, width: TRACK_WIDTH };
  track.at = (s) => pointAt(track, s);
  track.boxes = makeItemBoxes(track);
  track.pads = makeBoostPads(track);
  track.scenery = makeScenery(track, seed);
  track.bounds = boundsOf(samples);
  return track;
}

// Position + heading at arc length s (wraps around the loop).
export function pointAt(track, s) {
  const L = track.length;
  const wrapped = ((s % L) + L) % L;
  const sm = track.samples;
  let lo = 0, hi = sm.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (sm[mid].s <= wrapped) lo = mid; else hi = mid - 1;
  }
  const a = sm[lo], b = sm[(lo + 1) % sm.length];
  const segLen = ((b.s - a.s) + L) % L || 1;
  const t = Math.min(1, (wrapped - a.s) / segLen);
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    ang: a.ang,
    index: lo,
  };
}

// Signed lateral offset helper: point offset from centerline at s.
export function offsetPoint(track, s, lateral) {
  const p = pointAt(track, s);
  return {
    x: p.x + Math.cos(p.ang + Math.PI / 2) * lateral,
    y: p.y + Math.sin(p.ang + Math.PI / 2) * lateral,
    ang: p.ang,
  };
}

function makeItemBoxes(track) {
  const boxes = [];
  const rows = [0.045, 0.17, 0.34, 0.55, 0.76, 0.93];
  for (const f of rows) {
    for (const lat of [-52, 0, 52]) {
      const p = offsetPoint(track, f * track.length, lat);
      boxes.push({ x: p.x, y: p.y, s: f * track.length, lat, active: true, timer: 0, spin: Math.random() * 6 });
    }
  }
  return boxes;
}

function makeBoostPads(track) {
  const pads = [];
  for (const f of [0.24, 0.46, 0.66, 0.86]) {
    const p = offsetPoint(track, f * track.length, f % 0.4 < 0.2 ? -34 : 34);
    pads.push({ x: p.x, y: p.y, ang: p.ang, s: f * track.length });
  }
  return pads;
}

function makeScenery(track, seed) {
  const rnd = mulberry32(seed * 1000 + track.def.id.length * 77);
  const items = [];
  const b = boundsOf(track.samples);
  let guard = 0;
  while (items.length < 150 && guard++ < 4000) {
    const x = b.minX - 260 + rnd() * (b.maxX - b.minX + 520);
    const y = b.minY - 260 + rnd() * (b.maxY - b.minY + 520);
    if (distToTrack(track, x, y) < track.width / 2 + 46) continue;
    items.push({ x, y, kind: track.def.scenery, scale: 0.8 + rnd() * 0.7, rot: rnd() * Math.PI * 2, v: rnd() });
  }
  // Festival bunting poles + flags hugging the start straight.
  const flags = [];
  for (let i = 0; i < 10; i++) {
    for (const side of [-1, 1]) {
      const p = offsetPoint(track, -140 + i * 46, side * (track.width / 2 + 26));
      flags.push({ x: p.x, y: p.y, side, hue: i % 4 });
    }
  }
  return { items, flags };
}

export function distToTrack(track, x, y) {
  let best = Infinity;
  const sm = track.samples;
  for (let i = 0; i < sm.length; i += 2) {
    const dx = x - sm[i].x, dy = y - sm[i].y;
    const d = dx * dx + dy * dy;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

function boundsOf(samples) {
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const p of samples) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY };
}
