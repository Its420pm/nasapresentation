/*
 * scene.js — the WebGL background (.space-stage), ported from the original bundles
 * (SpaceStage / SpaceScene / pointer / ContactDialog / main) to plain three.js, without React.
 *
 * Structure follows the original modules:
 *   pointer state ............ pointer.js
 *   presets + timeline sampler ContactDialog.js (Yt, Zt, Qt, $t, en, Jt, tn, ln, cn, mn, fn, pn)
 *   chapter keyframes ......... main.js (object B)
 *   camera rig, grid, tiles, exhibits, dust, sky, environment ... SpaceScene.js
 *   stage loop, perf monitor, chip label ... SpaceStage.js
 * The scene exposes window.SpaceStage for the menu / contact dialog (preview + snap).
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const MU = THREE.MathUtils;
const html = document.documentElement;
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ======================================================= helpers (shared) */
// Stable small-viewport height (navigation.js $c / el).
let vhCache = 0, vhProbe = null;
function viewportH() {
  if (!vhProbe) {
    vhProbe = document.createElement('div');
    vhProbe.setAttribute('aria-hidden', 'true');
    vhProbe.setAttribute('data-svh-probe', '');
    vhProbe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100vh;height:100svh;visibility:hidden;pointer-events:none';
    document.body.appendChild(vhProbe);
    window.addEventListener('resize', () => { vhCache = 0; }, { passive: true });
  }
  return vhCache || (vhCache = Math.max(1, vhProbe.offsetHeight || window.innerHeight));
}
// Deterministic hash (ContactDialog Ue).
function hash(e) { const t = Math.sin(e * 127.1 + 311.7) * 43758.5453; return t - Math.floor(t); }

const COLORS = { black: '#000000', blue: '#FF6A3D', white: '#FFFFFF' };
const ICONS = {
  cube: ['M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3Z', 'M4 7.5l8 4.5 8-4.5M12 12v9'],
  spark: ['M12 3c.6 4.6 2.4 6.4 7 7-4.6.6-6.4 2.4-7 7-.6-4.6-2.4-6.4-7-7 4.6-.6 6.4-2.4 7-7Z'],
  cursor: ['M5 4l5.5 15 2.2-6.3L19 10.5 5 4Z', 'M13 13l5 5'],
  voice: ['M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2'],
  code: ['M8.5 7L3.5 12l5 5M15.5 7l5 5-5 5M13.5 4.5l-3 15'],
  layers: ['M12 4l8.5 4.5L12 13 3.5 8.5 12 4Z', 'M3.5 12.5L12 17l8.5-4.5', 'M3.5 16.5L12 21l8.5-4.5'],
  chart: ['M4 20h16M7 16.5v-3M11 16.5v-7M15 16.5v-5M19 16.5V5'],
  launch: ['M7 17L17 7', 'M9 7h8v8'],
  dialog: ['M4 5h16v11H11l-5 4v-4H4V5Z', 'M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01'],
  sense: ['M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z', 'M9 12a3 3 0 0 1 6 0'],
  grid: ['M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4z', 'M13.5 16.75h6.5M16.75 13.5V20'],
  network: ['M12 3.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM5 15.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM19 15.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z', 'M10.7 8.2L6.3 15.8M13.3 8.2l4.4 7.6M7.5 18h9'],
};
const ICON_LABELS = {
  cube: '3D Map', spark: 'Harmonization', cursor: 'Interaction', voice: 'Signal', code: 'TypeScript',
  layers: 'Data layers', chart: 'Calendar', launch: 'Web app', dialog: 'Three languages', sense: 'Satellites',
  grid: '1 km grid', network: 'Pipeline',
};
const TILE_ICONS = Object.keys(ICONS); // 12 tiles

/* ============================================================ pointer.js */
const pointer = { x: 0, y: 0, energy: 0, fine: true, open: true, moved: false };
const POINTER_BLOCKERS = 'a, button, p, h1, h2, h3, li, .label, .card, .demo:not(.demo--bare), .capability, .work-card, .step';
{
  let px = 0, py = 0;
  window.addEventListener('pointermove', (a) => {
    const l = window.innerWidth, u = window.innerHeight;
    if (a.pointerType === 'touch') { pointer.fine = false; pointer.open = false; return; }
    const d = (a.clientX / l) * 2 - 1, f = -(a.clientY / u) * 2 + 1;
    const inside = Math.abs(d) <= 1 && Math.abs(f) <= 1;
    pointer.energy = Math.min(1.5, pointer.energy + Math.hypot(d - px, f - py) * 4);
    pointer.x = px = d; pointer.y = py = f;
    pointer.fine = a.pointerType === 'mouse' || a.pointerType === 'pen';
    pointer.moved = true;
    pointer.open = inside && !(a.target instanceof Element && a.target.closest(POINTER_BLOCKERS));
  }, { passive: true });
  html.addEventListener('pointerleave', () => { pointer.energy = 0; pointer.open = false; });
}

/* ================================================= presets (ContactDialog) */
const DEFAULTS = { // Yt
  tgtX: 0, tgtY: 1.5, tgtZ: -3, azim: 0, elev: 6, dist: 12, roll: 0, fov: 40, pan: 0, panY: 0, light: 0, sky: 0,
  gX: 0, gY: -1, gZ: -6, pitch: 0, yaw: 0, spin: 0, curl: 0, wave: 0.6, flow: 0, grid: 1, layers: 0, extent: 1,
  dust: 0.3, rush: 0, ring: 3.4, ringY: 0, ringTilt: 22, ringDepth: 0.62, ringScale: 1, ringFace: 0, ringFront: 0,
  ringPace: 0.07, lowerShort: 0, lowerNarrow: 0, orbit: 0, drift: 0, settle: 0, board: 0, stream: 0, rise: 0,
  stack: 0, row: 0, exhibit: 0, raised: 0,
};
const P = (e) => Object.assign({ ...DEFAULTS }, e);
const HIDE_TILES = { orbit: 0, drift: 0, settle: 0, board: 0, stream: 0, rise: 0, stack: 0, row: 0, exhibit: 1, raised: 0 }; // Xt
const PRESETS = { // Zt
  ramp: P({ tgtX: 2.4, tgtY: 1.2, tgtZ: -3, azim: 14, elev: 5, dist: 13, pan: 0.34, panY: 0.3, sky: 0.55, gX: 2, gY: -2, gZ: -9, pitch: 52, yaw: -16, wave: 0.8, flow: 3, orbit: 1, ring: 5.2, ringY: 0.9, ringTilt: 6, ringDepth: 1, ringScale: 1.6, ringFront: 1, ringPace: 0.14 }),
  halo: P({ tgtX: 0, tgtY: 1.6, tgtZ: 0, azim: 6, elev: 4, dist: 11, roll: -2, fov: 42, sky: -0.6, gX: 0, gY: 1.6, gZ: -7, pitch: 90, spin: 18, wave: 1.1, flow: 2, grid: 0, dust: 1, orbit: 1, ring: 4.4, ringTilt: 84, ringFace: 1 }),
  plan: P({ tgtX: 0, tgtY: -2, tgtZ: -2, azim: 12, elev: 58, dist: 14, sky: -1.6, gX: 0, gY: -2, gZ: -2, wave: 0.4, settle: 1 }),
  field: P({ tgtX: 0, tgtY: -1.5, tgtZ: -3, azim: -14, elev: 44, dist: 13, sky: -0.9, gX: 0, gY: -2, gZ: -3, wave: 0.35, dust: 0.4, settle: 1 }),
  white: P({ tgtX: 0, tgtY: -0.5, tgtZ: -3, azim: -16, elev: 26, dist: 14, light: 1, sky: -1.6, gX: 0, gY: -1.5, gZ: -3, wave: 0.5, dust: 0.15, settle: 1 }),
  valley: P({ tgtX: 1.5, tgtY: 1.4, tgtZ: -8, azim: 10, elev: 5, dist: 10, fov: 42, pan: 0.3, light: 1, sky: -1.6, gX: 0, gY: -1.4, gZ: -8, curl: 0.24, wave: 0.7, flow: 5, dust: 0.15, drift: 1 }),
  board: P({ tgtX: 1.5, tgtY: 2.15, tgtZ: -7, azim: 8, elev: 7, dist: 12.5, pan: 0.32, light: 1, sky: -1.6, gX: 1.5, gY: 1.4, gZ: -7, pitch: 90, yaw: -20, wave: 0.35, dust: 0.15, board: 1 }),
  ship: P({ tgtX: 0, tgtY: 1, tgtZ: -30, azim: 4, elev: 2, dist: 30, fov: 44, pan: 0.22, sky: 0.2, gX: 0, gY: -2, gZ: -10, wave: 0.4, grid: 0, dust: 1, rush: 1, stream: 1 }),
  launch: P({ tgtX: 0, tgtY: 2.5, tgtZ: -10, azim: 6, elev: 12, dist: 15, fov: 42, sky: -0.3, gX: 0, gY: -2, gZ: -10, wave: 0.6, flow: 3, dust: 0.5, rise: 1 }),
  layers: P({ tgtX: 0, tgtY: 0.4, tgtZ: -5, azim: 26, elev: 30, dist: 15, sky: 0.2, gX: 0, gY: -1.2, gZ: -5, spin: 45, wave: 0.3, layers: 1, extent: 0.24, stack: 1 }),
  layersOrbit: P({ tgtX: 0, tgtY: -0.6, tgtZ: -5, azim: 64, elev: 40, dist: 13, sky: 0.2, gX: 0, gY: -1.2, gZ: -5, spin: 45, wave: 0.3, layers: 1, extent: 0.24, stack: 1 }),
  conveyor: P({ tgtX: 0, tgtY: 1.2, tgtZ: -6, azim: 48, elev: 20, dist: 12.5, sky: -0.8, gX: 0, gY: -1, gZ: -7, pitch: 58, yaw: 32, wave: 0.4, flow: 3, row: 1 }),
  conveyorClose: P({ tgtX: 0.5, tgtY: 0, tgtZ: -7.5, azim: 30, elev: 30, dist: 9.5, fov: 38, sky: -0.8, gX: 0, gY: -1, gZ: -7, pitch: 58, yaw: 32, wave: 0.4, flow: 3, row: 1 }),
  horizon: P({ tgtX: 2.6, tgtY: 1.8, tgtZ: -4, azim: -6, elev: 3, dist: 12, fov: 44, pan: 0.4, sky: 0.35, gX: 3, gY: 0.5, gZ: -12, pitch: 82, yaw: 14, spin: -10, wave: 1, flow: 2, dust: 0.6, orbit: 1, ring: 3.9, ringTilt: 30, ringDepth: 1, ringScale: 0.68 }),
};
const MOBILE = { // Qt
  ramp: { pan: 0, panY: 0.66, ring: 6.6, ringY: 1.1, ringTilt: 6, ringDepth: 1, ringScale: 2.5, ringFront: 1, ringPace: 0.14 },
  halo: { pan: 0, panY: 0.55, roll: 0, ring: 2.4, ringTilt: 18, ringY: 0.4 },
  plan: { pan: 0 }, field: { pan: 0 }, white: { pan: 0, panY: -0.3 }, valley: { pan: 0, panY: 0.5 },
  board: { pan: 0, panY: 0.55, dist: 14 }, ship: { pan: 0, panY: 0.45 }, launch: { pan: 0, panY: 0.5 },
  layers: { pan: 0, panY: -0.8 }, layersOrbit: { pan: 0 },
  conveyor: { pan: 0, panY: 0.7, azim: -28, elev: 30, dist: 15 },
  conveyorClose: { pan: 0, panY: 0.75, azim: -28, elev: 34, dist: 12 },
  horizon: { pan: 0, panY: -0.4, ring: 5.8, ringTilt: 6, ringDepth: 1, ringScale: 2, ringFront: 1, ringPace: 0.14, sky: -0.45, lowerShort: 0.45, lowerNarrow: 0.34 },
};
function resolveFrame(e, mobile) { // $t
  const [n, r, i] = typeof e === 'string' ? [e, {}, {}] : e;
  return Object.assign({ ...PRESETS[n] }, r, mobile ? { ...MOBILE[n], ...i } : {});
}
const CONTACT_FRAME = ['horizon', { pan: 0.74, panY: 0.25, ring: 4.4, ringY: 0.9, ringTilt: 6, ringScale: 1.6, ringFront: 1, ringPace: 0.14 }, { panY: -0.43, ringScale: 1.6, lowerShort: 0, lowerNarrow: 0 }]; // en

// Timeline sampler over the [data-kf] marks (Jt).
const HOLD = 2.2;
const easeT = (e) => e * 0.7 + e * e * (3 - 2 * e) * 0.3;
function createTimeline(base, frames) {
  let marks = [{ top: 0, frame: { ...base }, dir: 1 }], measuredHeight = -1, lastCheck = 0;
  function measure() {
    measuredHeight = html.scrollHeight;
    const found = [...document.querySelectorAll('[data-kf]')]
      .map((e) => ({ key: e.dataset.kf || '', top: e.getBoundingClientRect().top + window.scrollY }))
      .sort((a, b) => a.top - b.top);
    let acc = { ...base };
    const out = [];
    for (const { key, top } of found) {
      const r = frames[key];
      if (!r) { console.warn(`Unknown scroll frame "${key}"`); continue; }
      const prev = out[out.length - 1];
      const d = prev ? (r.azim ?? acc.azim) - acc.azim : 0;
      const dir = Math.abs(d) > 1 ? Math.sign(d) : prev ? -prev.dir : 1;
      acc = { ...acc, ...r };
      out.push({ top, frame: acc, dir });
    }
    marks = out.length > 0 ? out : [{ top: 0, frame: { ...base }, dir: 1 }];
  }
  function hold(m, info, target, drift) {
    if (info) { info.from = m.frame; info.to = m.frame; info.t = 0; info.drift = drift; info.dir = m.dir; info.way = 0; }
    return Object.assign(target, m.frame);
  }
  function sample(y, target, info) {
    const now = performance.now();
    if (now - lastCheck > 500) { lastCheck = now; if (html.scrollHeight !== measuredHeight) measure(); }
    const vh = viewportH();
    const first = marks[0], last = marks[marks.length - 1];
    if (y <= first.top) return hold(first, info, target, 0);
    if (y >= last.top) return hold(last, info, target, (y - last.top) / vh);
    let f = 0;
    while (f < marks.length - 2 && marks[f + 1].top <= y) f++;
    const p = marks[f], m = marks[f + 1];
    const span = Math.min(m.top - p.top, HOLD * vh);
    const start = m.top - span;
    const t = Math.min(1, Math.max(0, (y - start) / Math.max(1, span)));
    const v = easeT(t);
    for (const k of Object.keys(target)) target[k] = p.frame[k] + (m.frame[k] - p.frame[k]) * v;
    if (info) {
      info.from = p.frame; info.to = m.frame; info.t = t;
      info.drift = ((Math.min(y, start) - p.top) / vh) * (1 - v);
      info.dir = p.dir;
      info.way = Math.min(1, Math.max(0, (y - p.top) / Math.max(1, m.top - p.top)));
    }
    return target;
  }
  return { measure, sample };
}
function buildTimelines(frames) { // tn
  const t = (mobile) => createTimeline(DEFAULTS, Object.fromEntries(Object.entries(frames).map(([k, v]) => [k, resolveFrame(v, mobile)])));
  return { desktop: t(false), mobile: t(true) };
}

// Live state (nn / rn / sn / on / al).
const live = { ...DEFAULTS };
const transition = { from: DEFAULTS, to: DEFAULTS, t: 0, drift: 0, dir: 1, way: 0 };
const spot = { index: -1, amount: 0, x: 0, z: 0, half: 0 };
const exhibitsEnabled = { enabled: true };
const nav = { snap: false, preview: null, overrides: null };

// Exhibits (Work): geometry + keyframes.
const EX_UNIT = 1.5;
const exhibitSize = (portrait) => (portrait ? [EX_UNIT * 2, (EX_UNIT * 2 * 16) / 9] : [EX_UNIT * 4, (EX_UNIT * 4 * 9) / 16]); // cn
const EX_SLOTS = [[-4.5, 4.5], [4.5, 2], [-4.5, -0.5], [4.5, -3], [-4.5, -5.5], [4.5, -8], [-4.5, -10.5], [4.5, -13], [-4.5, -15.5]]; // ln
const sat = (e) => Math.min(1, Math.max(0, e));
const smooth = (e) => e * e * (3 - 2 * e);
const exhibitShow = (i) => smooth(sat(1 - (Math.abs(live.raised - (i + 1)) - 0.15) / 0.7)) * smooth(sat(live.exhibit)); // fn
const exhibitCurrent = () => (live.exhibit > 0.5 ? Math.round(live.raised) - 1 : -1); // pn
function exhibitFrame(i, portrait, base) { // mn
  const [x, z] = EX_SLOTS[i];
  const [, h] = exhibitSize(portrait);
  return { tgtX: (base.gX ?? 0) + x, tgtY: (base.gY ?? 0) + h / 2, tgtZ: (base.gZ ?? 0) + z, azim: 8, elev: 9, dist: portrait ? 10 : 8.7, fov: 40, pan: 0.28 };
}

/* ============================================== chapter keyframes (main.js) */
// Work items: take name/href from the page; devices follow the original order of mock-ups.
const DEVICES = ['landscape', 'landscape', 'landscape', 'portrait', 'portrait', 'portrait', 'portrait', 'landscape', 'portrait'];
const WORK = [...document.querySelectorAll('#work .exhibit-copy')].slice(0, EX_SLOTS.length).map((el, i) => ({
  key: `work-${i + 1}`,
  name: el.querySelector('.exhibit-copy__name')?.textContent.trim() || `Project ${i + 1}`,
  group: el.querySelector('.label__text')?.textContent.trim() || '',
  href: el.querySelector('.exhibit-copy__link')?.getAttribute('href') || '#',
  image: el.dataset.screen || '', // real screenshot for the 3D screen (falls back to the gradient poster)
  device: DEVICES[i] || 'landscape',
}));
const WORK_BASE = { light: 1, sky: -1.6, grid: 1, pitch: 0, spin: 0, gY: -1.6, gZ: -3, wave: 0.4, flow: 0.6, dust: 0.15, roll: 0 }; // I
const PROCESS_DARK = { light: 0, sky: -1.15, dust: 0.6 }; // L
const WORK_ITEM = { ...WORK_BASE, wave: 0, flow: 0, orbit: 0, exhibit: 1 }; // R
const FRAMES = { // B
  welcome: 'ramp',
  about: ['halo', { ring: 6, ringPace: 0.14 }, { ring: 7.4, ringTilt: 88, ringY: 0, panY: 0, dist: 12, ringScale: 1.5 }],
  'about-manifesto': ['halo', { azim: -16, elev: 10, dist: 9.5, ring: 5.4, ringTilt: 74, spin: -12, sky: -0.95 }, { orbit: 0, rise: 1, panY: 0, ring: 6.4, ringTilt: 88, dist: 18, elev: 12, sky: -1.1 }],
  'about-body': 'plan',
  process: ['white', PROCESS_DARK],
  'process-1': ['valley', PROCESS_DARK],
  'process-2': ['board', PROCESS_DARK],
  'process-3': 'ship',
  'process-4': 'launch',
  studio: 'layers',
  'studio-body': 'layersOrbit',
  solution: ['halo', { ...WORK_BASE, ring: 7.9, ringTilt: 90 }, { orbit: 0 }],
  work: ['halo', { ...WORK_BASE, ring: 7.9, ringTilt: 90 }, { orbit: 0 }],
  ...Object.fromEntries(WORK.map((w, t) => {
    const portrait = w.device !== 'landscape';
    return [`work-${t + 1}`, ['halo', { ...WORK_ITEM, ...exhibitFrame(t, portrait, WORK_BASE), raised: t + 1 }, { pan: 0, panY: 0.4, azim: 4, dist: portrait ? 10 : 11 }]];
  })),
  'work-fold': ['halo', { ...WORK_BASE, wave: 0, flow: 0, orbit: 0, settle: 1, raised: WORK.length, tgtX: 2, tgtY: -1.2, tgtZ: -9, azim: 10, elev: 30, dist: 20 }, { panY: 0.2, dist: 26 }],
  contact: CONTACT_FRAME,
};
const timelines = buildTimelines(FRAMES);

/* ================================================== renderer + camera */
const stage = document.querySelector('.space-stage');
function supportsWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
if (stage && supportsWebGL()) start();

function start() {
  const host = stage.firstElementChild || stage;
  const MAX_DPR = Math.min(window.devicePixelRatio || 1, 1.75);
  let dpr = MAX_DPR;

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', alpha: true });
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.NoToneMapping; // R3F "flat"
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.dataset.engine = `three.js r${THREE.REVISION}`;
  canvas.style.display = 'block';
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 160);
  camera.position.set(0, 2.2, 9);
  const size = { width: 1, height: 1 };
  function resize() {
    const r = stage.getBoundingClientRect();
    size.width = Math.max(1, r.width); size.height = Math.max(1, r.height);
    renderer.setSize(size.width, size.height, true);
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', () => { resize(); invalidate(); });

  /* ---------------------------------------------- environment + lights (Sx) */
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.05); key.position.set(4, 7, 6); scene.add(key);
  const rim = new THREE.DirectionalLight('#ffc39f', 0.35); rim.position.set(-6, 2, -2); scene.add(rim);

  /* --------------------------------------------- grid frame + rig (SpaceScene) */
  const CELL = 36 / 24, LAYER_GAP = 2.4, FLOW_SPEED = 0.36, SCROLL_FLOW = 4.5, DEG = Math.PI / 180;
  const gridFrame = new THREE.Object3D();
  const flowState = { travel: 0 };
  const focus = { x: 0.5, y: 0.5, amp: 0 };
  const UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0);
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qc = new THREE.Quaternion();

  function updateGrid(dt, velocity) { // wy
    gridFrame.position.set(live.gX, live.gY, live.gZ);
    qa.setFromAxisAngle(UP, live.yaw * DEG); qb.setFromAxisAngle(RIGHT, live.pitch * DEG); qc.setFromAxisAngle(UP, live.spin * DEG);
    gridFrame.quaternion.copy(qa).multiply(qb).multiply(qc);
    gridFrame.updateMatrixWorld();
    const n = Math.min(1, live.settle + live.board + live.stack + live.exhibit);
    let r = flowState.travel + (live.flow * FLOW_SPEED + velocity * SCROLL_FLOW * (1 - n)) * dt;
    if (live.flow < 0.5 && Math.abs(velocity) < 0.05) r = MU.damp(r, Math.round(r / 3) * 3, 3, dt);
    flowState.travel = ((r % 18) + 18) % 18;
  }
  const waveHeight = (x, z, t) => Math.sin(t * 0.9 + x * 0.22 + z * 0.18) * 0.45 * live.wave; // Ty
  function onGrid(x, z, lift, t, out) { // Ey
    const a = waveHeight(x, z, t) + lift;
    const k = (live.curl * Math.PI * 2) / 36;
    if (Math.abs(k) < 1e-4) out.set(x, a, z);
    else { const n = x * k; out.set(Math.sin(n) / k - Math.sin(n) * a, (1 - Math.cos(n)) / k + Math.cos(n) * a, z); }
    return out.applyMatrix4(gridFrame.matrixWorld);
  }
  const PARAM_KEYS = Object.keys(DEFAULTS);
  function dampParams(target, dt) { for (const k of PARAM_KEYS) live[k] = MU.damp(live[k], target[k], 3.2, dt); } // Iy

  const look = new THREE.Vector3(), aim = new THREE.Vector2();
  function rigCamera(cam, sz, extra, t, dt, fovKick = 0) { // Ly
    aim.x = MU.damp(aim.x, MU.clamp(pointer.x, -1, 1), 2, dt);
    aim.y = MU.damp(aim.y, MU.clamp(pointer.y, -1, 1), 2, dt);
    const o = Math.max(0, (1.2 * sz.height) / Math.max(sz.width, 1) - 1);
    const s = 1 + live.light * 1.6;
    const c = (live.azim + extra.azim + aim.x * 2.5 + Math.sin(t * 0.17) * s * 1.4) * DEG;
    const u = Math.min(89, live.elev + extra.elev + aim.y * 1.5 + Math.sin(t * 0.23) * s * 0.8) * DEG;
    const d = live.dist * extra.dolly * (1 + o * 0.12) + Math.cos(t * 0.13) * s * 0.2;
    look.set(live.tgtX, live.tgtY + extra.rise, live.tgtZ);
    cam.position.set(Math.cos(u) * Math.sin(c), Math.sin(u), Math.cos(u) * Math.cos(c)).multiplyScalar(d).add(look);
    cam.lookAt(look);
    cam.rotateZ(live.roll * DEG);
    const fov = (2 * Math.atan(Math.tan(((live.fov + fovKick) * DEG) / 2) * (1 + o * 0.35))) / DEG;
    const film = -(live.pan * Math.max(0, 1 - o)) * Math.tan((fov * DEG) / 2) * cam.aspect * cam.getFilmWidth();
    const tall = sz.width < 600 && sz.height > sz.width * 1.15;
    const short = tall ? MU.clamp((1.9 - sz.height / sz.width) / 0.12, 0, 1) : 0;
    const narrow = tall ? MU.clamp((390 - sz.width) / 30, 0, 1) : 0;
    const v = (live.panY * (1 + live.lowerShort * short + live.lowerNarrow * narrow) * sz.height) / 2;
    const view = cam.view?.enabled ? cam.view : null;
    const b = view ? view.offsetY : 0;
    if ((view !== null && (view.fullWidth !== sz.width || view.fullHeight !== sz.height)) || Math.abs(cam.fov - fov) > 0.01 || Math.abs(cam.filmOffset - film) > 0.001 || Math.abs(b - v) > 0.5) {
      cam.fov = fov; cam.filmOffset = film;
      if (Math.abs(v) > 0.5) cam.setViewOffset(sz.width, sz.height, 0, v, sz.width, sz.height); else cam.clearViewOffset();
      cam.updateProjectionMatrix();
    }
  }
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), pn = new THREE.Vector3(), hit = new THREE.Vector3();
  function pointerFocus(cam, dt) { // Ry
    pointer.energy *= Math.exp(-dt * 0.8);
    cam.updateMatrixWorld();
    ray.setFromCamera(ndc.set(pointer.x, pointer.y), cam);
    plane.setFromNormalAndCoplanarPoint(pn.set(0, 1, 0).applyQuaternion(gridFrame.quaternion), gridFrame.position);
    const ok = ray.ray.intersectPlane(plane, hit) !== null;
    if (ok) {
      gridFrame.worldToLocal(hit);
      const e = Math.floor(hit.x / CELL) + 0.5;
      const n = Math.floor(-hit.z / CELL + flowState.travel / CELL) + 0.5;
      const jump = Math.abs(e - focus.x) > 3 || Math.abs(n - focus.y) > 3;
      focus.x = jump ? e : MU.damp(focus.x, e, 16, dt);
      focus.y = jump ? n : MU.damp(focus.y, n, 16, dt);
    }
    const on = ok && pointer.fine && pointer.open && pointer.energy > 0.05 && spot.index < 0;
    focus.amp = MU.damp(focus.amp, on ? live.grid : 0, 6, dt);
  }

  /* ------------------------------------------------------------ grid (Gb) */
  const gridGeo = new THREE.PlaneGeometry(36, 36, 144, 144);
  gridGeo.rotateX(-Math.PI / 2);
  const GRID_VS = `
  uniform float uTime;
  uniform float uWave;
  uniform float uCurl;
  uniform float uSize;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float h = sin(uTime * 0.9 + p.x * 0.22 + p.z * 0.18) * 0.45 * uWave;
    vec3 q = vec3(p.x, h, p.z);
    float k = uCurl * 6.2831853 / uSize;
    if (abs(k) > 1e-4) {
      float a = p.x * k;
      q = vec3(sin(a) / k - sin(a) * h, (1.0 - cos(a)) / k + cos(a) * h, p.z);
    }
    gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0);
  }
`;
  const GRID_FS = `
  uniform vec3 uLineDark;
  uniform vec3 uLineLight;
  uniform float uLight;
  uniform float uOpacity;
  uniform float uFlow;
  uniform float uCells;
  uniform float uCurl;
  uniform float uExtent;
  uniform vec2 uFocus;
  uniform float uFocusAmp;
  uniform vec3 uBlue;
  uniform vec2 uSpot;
  uniform float uSpotHalf;
  uniform float uSpotAmp;
  uniform float uTime;
  varying vec2 vUv;

  float sdPlus(vec2 p, float size, float thickness) {
    vec2 d = abs(p) - vec2(size, thickness);
    float h = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
    d = abs(p) - vec2(thickness, size);
    float v = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
    return min(h, v);
  }

  float grid(vec2 g) {
    vec2 f = fract(g);
    vec2 w = max(abs(dFdx(g)), abs(dFdy(g))) * 1.1;
    vec2 lines = abs(f - 0.5);
    vec2 aa = smoothstep(0.5 - w, 0.5 - w * 0.5, lines);
    return max(aa.x, aa.y);
  }

  void main() {
    vec2 g = (vUv - 0.5) * uCells;
    g.y += uFlow;

    float lineMask = grid(g);
    vec2 cell = floor(g / 2.0 + 0.5) * 2.0;
    float plus = 1.0 - smoothstep(0.0, max(fwidth(g.x), 0.01) * 1.2, sdPlus(g - cell, 0.2, 0.02));

    vec2 d = (vUv - 0.5) * 2.0;
    d.x *= 1.0 - clamp(uCurl, 0.0, 1.0) * 0.92;
    vec2 d4 = d * d * d * d;
    float r = mix(length(d), pow(d4.x + d4.y, 0.25), 1.0 - uExtent);
    float inner = uExtent * (0.3 + (1.0 - uExtent) * 0.7);
    float fade = 1.0 - smoothstep(inner, uExtent, r);

    vec3 color = mix(uLineDark, uLineLight, uLight);
    float lineAlpha = mix(0.4, 0.14, uLight);
    float plusAlpha = mix(0.9, 0.55, uLight);
    float a = max(lineMask * lineAlpha, plus * plusAlpha);

    float near = (1.0 - smoothstep(0.7, 3.0, length(g - uFocus))) * uFocusAmp;
    color = mix(color, uBlue, near);
    a = max(a, lineMask * near * 0.7);

    if (uSpotAmp > 0.001) {
      vec2 q = (vUv - 0.5) * uCells - uSpot;
      float dist = length(vec2(max(abs(q.x) - uSpotHalf, 0.0), q.y));
      float reach = uSpotAmp * 4.5;
      float lit = (1.0 - smoothstep(reach - 2.2, reach, dist)) * uSpotAmp;
      float signal = exp(-pow((dist - mod(uTime * 1.6, 6.0)) * 1.8, 2.0)) * smoothstep(0.7, 1.0, uSpotAmp);
      float on = max(lit, signal * 0.8);
      color = mix(color, uBlue, on);
      a = max(a, max(lineMask, plus) * on * 0.9);
    }

    gl_FragColor = vec4(color, a * fade * uOpacity);
    #include <colorspace_fragment>
  }
`;
  const gridU = {
    uTime: { value: 0 }, uWave: { value: 0 }, uCurl: { value: 0 }, uExtent: { value: 1 },
    uFocus: { value: new THREE.Vector2() }, uFocusAmp: { value: 0 }, uBlue: { value: new THREE.Color('#FF6A3D') },
    uSpot: { value: new THREE.Vector2() }, uSpotHalf: { value: 0 }, uSpotAmp: { value: 0 }, uSize: { value: 36 },
    uCells: { value: 24 }, uFlow: { value: 0 }, uLight: { value: 0 },
    uLineDark: { value: new THREE.Color('#FFF2E6') }, uLineLight: { value: new THREE.Color('#000000') },
  };
  const LAYER_OFFSETS = [-1, 0, 1];
  const gridGroup = new THREE.Group();
  const gridMeshes = LAYER_OFFSETS.map(() => {
    const m = new THREE.Mesh(gridGeo, new THREE.ShaderMaterial({
      uniforms: { ...gridU, uOpacity: { value: 1 } }, vertexShader: GRID_VS, fragmentShader: GRID_FS,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    m.frustumCulled = false;
    gridGroup.add(m);
    return m;
  });

  /* --------------------------------------------------------- sky (xx) */
  const SKY_VS = `
  varying vec3 vPosition;
  void main() {
    vPosition = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
  const SKY_FS = `
  uniform float uTime;
  uniform float uLight;
  uniform float uPhase;
  uniform vec3 uFirst;
  uniform vec3 uSecond;
  uniform vec3 uThird;
  uniform vec3 uFirstLight;
  uniform vec3 uSecondLight;
  uniform vec3 uThirdLight;
  varying vec3 vPosition;

  float mod289(float x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 perm(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float noise(vec3 p) {
    vec3 a = floor(p);
    vec3 d = p - a;
    d = d * d * (3.0 - 2.0 * d);
    vec4 b = a.xxyy + vec4(0.0, 1.0, 0.0, 1.0);
    vec4 k1 = perm(b.xyxy);
    vec4 k2 = perm(k1.xyxy + b.zzww);
    vec4 c = k2 + a.zzzz;
    vec4 k3 = perm(c);
    vec4 k4 = perm(c + 1.0);
    vec4 o1 = fract(k3 * (1.0 / 41.0));
    vec4 o2 = fract(k4 * (1.0 / 41.0));
    vec4 o3 = o2 * d.z + o1 * (1.0 - d.z);
    vec2 o4 = o3.yw * d.x + o3.xz * (1.0 - d.x);
    return o4.y * d.y + o4.x * (1.0 - d.y);
  }

  mat2 rotate2D(float a) {
    return mat2(cos(a), -sin(a), sin(a), cos(a));
  }

  void main() {
    vec3 p = vPosition * 0.03;
    float n = noise(p + uTime);
    vec2 uv = rotate2D(n) * p.xy * 0.05;

    float l = smoothstep(0.15, 0.85, uLight);
    float via = sin(3.14159 * l) * 0.5;
    vec3 first = mix(uFirst, uFirstLight, l);
    vec3 second = mix(uSecond, uSecondLight, l);
    vec3 third = mix(mix(uThird, uThirdLight, l), uFirst, via);

    float s = 0.5 + 0.5 * sin(uv.x * 25.0 + uPhase);
    vec3 col = mix(third, first, smoothstep(0.42, 0.78, s));
    col = mix(col, second, smoothstep(0.8, 0.99, s));

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;
  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, toneMapped: false,
    uniforms: {
      uTime: { value: 0 }, uLight: { value: live.light }, uPhase: { value: live.sky },
      uFirst: { value: new THREE.Color('#FF5B2F') }, uSecond: { value: new THREE.Color('#F8E9DC') }, uThird: { value: new THREE.Color('#170404') },
      uFirstLight: { value: new THREE.Color('#F6E4D5') }, uSecondLight: { value: new THREE.Color('#FCFAF7') }, uThirdLight: { value: new THREE.Color('#F5EEE7') },
    },
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(64, 64, 32), skyMat);
  sky.frustumCulled = false; sky.renderOrder = -10;

  /* --------------------------------------------------------- dust (_x) */
  const motion = { screens: 0, velocity: 0 }; // sx
  const BOX = new THREE.Vector3(26, 15, 26), COUNT = 1800, RUSH = 2.2, SCROLL_RUSH = 6.5;
  const pos = new Float32Array(COUNT * 3), seed = new Float32Array(COUNT);
  for (let e = 0; e < COUNT; e++) {
    const t = 17 + e * 4;
    pos[e * 3] = (hash(t) * 2 - 1) * BOX.x; pos[e * 3 + 1] = (hash(t + 1) * 2 - 1) * BOX.y; pos[e * 3 + 2] = (hash(t + 2) * 2 - 1) * BOX.z;
    seed[e] = hash(t + 3);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  dustGeo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const dustMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uProj: { value: 1 }, uSize: { value: 0.07 }, uTravel: { value: 0 }, uCenter: { value: new THREE.Vector3() },
      uBox: { value: BOX }, uDark: { value: new THREE.Color('#FFE4CF') }, uLight: { value: new THREE.Color('#FF6A3D') },
      uLightMix: { value: 0 }, uOpacity: { value: 0 },
    },
    vertexShader: `
  attribute float aSeed;
  uniform float uTime;
  uniform float uProj;
  uniform float uSize;
  uniform float uTravel;
  uniform vec3 uCenter;
  uniform vec3 uBox;
  varying float vAlpha;
  void main() {
    vec3 p = position;
    p.y += uTime * (0.04 + aSeed * 0.06);
    p.x += sin(uTime * 0.1 + aSeed * 30.0) * 0.5;
    p.z += uTravel;
    vec3 d = mod(p - uCenter + uBox, 2.0 * uBox) - uBox;
    vec4 mv = modelViewMatrix * vec4(uCenter + d, 1.0);
    float depth = -mv.z;
    vec3 e = abs(d) / uBox;
    float edge = 1.0 - smoothstep(0.6, 1.0, max(e.x, max(e.y, e.z)));
    vAlpha = edge * smoothstep(1.0, 3.5, depth) * (0.6 + 0.4 * sin(uTime * 0.8 + aSeed * 40.0));
    gl_PointSize = min(uSize * (0.5 + aSeed) * uProj / max(depth, 0.1), 90.0);
    gl_Position = projectionMatrix * mv;
  }
`,
    fragmentShader: `
  uniform vec3 uDark;
  uniform vec3 uLight;
  uniform float uLightMix;
  uniform float uOpacity;
  varying float vAlpha;
  void main() {
    float a = smoothstep(0.5, 0.12, length(gl_PointCoord - 0.5)) * vAlpha * uOpacity;
    if (a < 0.004) discard;
    gl_FragColor = vec4(mix(uDark, uLight, uLightMix), a);
    #include <colorspace_fragment>
  }
`,
    transparent: true, depthWrite: false,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  const dustState = { travel: 0 };

  /* ------------------------------------------------------ exhibits (ox/rx) */
  const EX_DEPTH = 0.08, EX_BEZEL = 0.06;
  const X_AXIS = new THREE.Vector3(1, 0, 0);
  const FLAT = new THREE.Quaternion().setFromAxisAngle(X_AXIS, -Math.PI / 2);
  const exSpecs = WORK.map((data) => { const [w, h] = exhibitSize(data.device !== 'landscape'); return { data, width: w, height: h }; });
  function shadowTexture() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64;
    const g = c.getContext('2d');
    const r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, '#ffffff'); r.addColorStop(1, '#000000');
    g.setTransform(1, 0, 0, 0.25, 0, 0); g.fillStyle = r; g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }
  const shadowMap = shadowTexture();
  function cover(tex, w, h, aspect) { // $b
    const i = w / Math.max(h, 1);
    tex.repeat.set(i > aspect ? aspect / i : 1, i > aspect ? 1 : i / aspect);
    tex.offset.set((1 - tex.repeat.x) / 2, (1 - tex.repeat.y) / 2);
  }
  // Placeholder poster for a project (same proportions as the original screen recordings).
  function posterTexture(spec, i) {
    const portrait = spec.data.device !== 'landscape';
    const w = portrait ? 720 : 1280, h = portrait ? 1280 : 720;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    const lg = g.createLinearGradient(0, h, w, 0);
    lg.addColorStop(0, '#c41d0f'); lg.addColorStop(0.55, '#ff6a3d'); lg.addColorStop(1, '#ffebd9');
    g.fillStyle = lg; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 2;
    for (let x = 0; x <= w; x += 48) { g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, h); g.stroke(); }
    for (let y = 0; y <= h; y += 48) { g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(w, y + 0.5); g.stroke(); }
    g.fillStyle = '#ffffff';
    g.font = `500 ${Math.round(w * 0.028)}px "Geist Mono", monospace`;
    g.fillText(`${String(i + 1).padStart(2, '0')} / ${spec.data.group.toUpperCase()}`, w * 0.06, h * 0.1);
    g.font = `400 ${Math.round(w * (portrait ? 0.1 : 0.075))}px "42dot Sans Variable", sans-serif`;
    g.fillText(spec.data.name, w * 0.06, h * 0.9);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    cover(t, w, h, spec.width / spec.height);
    if (spec.data.image) {
      // Screenshot: drawn whole (contain) on the app's dark background once it loads.
      const img = new Image();
      img.onload = () => {
        g.fillStyle = '#0d1016'; g.fillRect(0, 0, w, h);
        const k = Math.min(w / img.naturalWidth, h / img.naturalHeight);
        const dw = img.naturalWidth * k, dh = img.naturalHeight * k;
        g.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
        t.needsUpdate = true;
        invalidate();
      };
      img.src = spec.data.image;
    }
    return t;
  }
  const SCREEN_VS = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
  const SCREEN_FS = `
  uniform sampler2D uMap;
  uniform float uHasMap;
  uniform float uDecode;
  uniform mat3 uMapTransform;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    vec2 m = (uMapTransform * vec3(vUv, 1.0)).xy;
    vec4 texel = texture2D(uMap, m);
    vec3 color = mix(vec3(1.0), texel.rgb, uHasMap);
    gl_FragColor = vec4(color, uOpacity);
    #include <colorspace_fragment>
  }
`;
  const exhibitsGroup = new THREE.Group();
  const media = exSpecs.map(() => ({ poster: null }));
  const exhibits = exSpecs.map((spec, index) => {
    const { width: c, height: l } = spec;
    const group = new THREE.Group();
    const boxMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.55, transparent: true });
    const box = new THREE.Mesh(new THREE.BoxGeometry(c, l, EX_DEPTH), boxMat);
    box.position.set(0, l / 2, -EX_DEPTH / 2);
    const uniforms = { uMap: { value: null }, uHasMap: { value: 0 }, uDecode: { value: 0 }, uMapTransform: { value: new THREE.Matrix3() }, uOpacity: { value: 0 } };
    const screenMat = new THREE.ShaderMaterial({ vertexShader: SCREEN_VS, fragmentShader: SCREEN_FS, uniforms, transparent: true });
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(c - EX_BEZEL * 2, l - EX_BEZEL * 2), screenMat);
    screen.position.set(0, l / 2, 0.002);
    screen.userData.exhibit = index;
    group.add(box, screen);
    const shadowMat = new THREE.MeshBasicMaterial({ color: '#3a0b0b', alphaMap: shadowMap, transparent: true, depthWrite: false });
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(c * 1.5, 2.4), shadowMat);
    shadow.renderOrder = -1;
    exhibitsGroup.add(group, shadow);
    return { group, shadow, boxMat, shadowMat, uniforms };
  });
  const tq = new THREE.Quaternion();
  function updateExhibits(t) { // rx
    exhibits.forEach((ex, i) => {
      const u = exhibitShow(i);
      ex.group.visible = ex.shadow.visible = u > 0.002;
      if (!ex.group.visible) return;
      const [d, f] = EX_SLOTS[i];
      onGrid(d, f, 0, t, ex.group.position);
      ex.group.quaternion.copy(gridFrame.quaternion).multiply(tq.setFromAxisAngle(X_AXIS, -(1 - u) * Math.PI / 2));
      onGrid(d, f, 0.01, t, ex.shadow.position);
      ex.shadow.quaternion.copy(gridFrame.quaternion).multiply(FLAT);
      ex.boxMat.opacity = MU.smoothstep(u, 0, 0.25);
      ex.shadowMat.opacity = 0.14 * u;
      ex.uniforms.uOpacity.value = MU.smoothstep(u, 0.1, 0.55);
      const v = media[i].poster;
      ex.uniforms.uMap.value = v; ex.uniforms.uHasMap.value = +!!v;
      if (v) { v.updateMatrix(); ex.uniforms.uMapTransform.value.copy(v.matrix); }
    });
  }
  let hoveredExhibit = -1;
  const exRay = new THREE.Raycaster(), exNdc = new THREE.Vector2();
  function updateExhibitManager(cam, dt) { // ox
    const cur = exhibitCurrent();
    exSpecs.forEach((spec, i) => {
      const a = exhibitShow(i);
      if ((a > 0 || (cur >= 0 && Math.abs(cur - i) <= 1)) && !media[i].poster) media[i].poster = posterTexture(spec, i);
    });
    let s = -1;
    if (pointer.moved && pointer.fine && pointer.open && exhibitsEnabled.enabled) {
      exRay.setFromCamera(exNdc.set(pointer.x, pointer.y), cam);
      const hitEx = exRay.intersectObjects(exhibitsGroup.children, true).find((e) => e.object.userData.exhibit !== undefined && exhibitShow(e.object.userData.exhibit) > 0.9);
      if (hitEx) s = hitEx.object.userData.exhibit;
    }
    if (s !== hoveredExhibit) {
      hoveredExhibit = s;
      if (s >= 0) html.style.cursor = 'pointer'; else html.style.removeProperty('cursor');
    }
    if (s >= 0) { const [x, z] = EX_SLOTS[s]; Object.assign(spot, { x, z, half: exSpecs[s].width / 2 }); }
    spot.index = s;
    spot.amount = MU.clamp(spot.amount + (s >= 0 ? dt / 0.6 : -dt / 0.45), 0, 1);
  }
  window.addEventListener('click', (e) => {
    const n = hoveredExhibit;
    if (!(exhibitsEnabled.enabled && n >= 0 && pointer.open)) return;
    const href = exSpecs[n].data.href;
    if (window.SiteNav?.go) window.SiteNav.go(href, { x: e.clientX, y: e.clientY });
    else if (href && href !== '#') window.location.assign(href);
  });

  /* ---------------------------------------------------------- tiles (Rb) */
  const TILE_COUNT = TILE_ICONS.length;
  const TILE_DEPTH = 0.24, TILE_LIFT = 0.15, TAU = Math.PI * 2;
  const tileGeo = new RoundedBoxGeometry(1, 1, TILE_DEPTH, 4, 0.06);
  const faceGeo = new THREE.PlaneGeometry(0.58, 0.58);
  function faceTexture() {
    const e = document.createElement('canvas'); e.width = 256; e.height = 256;
    const t = e.getContext('2d');
    const n = t.createLinearGradient(0, 256, 256, 0);
    n.addColorStop(0, '#e0351a'); n.addColorStop(0.5, COLORS.blue); n.addColorStop(0.85, '#ffd8bc'); n.addColorStop(1, '#ffffff');
    t.fillStyle = n; t.fillRect(0, 0, 256, 256);
    const r = new THREE.CanvasTexture(e); r.colorSpace = THREE.SRGBColorSpace; return r;
  }
  const side = new THREE.MeshPhysicalMaterial({ color: '#f0532f', roughness: 0.3, clearcoat: 0.8, envMapIntensity: 0.9 });
  const tileMats = [side, side, side, side, new THREE.MeshPhysicalMaterial({ map: faceTexture(), roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.06, envMapIntensity: 0.8 }), side];
  function iconTexture(name) {
    const t = document.createElement('canvas'); t.width = 256; t.height = 256;
    const n = t.getContext('2d');
    n.scale(256 / 24, 256 / 24); n.strokeStyle = '#ffffff'; n.lineWidth = 1.75; n.lineCap = 'round'; n.lineJoin = 'round';
    for (const p of ICONS[name]) n.stroke(new Path2D(p));
    const r = new THREE.CanvasTexture(t); r.colorSpace = THREE.SRGBColorSpace; r.anisotropy = 4; return r;
  }
  const MODES = ['orbit', 'drift', 'settle', 'board', 'stream', 'rise', 'stack', 'row', 'exhibit'];
  const SETTLE_CELLS = [[-4, -3], [-1, -4], [2, -3], [4, -1], [-3, 0], [0, -1], [3, 2], [-5, 2], [1, 2], [-2, 4], [4, 4], [-1, 1]];
  const Y_AXIS = new THREE.Vector3(0, 1, 0);
  const ringQ = new THREE.Quaternion(), faceQ = new THREE.Quaternion();
  const pose = { p: new THREE.Vector3(), q: new THREE.Quaternion(), scale: 1, show: 1 };
  const center = new THREE.Vector3(), tmp = new THREE.Vector3(), dummy = new THREE.Object3D(), camFloor = new THREE.Vector3();
  const FLOOR_DROP = 5;
  let ringAngle = 0;
  const euler = new THREE.Euler();
  const fwd = new THREE.Vector3(), eye = new THREE.Vector3(), sideV = new THREE.Vector3(), upV = new THREE.Vector3();
  const sstep = (e, t, n) => { const r = Math.min(1, Math.max(0, (n - e) / (t - e))); return r * r * (3 - 2 * r); };
  function cameraBasis() { // wb
    const e = live.azim * DEG, t = live.elev * DEG;
    fwd.set(-Math.cos(t) * Math.sin(e), -Math.sin(t), -Math.cos(t) * Math.cos(e));
    eye.set(live.tgtX, live.tgtY, live.tgtZ).addScaledVector(fwd, -live.dist);
  }
  function onCell(x, z, lift, t, out) { onGrid(x, z, lift, t, out.p); out.q.copy(gridFrame.quaternion).multiply(FLAT); } // Tb
  function tilePose(mode, i, t, r) { // Db
    if (mode === 'exhibit') { const [a, b] = SETTLE_CELLS[i % SETTLE_CELLS.length]; onCell((a + 0.5) * CELL, (b + 0.5) * CELL, TILE_LIFT, t, r); r.scale = 1; r.show = 0; return; }
    const rnd = (e) => hash(i * 11 + e);
    r.scale = 1; r.show = 1; center.set(live.tgtX, live.tgtY, live.tgtZ);
    switch (mode) {
      case 'orbit': {
        const e = live.ring;
        center.y += live.ringY;
        const a = (i / TILE_COUNT) * TAU + ringAngle;
        ringQ.setFromAxisAngle(X_AXIS, live.ringTilt * Math.PI / 180);
        tmp.set(Math.cos(a) * e, Math.sin(t * 0.7 + i * 1.3) * 0.2, Math.sin(a) * e * live.ringDepth);
        r.p.copy(tmp.applyQuaternion(ringQ)).add(center);
        dummy.position.copy(r.p); dummy.lookAt(camFloor); faceQ.copy(dummy.quaternion);
        dummy.lookAt(center); dummy.rotateY(Math.PI);
        r.q.copy(dummy.quaternion).slerp(faceQ, live.ringFace);
        const flip = sstep(0, 0.08, live.ringFace) * sstep(0, 0.08, 1 - live.ringFace);
        const front = live.ringFront * sstep(-0.35, 0.1, -Math.sin(a));
        r.scale = live.ringScale * (1 - flip * sstep(0.9, 1, -Math.sin(a))) * (1 - front);
        break;
      }
      case 'drift':
        r.p.set(center.x + (rnd(1) - 0.5) * 13 + Math.sin(t * 0.17 + i) * 0.5, center.y + (rnd(2) - 0.35) * 5.5 + Math.sin(t * 0.23 + i * 2.1) * 0.35, center.z + (rnd(3) - 0.5) * 11 + Math.cos(t * 0.14 + i * 2.7) * 0.5);
        r.q.setFromEuler(euler.set((rnd(4) - 0.5) * 0.7 + Math.sin(t * 0.15 + i) * 0.15, (rnd(5) - 0.5) * 1 + Math.sin(t * 0.12 + i * 1.7) * 0.2, Math.sin(t * 0.13 + i * 1.3) * 0.15));
        r.scale = 0.8 + rnd(6) * 0.45;
        break;
      case 'settle': { const [a, b] = SETTLE_CELLS[i % SETTLE_CELLS.length]; onCell((a + 0.5) * CELL, (b + 0.5) * CELL, TILE_LIFT, t, r); break; }
      case 'board': { const a = i % 4, b = Math.floor(i / 4); onCell((a - 1.5) * CELL, (b - 1.5) * CELL, TILE_LIFT, t, r); break; }
      case 'stream': {
        const e = ((t * 2.2 + (i / TILE_COUNT) * 30) % 30) / 30, a = 2.2 + rnd(7) * 1.8, o = i * 2.39996 + t * 0.08;
        cameraBasis(); sideV.crossVectors(fwd, Y_AXIS).normalize(); upV.crossVectors(sideV, fwd);
        r.p.copy(eye).addScaledVector(fwd, 3 + e * 30).addScaledVector(sideV, Math.cos(o) * a).addScaledVector(upV, Math.sin(o) * a);
        dummy.position.copy(r.p); dummy.lookAt(eye); dummy.rotateZ(o * 0.3); r.q.copy(dummy.quaternion);
        r.scale = 1.1; r.show = sstep(0, 0.12, e) * (1 - sstep(0.75, 1, e));
        break;
      }
      case 'rise': {
        const e = ((t * 0.6 + (i / TILE_COUNT) * 13) % 13) / 13, a = i * 2.39996, o = 1.4 + rnd(8) * 5;
        r.p.set(center.x + Math.cos(a) * o, center.y - 4.5 + e * 13, center.z + Math.sin(a) * o * 0.7);
        cameraBasis(); dummy.position.copy(r.p); dummy.lookAt(eye); dummy.rotateZ(Math.sin(t * 0.25 + i) * 0.2); r.q.copy(dummy.quaternion);
        r.show = sstep(0, 0.15, e) * (1 - sstep(0.75, 1, e));
        break;
      }
      case 'stack': {
        const e = Math.floor(i / 4), a = ((i % 4) - 1.5) * CELL;
        onCell(e === 1 ? CELL / 2 : a, e === 0 ? CELL / 2 : e === 1 ? a : -CELL / 2, TILE_LIFT + (e - 1) * LAYER_GAP * live.layers, t, r);
        break;
      }
      case 'row': {
        const e = i % 2, a = ((Math.floor(i / 2) * 3 + e * CELL + flowState.travel) % 18) - 9 + CELL / 2;
        onCell(e === 0 ? -CELL / 2 : CELL / 2, a, TILE_LIFT, t, r);
        r.show = 1 - sstep(6, 9, Math.abs(a));
        break;
      }
    }
  }
  const tilesState = Array.from({ length: TILE_COUNT }, (e, t) => ({
    weights: Object.fromEntries(MODES.map((m) => [m, 0])), scale: 0,
    delay: 0.5 * (0.75 * (t / (TILE_COUNT - 1)) + 0.25 * hash(t * 5 + 1)), arc: 0.25 + hash(t * 5 + 2) * 0.45,
    started: false, hover: 0,
  }));
  const ringState = { angle: 0, pace: 0, revolve: null };
  const tileGroups = [], tileBodies = [];
  const tilesRoot = new THREE.Group();
  TILE_ICONS.forEach((name) => {
    const g = new THREE.Group();
    const body = new THREE.Mesh(tileGeo, tileMats);
    const face = new THREE.Mesh(faceGeo, new THREE.MeshBasicMaterial({ map: iconTexture(name), transparent: true, toneMapped: false }));
    face.position.set(0, 0, 0.122);
    g.add(body, face); tilesRoot.add(g); tileGroups.push(g); tileBodies.push(body);
  });
  const chip = { index: -1, x: 0, y: 0, show: 0 }; // Wy
  const acc = new THREE.Vector3(), accQ = new THREE.Quaternion(), wobble = new THREE.Quaternion(), toCam = new THREE.Vector3(), proj = new THREE.Vector3();
  const tileRay = new THREE.Raycaster(), tileNdc = new THREE.Vector2();
  let hoveredTile = -1;
  const wrapAngle = (e) => e - TAU * Math.round(e / TAU);
  function updateTiles(cam, t, dt, sz) {
    camFloor.copy(cam.position); camFloor.y -= FLOOR_DROP;
    const { from, to } = transition;
    let m = 0;
    for (const k of MODES) m += Math.abs(to[k] - from[k]);
    m = Math.min(1, m / 2);
    const snap = nav.snap; nav.snap = false;
    const rv = Math.abs(to.ringFront - from.ringFront) * TAU * transition.way;
    const dv = snap || ringState.revolve === null ? 0 : wrapAngle(rv - ringState.revolve);
    ringState.revolve = rv;
    ringState.pace = snap ? live.ringPace : MU.damp(ringState.pace, live.ringPace + (dt > 0 ? dv / dt : 0), 1.8, dt);
    ringState.angle = (ringState.angle + ringState.pace * dt) % TAU;
    ringAngle = ringState.angle;
    tilesState.forEach((st, n) => {
      const g = tileGroups[n];
      const k = sstep(0, 1, (transition.t - st.delay) / 0.5);
      acc.set(0, 0, 0);
      let wsum = 0, total = 0, sc = 0;
      for (const mode of MODES) {
        const target = from[mode] + (to[mode] - from[mode]) * k;
        const w = (st.weights[mode] = st.started && !snap ? MU.damp(st.weights[mode], target, 3.5, dt) : target);
        if (w < 1e-4) continue;
        tilePose(mode, n, t, pose);
        const ww = w * Math.max(pose.show, 0.001);
        acc.addScaledVector(pose.p, ww);
        if (wsum === 0) accQ.copy(pose.q); else accQ.slerp(pose.q, ww / (wsum + ww));
        wsum += ww; total += w; sc += w * pose.scale * pose.show;
      }
      st.started = true;
      if (wsum > 0) acc.divideScalar(wsum);
      const lift = Math.sin(Math.PI * k) * m;
      acc.y += lift * st.arc;
      const target = total > 0 ? sc / total : 0;
      st.scale = snap ? target : MU.damp(st.scale, target, 3, dt);
      st.hover = MU.damp(st.hover, +(n === hoveredTile), 8, dt);
      toCam.copy(cam.position).sub(acc).normalize();
      acc.addScaledVector(toCam, st.hover * 0.6);
      g.position.copy(acc);
      g.quaternion.copy(accQ).multiply(wobble.setFromAxisAngle(X_AXIS, lift * (n % 2 === 0 ? 0.25 : -0.25)));
      g.scale.setScalar(Math.max(st.scale * (1 + st.hover * 0.14), 0.001));
      g.updateMatrixWorld();
    });
    hoveredTile = -1;
    if (pointer.moved && pointer.fine && pointer.open) {
      tileRay.setFromCamera(tileNdc.set(pointer.x, pointer.y), cam);
      let best = Infinity;
      tileBodies.forEach((b, n) => {
        if (tilesState[n].scale < 0.4) return;
        const h = tileRay.intersectObject(b, false)[0];
        if (h && h.distance < best) { best = h.distance; hoveredTile = n; }
      });
    }
    chip.show = MU.damp(chip.show, +(hoveredTile >= 0), 10, dt);
    if (hoveredTile >= 0) {
      proj.copy(tileGroups[hoveredTile].position).project(cam);
      chip.index = hoveredTile; chip.x = ((proj.x + 1) / 2) * sz.width; chip.y = ((1 - proj.y) / 2) * sz.height;
    }
  }

  scene.add(sky, gridGroup, dust, exhibitsGroup, tilesRoot);

  /* ------------------------------------------------- stage loop (SpaceStage) */
  const target = { ...DEFAULTS };
  const overrideFrame = { ...DEFAULTS };
  const isTall = (w, h) => h > w * 1.15;
  function drift(screens, d, dir, tall) { // A
    const i = Math.min(d, 7), a = tall ? 0.55 : 1, o = tall ? 1.6 : 1;
    return {
      azim: (i * dir * 3.2 + Math.sin(screens * 1.05) * 7 + Math.sin(screens * 0.43 + 1) * 5) * a,
      elev: (i * 0.5 + Math.sin(screens * 0.74 + 2) * 3) * o,
      dolly: (1 - i * 0.022) * (1 + Math.sin(screens * 0.84 + 0.5) * 0.06),
      rise: Math.sin(screens * 0.66) * 0.35 * o,
    };
  }
  const chipEl = document.querySelector('.chip-label');
  const chipIndex = chipEl?.querySelector('.label__index');
  const chipText = chipEl?.querySelector('.label__text');
  let chipShown = -1, chipOpacity = '', chipTransform = '';
  function updateChipLabel() { // SpaceStage E
    if (!chipEl) return;
    if (chip.index !== chipShown && chip.index >= 0) {
      chipShown = chip.index;
      chipIndex.textContent = String((chipShown % TILE_ICONS.length) + 1).padStart(2, '0');
      chipText.textContent = ICON_LABELS[TILE_ICONS[chipShown % TILE_ICONS.length]];
    }
    const d = chip.show.toFixed(3);
    if (d !== chipOpacity) chipEl.style.opacity = chipOpacity = d;
    if (d === '0.000') return;
    const f = `translate3d(${chip.x + 26}px, ${chip.y - 44}px, 0)`;
    if (f !== chipTransform) chipEl.style.transform = chipTransform = f;
  }
  const page = document.querySelector('.page');
  function updateTone() { // main.js H(): page tone follows the scene light
    if (!html.classList.contains('is-menu-open')) page?.classList.toggle('is-light', live.light > 0.5);
  }

  // Adaptive DPR (SpaceStage PerformanceMonitor: factor 1 → steps of .1, dpr rounded to .25).
  const perf = { frames: [], averages: [], index: 0, factor: 1, refresh: 0 };
  function monitor(now) {
    perf.frames.push(now);
    const span = perf.frames[perf.frames.length - 1] - perf.frames[0];
    if (span < 250) return;
    const fps = Math.round((perf.frames.length / span) * 1000);
    perf.refresh = Math.max(perf.refresh, fps);
    perf.averages[perf.index++ % 10] = fps;
    perf.frames = [];
    if (perf.averages.length < 10) return;
    const [lo, hi] = perf.refresh > 100 ? [60, 100] : [40, 60];
    const up = perf.averages.filter((e) => e >= hi).length, down = perf.averages.filter((e) => e < lo).length;
    if (up > 7.5) perf.factor = Math.min(1, perf.factor + 0.1);
    if (down > 7.5) perf.factor = Math.max(0, perf.factor - 0.1);
    perf.averages = [];
    const next = Math.max(1, Math.round((1 + (MAX_DPR - 1) * perf.factor) * 4) / 4);
    if (next !== dpr) { dpr = next; renderer.setPixelRatio(dpr); resize(); }
  }

  // Reduced motion: render on demand (scroll / resize keep it alive for 1.5s), otherwise every frame.
  const demand = reducedMotion();
  let awakeUntil = 0, raf = 0;
  function invalidate() { awakeUntil = performance.now() + 1500; if (demand && !raf) raf = requestAnimationFrame(frame); }
  window.addEventListener('scroll', invalidate, { passive: true });

  const clock = new THREE.Clock();
  let ready = false;
  function frame(now) {
    raf = 0;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    const tall = isTall(size.width, size.height);
    const tl = tall ? timelines.mobile : timelines.desktop;
    const y = nav.preview ?? window.scrollY;
    tl.sample(y, target, transition);
    if (nav.preview !== null && nav.overrides) {
      Object.assign(target, nav.overrides); Object.assign(overrideFrame, target);
      transition.from = overrideFrame; transition.to = overrideFrame; transition.t = 1; transition.drift = 0; transition.way = 0;
    }
    const screens = window.scrollY / viewportH();
    if (nav.snap) { Object.assign(live, target); motion.screens = screens; motion.velocity = 0; } else dampParams(target, dt);
    const raw = dt > 0 ? (screens - motion.screens) / dt : 0;
    motion.velocity = MU.damp(motion.velocity, MU.clamp(raw, -4, 4), 6, dt);
    motion.screens = screens;
    updateGrid(dt, motion.velocity);
    const kick = Math.min(Math.abs(motion.velocity), 3) * 0.8;
    rigCamera(camera, size, drift(y / viewportH(), transition.drift, transition.dir, tall), t, dt, kick);
    pointerFocus(camera, dt);

    // sky
    skyMat.uniforms.uTime.value = t * 0.04; skyMat.uniforms.uLight.value = live.light; skyMat.uniforms.uPhase.value = live.sky;
    sky.position.copy(camera.position);
    // grid
    gridGroup.position.copy(gridFrame.position); gridGroup.quaternion.copy(gridFrame.quaternion);
    gridU.uTime.value = t; gridU.uWave.value = live.wave; gridU.uCurl.value = live.curl; gridU.uExtent.value = live.extent;
    gridU.uFocus.value.set(focus.x, focus.y); gridU.uFocusAmp.value = focus.amp;
    gridU.uSpot.value.set(spot.x / CELL, -spot.z / CELL); gridU.uSpotHalf.value = spot.half / CELL; gridU.uSpotAmp.value = spot.amount * live.grid;
    gridU.uLight.value = live.light; gridU.uFlow.value = flowState.travel / CELL;
    LAYER_OFFSETS.forEach((e, n) => {
      const m = gridMeshes[n], extra = e !== 0;
      m.position.y = e * LAYER_GAP * live.layers;
      m.visible = !extra || live.layers > 0.01;
      m.material.uniforms.uOpacity.value = live.grid * (extra ? live.layers * 0.8 : 1);
    });
    // dust
    dustState.travel += (live.rush * RUSH + motion.velocity * SCROLL_RUSH) * dt;
    const du = dustMat.uniforms;
    du.uTime.value = t; du.uProj.value = (size.height * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360));
    du.uTravel.value = dustState.travel; du.uCenter.value.copy(camera.position); du.uLightMix.value = live.light; du.uOpacity.value = live.dust * (1 - live.light * 0.45);
    // exhibits + tiles
    updateExhibits(t);
    updateExhibitManager(camera, dt);
    updateTiles(camera, t, dt, size);

    renderer.render(scene, camera);
    updateChipLabel();
    updateTone();
    if (!ready) { ready = true; requestAnimationFrame(() => stage.classList.add('is-ready')); }
    if (!demand) { monitor(now); raf = requestAnimationFrame(frame); }
    else if (performance.now() < awakeUntil) raf = requestAnimationFrame(frame);
  }
  renderer.compileAsync(scene, camera).catch((e) => console.error('Shader warm-up failed', e)).finally(() => {
    if (demand) invalidate(); else raf = requestAnimationFrame(frame);
  });

  /* ------------------------------------------- exhibit cursor (ContactDialog sr) */
  const cursorEl = document.querySelector('.exhibit-cursor');
  if (cursorEl) {
    const tgt = { x: 0, y: 0 }, cur = { x: 0, y: 0, amount: 0 };
    let lastIndex = -1;
    window.addEventListener('pointermove', (e) => { tgt.x = e.clientX; tgt.y = e.clientY; }, { passive: true });
    const tick = () => {
      const s = spot.amount;
      if (s > 0 || cur.amount > 0) {
        if (cur.amount === 0) Object.assign(cur, tgt);
        cur.x += (tgt.x - cur.x) * 0.22; cur.y += (tgt.y - cur.y) * 0.22;
        cursorEl.style.opacity = String(s);
        cursorEl.style.visibility = s > 0.01 ? 'visible' : 'hidden';
        cursorEl.style.transform = `translate(${cur.x + 18}px, ${cur.y + 18}px)`;
      }
      cur.amount = s;
      if (spot.index !== lastIndex) { if (spot.index >= 0) window.SiteNav?.scrambleLabel?.(cursorEl); lastIndex = spot.index; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------- public API */
  window.SpaceStage = {
    live,
    preview(y, overrides = null) { nav.preview = y; nav.overrides = y === null ? null : overrides; invalidate(); },
    snap() { nav.snap = true; invalidate(); },
    invalidate,
    // Diagnostics: average CPU+GPU cost of one render (ms), measured with gl.finish().
    bench(n = 30) {
      const gl = renderer.getContext();
      const t0 = performance.now();
      for (let i = 0; i < n; i++) { renderer.render(scene, camera); gl.finish(); }
      return (performance.now() - t0) / n;
    },
  };
  window.dispatchEvent(new CustomEvent('spacestage:ready'));
}
