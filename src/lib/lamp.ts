/**
 * The lamp, and the wax inside it.
 *
 * The wax is simulated (see lava-sim.ts): a few hundred particles of sticky, viscous wax.
 * Pass by pass it travels the lamp, up and then down: two small blobs first, then a big
 * one that takes the shape of a letter on its way and runs into the wax at the far end.
 * This file builds the points a letter is filled with (a glyph inflated into a balloon
 * letter), runs one simulation per lamp, and paints it in 3D: the particles are splatted
 * into a field and smoothed, the field is seen through the glass as through a lens, and
 * the wax is lit as a soft solid, by the room from the front and by the bulb from below.
 *
 * `scene.draw(ctx, t)` runs every lamp forward to `t`, so it must be called with times that
 * go forward (it starts over if one goes back). For a GIF, a scene built with `loop` runs
 * one pass before 0 and blends the last moments of the period into the first, so that the
 * file loops with no jump.
 *
 * Lamps come in several shapes. A shape is a half-width profile of the glass plus the
 * metal parts around it; the wax is kept inside the profile, so it fills any outline.
 */

import {
  LavaSim,
  SLOT,
  DT,
  WaxDrawer,
  DistanceMap,
  blurGrid,
  letterPoints,
  puffMask,
  WAX_LEVEL,
  type Glass,
  type Plan,
} from "./lava-sim";

export interface LampColors {
  wax: string;
  liquid: string;
  metal: string;
}

export type LampMode = "row" | "single";

export type ShapeId = "classic" | "cylinder" | "capsule" | "bulb" | "rocket" | "goblet";
/** A lamp shape, or "mixed" to give each lamp of a row a different one. */
export type LampShape = ShapeId | "mixed";

/** A typeface the letters can be set in, and how much its letters are inflated: a fat face needs less. */
export interface LetterFont {
  id: string;
  /** CSS font family (quoted as CSS wants it) and weight. */
  family: string;
  weight: string;
  /** Lamp units the strokes are fattened by, then thinned to their core by, then grown back by. */
  fatten: number;
  core: number;
  grow: number;
}

/** The rounded face every system has something close to. */
export const SYSTEM_ROUNDED: LetterFont = {
  id: "rounded",
  family: `"Arial Rounded MT Bold", "Helvetica Neue", Arial, sans-serif`,
  weight: "bold",
  fatten: 3,
  core: 9,
  grow: 15,
};

export interface SceneConfig {
  text: string;
  mode: LampMode;
  shape: LampShape;
  font: LetterFont;
  colors: LampColors;
  /** Seconds each pass takes: the wax going up, or coming down, with one letter. */
  letterSeconds: number;
}

// ── Geometry, in lamp units. Everything is drawn at `scale` pixels per unit. ──────

export const LW = 272;
export const LH = 470;
const CX = LW / 2;
const GLASS_TOP = 52;
const GLASS_BOTTOM = 358;
/** No glass is wider than this on either side of the centre line. */
const HW_MAX = 118;
const GAP = 14; // between lamps, in the row mode

// ── Colour helpers ────────────────────────────────────────────────────────────────

type RGB = [number, number, number];

function parse(hex: string): RGB {
  const h = hex.replace("#", "");
  const v = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

function mix(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

const css = (c: RGB, a = 1) =>
  `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

const BLACK: RGB = [0, 0, 0];
const WHITE: RGB = [255, 255, 255];
/** What the light of the bulb turns things towards. */
const HOT: RGB = [255, 214, 120];

// ── Small maths ───────────────────────────────────────────────────────────────────

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));

function smoothstep(a: number, b: number, x: number) {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

function unit(v: number[]) {
  const n = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / n, v[1] / n, v[2] / n];
}

// ── Shapes ────────────────────────────────────────────────────────────────────────

/** An elliptical corner: how far it eats into the width, and how far along the height. */
interface Corner {
  rx: number;
  ry: number;
}

interface ShapeDef {
  id: ShapeId;
  /** Half-width of the glass at `n`, 0 at the top of the glass and 1 at the bottom. */
  base(n: number): number;
  top: Corner;
  bottom: Corner;
  /** Cap above the glass: half-widths of its lower and upper edge, height, y of its lower edge. */
  cap: { w: number; top: number; h: number; y: number };
  /** Foot below the glass: where it starts relative to the glass bottom, and its half-widths. */
  foot: { dy: number; top: number; bottom: number };
  /**
   * The letter: its cap height as a fraction of the glass height, small enough for it to
   * travel, and the height (likewise) at which it is made to fit the width of the glass.
   */
  letter: { cy: number; cap: number };
}

export const SHAPES: ShapeDef[] = [
  {
    id: "classic",
    base: (n) => 70 + 40 * n,
    top: { rx: 10, ry: 10 },
    bottom: { rx: 22, ry: 22 },
    cap: { w: 76, top: 20, h: 52, y: GLASS_TOP + 6 },
    foot: { dy: -14, top: 104, bottom: 130 },
    letter: { cy: 0.4, cap: 0.42 },
  },
  {
    id: "cylinder",
    base: () => 86,
    top: { rx: 12, ry: 12 },
    bottom: { rx: 20, ry: 20 },
    cap: { w: 96, top: 30, h: 46, y: GLASS_TOP + 6 },
    foot: { dy: -14, top: 98, bottom: 128 },
    letter: { cy: 0.45, cap: 0.44 },
  },
  {
    id: "capsule",
    base: () => 90,
    top: { rx: 90, ry: 90 },
    bottom: { rx: 90, ry: 90 },
    cap: { w: 44, top: 26, h: 34, y: GLASS_TOP + 14 },
    foot: { dy: -14, top: 46, bottom: 118 },
    letter: { cy: 0.45, cap: 0.4 },
  },
  {
    id: "bulb",
    base: (n) => 44 + 70 * smoothstep(0, 0.62, n),
    top: { rx: 14, ry: 20 },
    bottom: { rx: 114, ry: 70 },
    cap: { w: 60, top: 26, h: 46, y: GLASS_TOP + 8 },
    foot: { dy: -22, top: 72, bottom: 112 },
    letter: { cy: 0.5, cap: 0.38 },
  },
  {
    id: "rocket",
    base: (n) => 50 + 64 * smoothstep(0.02, 0.9, n),
    top: { rx: 50, ry: 90 },
    bottom: { rx: 16, ry: 16 },
    cap: { w: 50, top: 6, h: 56, y: GLASS_TOP + 10 },
    foot: { dy: -14, top: 100, bottom: 128 },
    letter: { cy: 0.5, cap: 0.36 },
  },
  {
    id: "goblet",
    base: (n) => 112 - 56 * n,
    top: { rx: 12, ry: 12 },
    bottom: { rx: 24, ry: 30 },
    cap: { w: 98, top: 34, h: 42, y: GLASS_TOP + 6 },
    foot: { dy: -16, top: 60, bottom: 126 },
    letter: { cy: 0.5, cap: 0.4 },
  },
];

const SHAPE_BY_ID = new Map(SHAPES.map((s) => [s.id, s]));

const GLASS_H = GLASS_BOTTOM - GLASS_TOP;

function corner(base: number, d: number, c: Corner) {
  if (d >= c.ry) return base;
  const k = (c.ry - d) / c.ry;
  return base - c.rx + c.rx * Math.sqrt(Math.max(0, 1 - k * k));
}

/** Half-width of the glass at height `y`, corners included. */
function hwAt(shape: ShapeDef, y: number) {
  const base = shape.base(clamp((y - GLASS_TOP) / GLASS_H));
  const hw = Math.min(
    corner(base, y - GLASS_TOP, shape.top),
    corner(base, GLASS_BOTTOM - y, shape.bottom),
  );
  return Math.max(0, hw);
}

const glasses = new Map<ShapeId, Glass>();

/** The inside of a shape's glass, as the simulation wants it. */
function glassOf(shape: ShapeDef): Glass {
  let g = glasses.get(shape.id);
  if (!g) {
    const hw = new Float32Array(GLASS_H + 1);
    for (let k = 0; k <= GLASS_H; k++) hw[k] = hwAt(shape, GLASS_TOP + k);
    glasses.set(shape.id, (g = { cx: CX, top: GLASS_TOP, bottom: GLASS_BOTTOM, hw }));
  }
  return g;
}

const SAMPLES = 96;
const outlines = new Map<ShapeId, [number, number][]>();

/** The glass outline as points: down the left side, then back up the right. */
function outline(shape: ShapeDef) {
  let pts = outlines.get(shape.id);
  if (!pts) {
    const ys: number[] = [];
    // Denser at both ends, where the corners bend fastest.
    for (let i = 0; i <= SAMPLES; i++) ys.push(GLASS_TOP + (GLASS_H * (1 - Math.cos((Math.PI * i) / SAMPLES))) / 2);
    pts = [
      ...ys.map((y): [number, number] => [CX - hwAt(shape, y), y]),
      ...[...ys].reverse().map((y): [number, number] => [CX + hwAt(shape, y), y]),
    ];
    outlines.set(shape.id, pts);
  }
  return pts;
}

/** The glass outline as an SVG path, in a 240×320 box, for the shape picker. */
export function shapeIcon(id: ShapeId) {
  const shape = SHAPE_BY_ID.get(id)!;
  return (
    outline(shape)
      .map(([x, y], i) => `${i ? "L" : "M"}${(x - CX + 120).toFixed(1)} ${(y - GLASS_TOP + 7).toFixed(1)}`)
      .join("") + "Z"
  );
}

// ── The letter, as points for the wax to fill ─────────────────────────────────────

const X0 = CX - HW_MAX;
const Y0 = GLASS_TOP;
const BOX_W = HW_MAX * 2;
const BOX_H = GLASS_H;

/** Pixels per lamp unit of the glyph mask. Independent of the scene scale. */
const MASK_SCALE = 0.75;
/** Points are kept this far in from the edge of the glyph: the drawn wax reaches past them. */
const INSET = 3;
/** Letters are never squeezed narrower than this; past it they shrink instead. */
const MIN_SQUEEZE = 0.62;

const glyphs = new Map<string, Float32Array>();

function getGlyph(shape: ShapeDef, font: LetterFont, ch: string): Float32Array {
  const key = `${shape.id}|${font.id}|${ch}`;
  let pts = glyphs.get(key);
  if (!pts) glyphs.set(key, (pts = makeGlyph(ch, shape, font)));
  return pts;
}

/**
 * The letter as a balloon: the glyph, its strokes fattened, thinned to their core and grown
 * back, so that it comes out round at every corner and end, with its holes (the inside of an
 * A, an R) still open; then the points of a lattice that fill it.
 */
function makeGlyph(ch: string, shape: ShapeDef, font: LetterFont): Float32Array {
  const FONT = font.family;
  const FATTEN = font.fatten;
  const PUFF_CORE = font.core;
  const PUFF_GROW = font.grow;
  const pw = Math.ceil(BOX_W * MASK_SCALE);
  const ph = Math.ceil(BOX_H * MASK_SCALE);
  const canvas = document.createElement("canvas");
  canvas.width = pw;
  canvas.height = ph;
  const g = canvas.getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, pw, ph);

  const capHeight = BOX_H * shape.letter.cap;
  const size = capHeight / 0.72;
  const centre = Y0 + BOX_H * shape.letter.cy;

  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  g.font = `${font.weight} ${size * MASK_SCALE}px ${FONT}`;
  const width = g.measureText(ch).width / MASK_SCALE;

  // Fitted to the glass where the letter is made to fit, with room for the inflation.
  let room = Infinity;
  for (let k = -2; k <= 2; k++) room = Math.min(room, hwAt(shape, centre + (k / 8) * capHeight) * 2);
  const fit = Math.min(1, (room - 40 - 2 * (PUFF_GROW - PUFF_CORE)) / Math.max(1, width));
  const sx = Math.max(MIN_SQUEEZE, fit);
  const shrink = fit / sx;

  g.font = `${font.weight} ${size * shrink * MASK_SCALE}px ${FONT}`;
  const cap = g.measureText("H").actualBoundingBoxAscent;

  g.save();
  g.translate(pw / 2, (centre - Y0) * MASK_SCALE + cap / 2);
  g.scale(sx, 1);
  g.fillStyle = "#fff";
  g.fillText(ch, 0, 0);
  g.strokeStyle = "#fff";
  g.lineJoin = "round";
  g.lineWidth = FATTEN * MASK_SCALE;
  g.strokeText(ch, 0, 0);
  g.restore();

  const data = g.getImageData(0, 0, pw, ph).data;
  const mask = new Uint8Array(pw * ph);
  for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4] > 127 ? 1 : 0;
  const puffed = puffMask(mask, pw, ph, PUFF_CORE * MASK_SCALE, PUFF_GROW * MASK_SCALE);
  return letterPoints(puffed, pw, ph, MASK_SCALE, X0, Y0, INSET);
}

// ── The scene ─────────────────────────────────────────────────────────────────────

interface Lamp {
  shape: ShapeDef;
  sim: LavaSim;
  x: number;
  y: number;
  /** For a looping scene: the wax just before 0, to blend the end of the period into. */
  before: { t: number; snap: ReturnType<LavaSim["snapshot"]> }[];
}

export interface Scene {
  width: number;
  height: number;
  /** Seconds after which the message starts over. */
  period: number;
  draw(ctx: CanvasRenderingContext2D, t: number): void;
}

export interface SceneOptions {
  /** Run one pass before 0 and blend the end of the period into its start, for a GIF. */
  loop?: boolean;
}

/** Row mode wraps whole words where it can, at most this many lamps to a row. */
export const MAX_PER_ROW = 6;

export function layoutRows(text: string, perRow = MAX_PER_ROW): string[] {
  const rows: string[] = [];
  let row = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    let w = word;
    while (w.length > perRow) {
      if (row) { rows.push(row); row = ""; }
      rows.push(w.slice(0, perRow));
      w = w.slice(perRow);
    }
    if (row && row.length + 1 + w.length > perRow) { rows.push(row); row = ""; }
    row = row ? `${row} ${w}` : w;
  }
  if (row) rows.push(row);
  return rows;
}

export function sceneSize(cfg: Pick<SceneConfig, "text" | "mode">) {
  if (cfg.mode === "single") return { cols: 1, rows: 1 };
  const rows = layoutRows(cfg.text);
  return { cols: Math.max(1, ...rows.map((r) => r.length)), rows: Math.max(1, rows.length) };
}

/**
 * The letters a single lamp carries, one per pass. Passes go up and down in turn, so an odd
 * number of letters gets one more pass with no letter, which brings the wax back down.
 */
function singlePasses(text: string) {
  const letters = [...text.toUpperCase().replace(/\s+/g, " ").trim()];
  if (letters.length === 0) letters.push(" ");
  if (letters.length % 2) letters.push(" ");
  return letters;
}

/** Seconds after which a message starts over, without building it. */
export function scenePeriod(cfg: Pick<SceneConfig, "text" | "mode" | "letterSeconds">) {
  const passes = cfg.mode === "single" ? singlePasses(cfg.text).length : 2;
  return passes * cfg.letterSeconds;
}

/** How far a lamp is behind the one on its left, in passes: a word is written, not flashed. */
const WRITE_LAG = 0.012;
/** Lamp seconds over which the end of a looping scene is blended into its start. */
const BLEND = 1.2;
/** The glass as a lens: what is in the middle looks this much narrower than it is wide. */
const LENS = 0.86;
/** Radius of the tube a stroke of a letter is, in lamp units: wax this far in from its edge is as thick as it gets, nearly. */
const TUBE = 20;

// Light: the room, from the upper left in front of the glass, and the bulb, from below.
const KEY = unit([-0.45, -0.6, 0.66]);
const BULB = unit([0, 0.8, 0.6]);

export function buildScene(cfg: SceneConfig, scale: number, opts: SceneOptions = {}): Scene {
  const text = cfg.text.toUpperCase();
  const pickShape = (index: number) =>
    cfg.shape === "mixed" ? SHAPES[index % SHAPES.length] : SHAPE_BY_ID.get(cfg.shape)!;

  const lamps: Lamp[] = [];
  const addLamp = (passes: string[], shape: ShapeDef, offset: number, x: number, y: number) => {
    const plan: Plan = {
      count: passes.length,
      offset,
      targets: (pass) => (passes[pass] === " " ? null : getGlyph(shape, cfg.font, passes[pass])),
    };
    lamps.push({ shape, sim: new LavaSim(glassOf(shape), plan), x, y, before: [] });
  };

  if (cfg.mode === "single") {
    addLamp(singlePasses(text), pickShape(0), 0, 0, 0);
  } else {
    // A lamp to a letter: it carries its letter up, and back down.
    const rows = layoutRows(text);
    rows.forEach((row, r) => {
      const pad = ((Math.max(...rows.map((x) => x.length)) - row.length) * (LW + GAP)) / 2;
      [...row].forEach((ch, c) => {
        if (ch !== " ") addLamp([ch, ch], pickShape(lamps.length), -c * WRITE_LAG, pad + c * (LW + GAP), r * (LH + GAP));
      });
    });
  }

  const period = scenePeriod(cfg);
  /** Lamp seconds per second of the page. */
  const pace = SLOT / cfg.letterSeconds;
  const lampPeriod = period * pace;
  const { cols, rows } = sceneSize(cfg);
  const width = cols * LW + (cols - 1) * GAP;
  const height = rows * LH + (rows - 1) * GAP;

  if (opts.loop) {
    // Run the pass before 0, so that the start is what the end of a period looks like,
    // and keep its last moments to blend the end of the period into.
    for (const lamp of lamps) {
      lamp.sim.startAt(-SLOT);
      for (let t = -SLOT; t < 0; t += DT) {
        lamp.sim.advanceTo(t);
        if (t >= -BLEND) lamp.before.push({ t, snap: lamp.sim.snapshot() });
      }
      lamp.sim.advanceTo(0);
    }
  }

  const wax = parse(cfg.colors.wax);
  const liquid = parse(cfg.colors.liquid);
  const metal = parse(cfg.colors.metal);
  // Wax is translucent: its thick middle glows a little lighter than its colour, its edges are
  // darker and lean towards the liquid's; the bulb under it warms it.
  const waxCore = mix(wax, WHITE, 0.14);
  const waxEdge = mix(mix(wax, liquid, 0.3), BLACK, 0.22);
  const waxHot = mix(wax, HOT, 0.6);
  const haloTint = mix(wax, HOT, 0.3);

  const pw = Math.ceil(BOX_W * scale);
  const ph = Math.ceil(BOX_H * scale);
  const waxCanvas = document.createElement("canvas");
  waxCanvas.width = pw;
  waxCanvas.height = ph;
  const waxCtx = waxCanvas.getContext("2d")!;
  const image = waxCtx.createImageData(pw, ph);
  const px = image.data;
  const field = new Float32Array(pw * ph);
  const other = new Float32Array(pw * ph);
  const seen = new Float32Array(pw * ph);
  const height3d = new Float32Array(pw * ph);
  const tmp3d = new Float32Array(pw * ph);
  const distance = new DistanceMap(pw, ph);
  const heightBlur = Math.max(2, Math.round(0.45 * TUBE * scale));
  // Smoothed over a few lamp units, so that the wax shows no grain and every edge is round.
  const drawer = new WaxDrawer(pw, ph, X0, Y0, scale, Math.max(1, Math.round(4.5 * scale)));
  const xs = new Float32Array(pw);
  const ys = new Float32Array(ph);
  for (let i = 0; i < pw; i++) xs[i] = X0 + (i + 0.5) / scale;
  for (let j = 0; j < ph; j++) ys[j] = Y0 + (j + 0.5) / scale;

  // How the glass shows the wax: every pixel looks at a point of the field nearer the middle
  // than itself (the glass and the liquid are a lens), and fades out at the walls.
  interface Lens {
    from: Int32Array;
    frac: Float32Array;
    clip: Float32Array;
  }
  const lenses = new Map<ShapeId, Lens>();
  const lensOf = (shape: ShapeDef): Lens => {
    let l = lenses.get(shape.id);
    if (!l) {
      const from = new Int32Array(pw * ph);
      const frac = new Float32Array(pw * ph);
      const clip = new Float32Array(pw * ph);
      for (let j = 0; j < ph; j++) {
        const hw = hwAt(shape, ys[j]);
        const top = clamp((ys[j] - GLASS_TOP) / 6);
        for (let i = 0; i < pw; i++) {
          const idx = j * pw + i;
          const wall = hw - Math.abs(xs[i] - CX);
          clip[idx] = wall <= 1 ? 0 : clamp((wall - 1) / 5) * top;
          const u = hw > 0 ? clamp((xs[i] - CX) / hw, -1, 1) : 0;
          const sx = CX + u * (LENS + (1 - LENS) * u * u) * hw;
          const f = clamp((sx - X0) * scale - 0.5, 0, pw - 1.001);
          const i0 = Math.floor(f);
          from[idx] = j * pw + i0;
          frac[idx] = f - i0;
        }
      }
      lenses.set(shape.id, (l = { from, frac, clip }));
    }
    return l;
  };

  /** Paints the wax of one lamp, at page time `t`, into `waxCanvas`. */
  function paintWax(lamp: Lamp, t: number) {
    const lt = t * pace;
    lamp.sim.advanceTo(lt);
    const sim = lamp.sim;

    drawer.draw(sim.x, sim.y, sim.look, sim.n, sim.drawMerges(), field);
    // Near the end of a looping period, the wax turns into what it was just before 0.
    const into = opts.loop ? smoothstep(lampPeriod - BLEND, lampPeriod, lt) : 0;
    if (into > 0 && lamp.before.length) {
      const want = lt - lampPeriod;
      let best = lamp.before[0];
      for (const b of lamp.before) if (Math.abs(b.t - want) < Math.abs(best.t - want)) best = b;
      const { xy, look, merges } = best.snap;
      drawer.draw(xy.subarray(0, sim.n), xy.subarray(sim.n), look, sim.n, merges, other);
      for (let i = 0; i < field.length; i++) field[i] += (other[i] - field[i]) * into;
    }

    // Through the glass: every pixel sees the wax a little nearer the middle, as through a lens.
    const lens = lensOf(lamp.shape);
    for (let idx = 0; idx < seen.length; idx++) {
      const a = lens.from[idx];
      seen[idx] = (field[a] * (1 - lens.frac[idx]) + field[a + 1] * lens.frac[idx]) * lens.clip[idx];
    }

    // How thick the wax is, as a solid, from how far each pixel is from the edge of the wax:
    // a stroke of a letter comes out a tube, a blob a dome, the pool a mound. Two blobs
    // pressed together each keep their own dome, with a fold between them.
    const dist = distance.compute(seen, WAX_LEVEL);
    for (let idx = 0; idx < seen.length; idx++) {
      const f = seen[idx];
      if (f < WAX_LEVEL) {
        tmp3d[idx] = 0;
        continue;
      }
      // The first pixel in is a whole pixel; the field tells how far into it the edge is.
      const d = (dist[idx] - 1 + clamp((f - WAX_LEVEL) / 0.15)) / scale;
      const u = Math.min(d, TUBE) / TUBE;
      tmp3d[idx] = TUBE * Math.sqrt(1 - (1 - u) * (1 - u)) + 0.35 * Math.max(0, d - TUBE);
    }
    // Smoothed over about half a tube, so that it is round all over: the distance to the edge
    // has a ridge down the middle of every shape, which would show as facets.
    height3d.set(tmp3d);
    blurGrid(height3d, pw, ph, heightBlur, tmp3d);

    for (let j = 0; j < ph; j++) {
      // The bulb lights the wax more the nearer it is to it.
      const heat = smoothstep(120, 350, ys[j]);
      const j0 = j > 0 ? j - 1 : 0;
      const j1 = j < ph - 1 ? j + 1 : ph - 1;
      for (let i = 0; i < pw; i++) {
        const idx = j * pw + i;
        const o = idx * 4;
        const f = seen[idx];
        const a = smoothstep(WAX_LEVEL - 0.035, WAX_LEVEL + 0.035, f);
        if (a <= 0) {
          // Just outside the wax, the light it gives off glows in the liquid.
          const g = f > 0.1 ? smoothstep(0.1, WAX_LEVEL, f) : 0;
          px[o] = haloTint[0];
          px[o + 1] = haloTint[1];
          px[o + 2] = haloTint[2];
          px[o + 3] = 255 * 0.2 * g * g;
          continue;
        }
        const i0 = i > 0 ? i - 1 : 0;
        const i1 = i < pw - 1 ? i + 1 : pw - 1;
        const h = height3d[idx];
        // The slope of the surface, unit for unit, and so which way it faces.
        let nx = -((height3d[j * pw + i1] - height3d[j * pw + i0]) * scale) / (i1 - i0);
        let ny = -((height3d[j1 * pw + i] - height3d[j0 * pw + i]) * scale) / (j1 - j0);
        const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
        nx *= inv;
        ny *= inv;
        const nz = inv;
        // Wax in a lamp shows no shine: it sits in a liquid that bends light nearly as it
        // does, so its surface hardly reflects, and the shine there is is on the glass. It
        // shows its shape by the light that goes through it: the thick middle of a blob glows,
        // its edges, where light crosses little wax, go dark and take the liquid's colour,
        // and the side towards the bulb is warmer. The room only shades it, softly.
        const key = Math.max(0, (nx * KEY[0] + ny * KEY[1] + nz * KEY[2] + 0.4) / 1.4);
        const fromBulb = Math.max(0, (nx * BULB[0] + ny * BULB[1] + nz * BULB[2] + 0.3) / 1.3) * (0.25 + 0.75 * heat);
        const edge = (1 - nz) * (1 - nz);
        const inner = smoothstep(0, 1.6 * TUBE, h);
        const base = mix(waxEdge, waxCore, inner);
        const lit = (0.74 + 0.26 * key) * (1 - 0.38 * edge);
        const glow = 0.4 * fromBulb * (1 - 0.6 * edge);
        px[o] = Math.min(255, base[0] * lit + waxHot[0] * glow);
        px[o + 1] = Math.min(255, base[1] * lit + waxHot[1] * glow);
        px[o + 2] = Math.min(255, base[2] * lit + waxHot[2] * glow);
        px[o + 3] = 255 * a * (0.8 + 0.2 * inner);
      }
    }
    waxCtx.putImageData(image, 0, 0);
  }

  // ── Static parts: path, gradients ─────────────────────────────────────────────

  function glassPath(ctx: CanvasRenderingContext2D, shape: ShapeDef) {
    const pts = outline(shape);
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  }

  function metalGradient(ctx: CanvasRenderingContext2D, x0: number, x1: number) {
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, css(mix(metal, BLACK, 0.6)));
    g.addColorStop(0.18, css(mix(metal, BLACK, 0.15)));
    g.addColorStop(0.3, css(mix(metal, WHITE, 0.55)));
    g.addColorStop(0.42, css(mix(metal, WHITE, 0.1)));
    g.addColorStop(0.7, css(metal));
    g.addColorStop(0.9, css(mix(metal, BLACK, 0.45)));
    g.addColorStop(1, css(mix(metal, BLACK, 0.7)));
    return g;
  }

  /** A filled ellipse: the round edge of something seen a little from above. */
  function ellipse(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
  }

  /** A streak of light down the glass, `from` to `to` units in from a wall (+1 left, -1 right). */
  function streak(ctx: CanvasRenderingContext2D, shape: ShapeDef, side: number, from: number, to: number, alpha: number) {
    const y1 = GLASS_TOP + 30;
    const y2 = GLASS_BOTTOM - 40;
    const g = ctx.createLinearGradient(0, y1, 0, y2);
    g.addColorStop(0, css(WHITE, 0));
    g.addColorStop(0.18, css(WHITE, alpha));
    g.addColorStop(0.75, css(WHITE, alpha * 0.8));
    g.addColorStop(1, css(WHITE, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    const steps = 18;
    for (let i = 0; i <= steps; i++) {
      const y = y1 + ((y2 - y1) * i) / steps;
      const x = CX - side * (hwAt(shape, y) - from);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
      const y = y1 + ((y2 - y1) * i) / steps;
      ctx.lineTo(CX - side * (hwAt(shape, y) - to), y);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawLamp(ctx: CanvasRenderingContext2D, lamp: Lamp, t: number) {
    const shape = lamp.shape;
    const { cap, foot } = shape;

    // Glow of the bulb, spilling out of the glass.
    const glow = ctx.createRadialGradient(CX, 270, 20, CX, 270, 250);
    glow.addColorStop(0, css(liquid, 0.38));
    glow.addColorStop(1, css(liquid, 0));
    ctx.fillStyle = glow;
    ctx.fillRect(-60, 0, LW + 120, LH);

    // The lamp's shadow on whatever it stands on.
    ctx.save();
    ctx.translate(CX, LH - 4);
    ctx.scale(1, 0.12);
    const shadow = ctx.createRadialGradient(0, 0, 10, 0, 0, foot.bottom + 26);
    shadow.addColorStop(0, css(BLACK, 0.55));
    shadow.addColorStop(1, css(BLACK, 0));
    ctx.fillStyle = shadow;
    ctx.fillRect(-foot.bottom - 30, -foot.bottom - 30, 2 * foot.bottom + 60, 2 * foot.bottom + 60);
    ctx.restore();

    // Foot and cap sit behind the glass so its edges tuck into them.
    const footTop = GLASS_BOTTOM + foot.dy;
    ctx.fillStyle = metalGradient(ctx, CX - foot.bottom - 5, CX + foot.bottom + 5);
    ctx.beginPath();
    ctx.moveTo(CX - foot.top, footTop);
    ctx.lineTo(CX + foot.top, footTop);
    ctx.lineTo(CX + foot.bottom, LH - 18);
    ctx.quadraticCurveTo(CX + foot.bottom + 4, LH - 2, CX + foot.bottom - 18, LH - 2);
    ctx.lineTo(CX - foot.bottom + 18, LH - 2);
    ctx.quadraticCurveTo(CX - foot.bottom - 4, LH - 2, CX - foot.bottom, LH - 18);
    ctx.closePath();
    ctx.fill();
    // Its top face, seen a little from above, and the band of shade under its rim.
    ctx.fillStyle = css(mix(metal, WHITE, 0.25));
    ellipse(ctx, CX, footTop, foot.top, 6);
    ctx.fill();
    ctx.fillStyle = css(BLACK, 0.25);
    ctx.fillRect(CX - foot.top - 6, footTop + 22, (foot.top + 6) * 2, 3);

    const capTop = cap.y - cap.h;
    const shoulder = capTop + Math.min(20, cap.h * 0.45);
    ctx.fillStyle = metalGradient(ctx, CX - cap.w, CX + cap.w);
    ctx.beginPath();
    ctx.moveTo(CX - cap.w, cap.y);
    ctx.lineTo(CX - cap.top, shoulder);
    ctx.quadraticCurveTo(CX - cap.top, capTop, CX, capTop);
    ctx.quadraticCurveTo(CX + cap.top, capTop, CX + cap.top, shoulder);
    ctx.lineTo(CX + cap.w, cap.y);
    ctx.closePath();
    ctx.fill();
    // The underside of the cap's rim, in its own shade.
    ctx.fillStyle = css(mix(metal, BLACK, 0.55));
    ellipse(ctx, CX, cap.y, cap.w, 5);
    ctx.fill();

    // Glass: liquid, the glow of the bulb in it, the wax through the lens, then the glass itself.
    ctx.save();
    glassPath(ctx, shape);
    ctx.clip();
    const body = ctx.createLinearGradient(0, GLASS_TOP, 0, GLASS_BOTTOM);
    body.addColorStop(0, css(mix(liquid, BLACK, 0.58)));
    body.addColorStop(0.65, css(mix(liquid, BLACK, 0.18)));
    body.addColorStop(1, css(mix(liquid, WHITE, 0.18)));
    ctx.fillStyle = body;
    ctx.fillRect(0, GLASS_TOP, LW, BOX_H);
    const bulbGlow = ctx.createRadialGradient(CX, GLASS_BOTTOM + 30, 10, CX, GLASS_BOTTOM + 30, 190);
    bulbGlow.addColorStop(0, css(mix(liquid, HOT, 0.6), 0.55));
    bulbGlow.addColorStop(1, css(liquid, 0));
    ctx.fillStyle = bulbGlow;
    ctx.fillRect(0, GLASS_TOP, LW, BOX_H);

    paintWax(lamp, t);
    ctx.drawImage(waxCanvas, X0, Y0, BOX_W, BOX_H);

    // The glass is a cylinder: darker where you look through more of it, at its sides.
    const side = ctx.createLinearGradient(CX - HW_MAX, 0, CX + HW_MAX, 0);
    side.addColorStop(0, css(BLACK, 0.5));
    side.addColorStop(0.17, css(BLACK, 0.06));
    side.addColorStop(0.42, css(WHITE, 0.05));
    side.addColorStop(0.75, css(BLACK, 0.04));
    side.addColorStop(1, css(BLACK, 0.58));
    ctx.fillStyle = side;
    ctx.fillRect(0, GLASS_TOP, LW, BOX_H);

    // Reflections: a sharp one near the left wall, a soft one near the right.
    streak(ctx, shape, 1, 11, 17, 0.42);
    streak(ctx, shape, 1, 21, 25, 0.12);
    streak(ctx, shape, -1, 16, 40, 0.09);
    ctx.restore();

    // The rim of the glass, catching the light on the left.
    glassPath(ctx, shape);
    const edge = ctx.createLinearGradient(CX - HW_MAX, 0, CX + HW_MAX, 0);
    edge.addColorStop(0, css(WHITE, 0.45));
    edge.addColorStop(0.5, css(WHITE, 0.12));
    edge.addColorStop(1, css(WHITE, 0.22));
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Where the glass meets the foot and the cap: the round lip of the glass.
    ctx.strokeStyle = css(WHITE, 0.16);
    ctx.lineWidth = 1.5;
    ellipse(ctx, CX, GLASS_BOTTOM - 3, hwAt(shape, GLASS_BOTTOM - 3), 4);
    ctx.stroke();
  }

  return {
    width: Math.round(width * scale),
    height: Math.round(height * scale),
    period,
    draw(ctx, t) {
      ctx.save();
      ctx.fillStyle = "#0a0a10";
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      for (const lamp of lamps) {
        ctx.save();
        ctx.scale(scale, scale);
        ctx.translate(lamp.x, lamp.y);
        drawLamp(ctx, lamp, t);
        ctx.restore();
      }
      ctx.restore();
    },
  };
}
