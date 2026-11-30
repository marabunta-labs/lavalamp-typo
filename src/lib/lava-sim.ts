/**
 * A lava lamp, simulated.
 *
 * The wax is a few hundred particles of a sticky, viscous fluid (double density
 * relaxation, after Clavet, Beaudoin and Poulin, 2005), and every particle carries a
 * temperature. Warm wax is lighter than the liquid and cold wax is heavier, so wax rises
 * when it is warmed, keeps together, pulls a neck behind it until it lets go, and stays
 * where it gets to until its temperature changes again. None of that is scripted: it is
 * what the particles do. The liquid itself turns over slowly, up the middle and down the
 * walls, and drags the wax with it.
 *
 * What is scripted is the heat, pass by pass (see `direct`). In a pass the wax that
 * travels goes from one end of the lamp to the other: up on even passes, down on odd ones.
 *
 *   1. Two small blobs go first, as in a real lamp: warmed off the pool, or chilled off
 *      the wax gathered under the top, they rise or fall on their own.
 *   2. Then the rest is let go as one big blob, and on its way it takes the shape of the
 *      letter: from then on it is held to points that fill the glyph, and those points
 *      travel the length of the lamp, slowly and never still.
 *   3. At the far end the letter lets go and runs into the wax that is already there:
 *      everything gathers under the top, or back into the pool.
 *
 * Time here is the lamp's own: a pass always takes `SLOT` seconds of it, however long the
 * page makes it last, so that the physics is tuned once.
 *
 * No DOM and no imports, so that it can be run and measured from a plain script.
 */

/** The inside of the glass, in lamp units; y grows downwards. */
export interface Glass {
  cx: number;
  top: number;
  bottom: number;
  /** Half-width of the glass at y = top + k, for k = 0 … bottom - top. */
  hw: Float32Array;
}

/** What a lamp shows, pass by pass. */
export interface Plan {
  /** Passes before the cycle repeats. Even passes go up and odd ones come down, so it is even. */
  count: number;
  /** Shift of this lamp's cycle, in passes. */
  offset: number;
  /** Points that fill the letter a pass carries (x, y, x, y, …, where the letter was drawn), or null. */
  targets(pass: number): Float32Array | null;
}

/** Rest distance between neighbouring particles of wax, in lamp units. */
export const SPACING = 9;
/** Seconds of lamp time that one pass takes. */
export const SLOT = 20;
/** Fixed step of the simulation, in seconds of lamp time. */
export const DT = 1 / 40;

/** Physical constants. Exported so that a script can tune them; nothing changes them at run time. */
export const PARAMS = {
  /** Interaction radius, as a multiple of the spacing. */
  reach: 2.2,
  /** Push between particles per unit of excess density, in lamp units per step. */
  stiffness: 0.9,
  /** Push that keeps particles from clumping, in lamp units per step. */
  nearStiffness: 1.8,
  /** Share of their velocity difference two touching particles lose per step. */
  viscosity: 0.08,
  /** Drag of the liquid, per second. */
  drag: 2.4,
  /**
   * How fast the liquid rises up the middle, lamp units per second. It turns over in two
   * cells, up the middle, out along the top, down the walls and in along the bottom.
   */
  flow: 8,
  /** Acceleration per unit of temperature away from neutral, lamp units per second². */
  buoyancy: 360,
  /** Rate at which wax takes the temperature of the liquid round it, per second. */
  ambient: 0.08,
  /** Rate at which touching wax evens out its temperature, per second: wax conducts heat poorly. */
  conduction: 0.1,
  /** Rate at which wax is warmed or chilled when it is let go, per second, and to what. */
  heat: 2.5,
  hot: 0.8,
  cold: 0.18,
  /** How fast a held particle is drawn to its point, per second. */
  hold: 7,
  /** Temperature of the liquid at the top and at the bottom: wax stays at the end it is at. */
  topTemp: 0.56,
  poolTemp: 0.4,
  /** Temperature the pool starts at. */
  startTemp: 0.32,
  /**
   * Surface tension of a blob on its own, per second: it draws its wax towards its middle,
   * which, the wax keeping its volume, rounds it. Smaller blobs are rounder, as real ones are.
   */
  rounding: 1.6,
  /**
   * Two blobs that touch do not run together at once: a film of liquid stays between them
   * and they press against each other, round, until it drains. Particles of different blobs
   * keep this far apart, and blobs merge after touching for this long, over this long.
   */
  contactGap: 1.15 * 9,
  mergeAfter: 1.3,
  mergeFor: 1.4,
};

// A pass, as fractions of its slot.
/** When each of the two small blobs that go first is let go. */
const BLOBS_AT = [0.04, 0.1];
/** When the big blob is let go, and how long the warming or chilling lasts. */
const LAUNCH_AT = 0.16;
const LAUNCH_FOR = 0.07;
/**
 * The big blob turns into the letter slowly, over FORM_FOR, each bit of wax going from where
 * it is in the blob to where it is in the letter; it carries the letter, and from MELT_AT
 * turns back into the round blob it was, which it is again by ARRIVE_AT, short of the far end.
 */
const FORM_AT = 0.22;
const FORM_FOR = 0.2;
const MELT_AT = 0.6;
const ARRIVE_AT = 0.74;
/** How long the blob takes to be let go of, after that: it floats or sinks the last bit on its own. */
const LETGO_FOR = 0.08;
/** Wax that travels every pass on top of the biggest letter, for the blobs that go first. */
const EXTRA_MIN = 36;
const EXTRA_SHARE = 0.25;
/** Wax a lamp with no letters at all moves every pass. */
const NO_LETTER_TRAVEL = 90;
/** Half-width of the convection cells: as wide as the widest glass. */
const HW_FLOW = 118;
/** Steps between two looks at which blobs have split and which are touching. */
const BODY_EVERY = 8;

const NEUTRAL = 0.5;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ease = (u: number) => {
  const t = clamp01(u);
  return t * t * (3 - 2 * t);
};
/** How far along its way the letter is: never quite stopped, slowest at both ends. */
const travel = (u: number) => {
  const t = clamp01(u);
  return 0.5 * t + 0.5 * t * t * (3 - 2 * t);
};

export function halfWidth(g: Glass, y: number) {
  const f = y - g.top;
  const last = g.hw.length - 1;
  if (f <= 0) return g.hw[0];
  if (f >= last) return g.hw[last];
  const k = Math.floor(f);
  const t = f - k;
  return g.hw[k] * (1 - t) + g.hw[k + 1] * t;
}

/** The density a particle has inside wax at rest: its neighbours on a hex lattice at SPACING. */
function latticeDensity(h: number) {
  let rho = 0;
  const reach = Math.ceil(h / SPACING) + 1;
  const row = (SPACING * Math.sqrt(3)) / 2;
  for (let j = -reach; j <= reach; j++) {
    for (let i = -reach; i <= reach; i++) {
      const r = Math.hypot((i + (j & 1) * 0.5) * SPACING, j * row);
      if (r > 0 && r < h) {
        const w = 1 - r / h;
        rho += w * w;
      }
    }
  }
  return rho;
}

/** Wax that never leaves the top of the lamp, as in the videos, where there nearly always is some. */
function topWaxFor(go: number) {
  return Math.max(40, Math.round(0.25 * go));
}

/** Particles a lamp needs for a plan: what travels, wax that always stays at the top, and a pool that always stays. */
export function waxFor(plan: Plan) {
  const go = travelFor(plan);
  return go + topWaxFor(go) + Math.max(60, Math.round(0.35 * go));
}

function travelFor(plan: Plan) {
  let most = 0;
  for (let p = 0; p < plan.count; p++) {
    const t = plan.targets(p);
    if (t) most = Math.max(most, t.length / 2);
  }
  return most ? most + Math.max(EXTRA_MIN, Math.round(EXTRA_SHARE * most)) : NO_LETTER_TRAVEL;
}

export class LavaSim {
  readonly n: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly temp: Float32Array;
  /** Seconds of lamp time. */
  time = 0;

  private readonly g: Glass;
  private readonly plan: Plan;
  /** Particles that travel every pass. */
  private readonly travel: number;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly ox: Float32Array;
  private readonly oy: Float32Array;
  private readonly rho: Float32Array;
  private readonly rhoN: Float32Array;
  private readonly accX: Float32Array;
  private readonly accY: Float32Array;
  private readonly hit: Uint8Array;
  private readonly rho0: number;
  private t0 = 0;

  private pairI = new Int32Array(0);
  private pairJ = new Int32Array(0);
  private pairW = new Float32Array(0);
  private pairQ = new Float32Array(0);
  private pairR = new Float32Array(0);
  private pairs = 0;

  private readonly cell: number;
  private readonly cols: number;
  private readonly rows: number;
  private readonly gx0: number;
  private readonly gy0: number;
  private readonly head: Int32Array;
  private readonly next: Int32Array;
  private readonly cellOf: Int32Array;

  // What the director has set up for the current pass.
  private passNo = Number.NaN;
  /** +1 when the wax goes up this pass, -1 when it comes down. */
  private dir = 1;
  private targets: Float32Array | null = null;
  private formed = false;
  /** Where the letter was drawn (the middle of its points), and where its middle goes from and to. */
  private letterY = 0;
  private fromY = 0;
  private toY = 0;
  /** How low and how high the letter's middle may go this pass. */
  private lowY = 0;
  private highY = 0;
  /** Where the letter's points are right now, relative to where it was drawn. */
  private shiftX = 0;
  private shiftY = 0;
  /** The middle of the letter as drawn, across; and where the blob was, across, when it began to change. */
  private letterX = 0;
  private startX = 0;
  /** How far the blob has turned into the letter, 0 to 1. */
  private morph = 0;
  /** Where each particle of the blob was, relative to its middle, when it began to change. */
  private readonly rel: Float32Array;
  /**
   * What each particle does this pass: 0 stays, 1 and 2 are the small blobs, 3 is the big
   * one; with no letter, 3, 4 and 5 are three medium ones. `launched` has a bit per group let go.
   */
  private readonly group: Uint8Array;
  private launched = 0;
  private readonly goal: Int32Array;
  private readonly held: Float32Array;
  /** The temperature each particle is being taken to, and how fast. */
  private readonly aim: Float32Array;
  private readonly rate: Float32Array;

  /** The settled lamp every run starts from: x, y and temperature. */
  private readonly rest: Float32Array;

  /**
   * Which blob each particle is part of, for the physics (`body`) and for drawing (`look`).
   * They differ only while two blobs are running together: the physics has made them one,
   * the drawing still shows two that a neck is growing between.
   */
  readonly body: Int32Array;
  readonly look: Int32Array;
  private labels = 0;
  /** Blobs running together: their looks, their bodies, and when they started. */
  private merging: { a: number; b: number; ba: number; bb: number; t: number }[] = [];
  /** How long each pair of blobs has been touching, by `key(a, b)`. */
  private touching = new Map<number, number>();
  private steps = 0;
  private readonly parent: Int32Array;
  private readonly restLabels: Int32Array;

  constructor(g: Glass, plan: Plan, n = waxFor(plan)) {
    this.g = g;
    this.plan = plan;
    this.n = n;
    this.travel = Math.min(travelFor(plan), n);
    const f = () => new Float32Array(n);
    this.x = f();
    this.y = f();
    this.temp = f();
    this.vx = f();
    this.vy = f();
    this.ox = f();
    this.oy = f();
    this.rho = f();
    this.rhoN = f();
    this.accX = f();
    this.accY = f();
    this.held = f();
    this.aim = f();
    this.rate = f();
    this.hit = new Uint8Array(n);
    this.group = new Uint8Array(n);
    this.goal = new Int32Array(n).fill(-1);
    this.next = new Int32Array(n);
    this.cellOf = new Int32Array(n);
    this.rel = new Float32Array(2 * n);
    this.body = new Int32Array(n);
    this.look = new Int32Array(n);
    this.parent = new Int32Array(n);
    this.restLabels = new Int32Array(n);

    const h = PARAMS.reach * SPACING;
    this.rho0 = latticeDensity(h);
    let widest = 0;
    for (let k = 0; k < g.hw.length; k++) widest = Math.max(widest, g.hw[k]);
    this.cell = h;
    this.gx0 = g.cx - widest - h;
    this.gy0 = g.top - h;
    this.cols = Math.ceil((2 * widest + 2 * h) / h) + 1;
    this.rows = Math.ceil((g.bottom - g.top + 2 * h) / h) + 1;
    this.head = new Int32Array(this.cols * this.rows);
    this.growPairs(n * 12);

    const top = Math.min(n, topWaxFor(this.travel));
    this.fillPool(n - top, top);
    // Let it settle, the pool cool and the wax at the top warm, and keep that as the start of every run.
    for (let i = 0; i < n; i++) this.aim[i] = i < n - top ? PARAMS.startTemp : PARAMS.topTemp;
    for (let k = 0; k < 40; k++) this.physics();
    this.vx.fill(0);
    this.vy.fill(0);
    this.rest = new Float32Array(3 * n);
    this.rest.set(this.x, 0);
    this.rest.set(this.y, n);
    this.rest.set(this.temp, 2 * n);
    this.restLabels.set(this.body);
    this.reset();
  }

  /** Blobs being drawn running together, and how far along each is, 0 to 1. */
  drawMerges() {
    return this.merging.map((m) => ({ a: m.a, b: m.b, w: clamp01((this.time - m.t) / PARAMS.mergeFor) }));
  }

  /** Starts over from the settled pool, at lamp time `t0`. */
  startAt(t0: number) {
    this.t0 = t0;
    this.reset();
  }

  /** Runs the lamp forward to lamp time `t`, or starts over first if `t` is in the past. */
  advanceTo(t: number) {
    if (t < this.time - DT) this.reset();
    while (this.time + DT * 0.5 <= t) this.step();
  }

  /** What is needed to draw this moment again later: positions, blobs, and the blobs running together. */
  snapshot() {
    const xy = new Float32Array(2 * this.n);
    xy.set(this.x, 0);
    xy.set(this.y, this.n);
    return { xy, look: this.look.slice(), merges: this.drawMerges() };
  }

  /** Where the letter of this pass is, relative to where it was drawn, and how formed it is: for checking it. */
  letterShift() {
    return { x: this.shiftX, y: this.shiftY, formed: this.formed, morph: this.morph };
  }

  private reset() {
    const n = this.n;
    this.x.set(this.rest.subarray(0, n));
    this.y.set(this.rest.subarray(n, 2 * n));
    this.temp.set(this.rest.subarray(2 * n, 3 * n));
    this.vx.fill(0);
    this.vy.fill(0);
    this.goal.fill(-1);
    this.group.fill(0);
    this.held.fill(0);
    this.body.set(this.restLabels);
    this.look.set(this.restLabels);
    this.labels = 2;
    this.merging = [];
    this.touching.clear();
    this.steps = 0;
    this.passNo = Number.NaN;
    this.time = this.t0;
  }

  /**
   * Lays the wax out on a hex lattice: `pool` particles from the bottom of the glass up, and
   * `top` from the top down, under the middle of it. They start as two blobs, 1 and 2.
   */
  private fillPool(pool: number, top: number) {
    const g = this.g;
    const pad = 0.45 * SPACING;
    const row = (SPACING * Math.sqrt(3)) / 2;
    let k = 0;
    const lay = (count: number, fromBottom: boolean, label: number, temp: number, widthShare: number) => {
      const end = k + count;
      for (let r = 0; k < end; r++) {
        const yy = fromBottom ? g.bottom - pad - r * row : g.top + pad + r * row;
        if (yy < g.top + pad || yy > g.bottom - pad) break;
        const hw = (halfWidth(g, yy) - pad) * widthShare;
        if (hw < 0) continue;
        const shift = (r & 1) * 0.5 * SPACING;
        const m = Math.floor((hw + shift) / SPACING);
        for (let i = -m; i <= m && k < end; i++) {
          const xx = g.cx + i * SPACING - shift;
          if (Math.abs(xx - g.cx) > hw) continue;
          this.x[k] = xx;
          this.y[k] = yy;
          this.temp[k] = temp;
          this.body[k] = label;
          k++;
        }
      }
      // A glass too small for the wax: put the rest in the middle, the physics spreads it.
      for (; k < end; k++) {
        this.x[k] = g.cx;
        this.y[k] = (g.top + g.bottom) / 2;
        this.temp[k] = temp;
        this.body[k] = label;
      }
    };
    lay(pool, true, 1, PARAMS.startTemp, 1);
    // The wax at the top hangs as a dome under the middle of it, not as a sheet across it.
    lay(top, false, 2, PARAMS.topTemp, 0.6);
    this.look.set(this.body);
  }

  private growPairs(size: number) {
    const grow = <T extends Int32Array | Float32Array>(a: T, make: (s: number) => T) => {
      const b = make(size);
      b.set(a.subarray(0, Math.min(a.length, size)) as never);
      return b;
    };
    this.pairI = grow(this.pairI, (s) => new Int32Array(s));
    this.pairJ = grow(this.pairJ, (s) => new Int32Array(s));
    this.pairW = grow(this.pairW, (s) => new Float32Array(s));
    this.pairQ = new Float32Array(size);
    this.pairR = new Float32Array(size);
  }

  private step() {
    this.direct();
    this.physics();
    this.time += DT;
    if (++this.steps % BODY_EVERY === 0) this.updateBodies(BODY_EVERY * DT);
  }

  private newLabel() {
    return ++this.labels;
  }

  private find(i: number) {
    const p = this.parent;
    while (p[i] !== i) {
      p[i] = p[p[i]];
      i = p[i];
    }
    return i;
  }

  /**
   * Keeps track of the blobs: a blob whose neck has broken is two blobs from then on; two
   * blobs that have touched for `mergeAfter` become one for the physics, and over `mergeFor`
   * for the drawing too. Wax held in a letter never merges: the letter would lose its shape.
   */
  private updateBodies(elapsed: number) {
    const { n, body, look, held, parent } = this;
    const P = this.pairs;
    const I = this.pairI;
    const J = this.pairJ;
    const R = this.pairR;
    const link = 0.95 * PARAMS.reach * SPACING;

    // Split: the connected parts of every blob.
    for (let i = 0; i < n; i++) parent[i] = i;
    for (let p = 0; p < P; p++) {
      const i = I[p];
      const j = J[p];
      if (body[i] !== body[j] || R[p] >= link) continue;
      const a = this.find(i);
      const b = this.find(j);
      if (a !== b) parent[a < b ? b : a] = a < b ? a : b;
    }
    const size = new Map<number, number>();
    for (let i = 0; i < n; i++) {
      const r = this.find(i);
      size.set(r, (size.get(r) ?? 0) + 1);
    }
    // The biggest part of a blob keeps its label; every other part gets a new one.
    const keeper = new Map<number, number>();
    for (let i = 0; i < n; i++) {
      const r = this.find(i);
      const best = keeper.get(body[i]);
      if (best === undefined || size.get(r)! > size.get(best)!) keeper.set(body[i], r);
    }
    const fresh = new Map<number, number>();
    for (let i = 0; i < n; i++) {
      const r = this.find(i);
      if (keeper.get(body[i]) === r) continue;
      let l = fresh.get(r);
      if (l === undefined) fresh.set(r, (l = this.newLabel()));
      body[i] = l;
      look[i] = l;
    }

    // Touching: blobs whose wax is within reach of each other's, and not held in a letter.
    const isHeld = new Set<number>();
    for (let i = 0; i < n; i++) if (held[i] > 0.02) isHeld.add(body[i]);
    const touch = new Set<number>();
    const reach = PARAMS.contactGap * 1.25;
    for (let p = 0; p < P; p++) {
      const a = body[I[p]];
      const b = body[J[p]];
      if (a === b || R[p] >= reach || isHeld.has(a) || isHeld.has(b)) continue;
      touch.add(a < b ? a * 65536 + b : b * 65536 + a);
    }
    const next = new Map<number, number>();
    for (const key of touch) next.set(key, (this.touching.get(key) ?? 0) + elapsed);
    this.touching = next;

    // Pairs that have touched long enough start to run together: over `mergeFor` they are
    // drawn to each other, the film between them gives way, and the neck between them grows.
    // The bigger blob takes the other in. A blob runs together with one other at a time.
    const count = new Map<number, number>();
    for (let i = 0; i < n; i++) count.set(body[i], (count.get(body[i]) ?? 0) + 1);
    const busy = new Set<number>();
    for (const m of this.merging) {
      busy.add(m.ba);
      busy.add(m.bb);
    }
    const lookOf = new Map<number, number>();
    for (let i = 0; i < n; i++) if (!lookOf.has(body[i])) lookOf.set(body[i], look[i]);
    for (const [key, t] of this.touching) {
      if (t < PARAMS.mergeAfter) continue;
      let a = Math.floor(key / 65536);
      let b = key % 65536;
      if (busy.has(a) || busy.has(b) || !count.has(a) || !count.has(b)) continue;
      if (count.get(b)! > count.get(a)!) [a, b] = [b, a];
      busy.add(a);
      busy.add(b);
      this.merging.push({ a: lookOf.get(a)!, b: lookOf.get(b)!, ba: a, bb: b, t: this.time });
      this.touching.delete(key);
    }

    // The ones that have run their course are one blob, for the physics and the drawing.
    const done = this.merging.filter((m) => this.time - m.t >= PARAMS.mergeFor);
    if (done.length) {
      this.merging = this.merging.filter((m) => this.time - m.t < PARAMS.mergeFor);
      for (const m of done) {
        for (let i = 0; i < n; i++) {
          if (body[i] === m.bb) body[i] = m.ba;
          if (look[i] === m.b) look[i] = m.a;
        }
        for (const o of this.merging) {
          if (o.a === m.b) o.a = m.a;
          if (o.b === m.b) o.b = m.a;
          if (o.ba === m.bb) o.ba = m.ba;
          if (o.bb === m.bb) o.bb = m.ba;
        }
      }
      this.merging = this.merging.filter((m) => m.a !== m.b && m.ba !== m.bb);
    }
  }

  /** How far two blobs have run together, 0 to 1, or -1 if they are not running together. */
  private joining(a: number, b: number) {
    for (const m of this.merging) {
      if ((m.ba === a && m.bb === b) || (m.ba === b && m.bb === a)) return clamp01((this.time - m.t) / PARAMS.mergeFor);
    }
    return -1;
  }

  /** The temperature of the liquid at height y. */
  private ambientAt(y: number) {
    const f = clamp01((y - this.g.top) / (this.g.bottom - this.g.top));
    return PARAMS.topTemp + (PARAMS.poolTemp - PARAMS.topTemp) * f;
  }

  /** What the heat does at the moment the lamp is at, and where the letter is. */
  private direct() {
    const plan = this.plan;
    const u = this.time / SLOT + plan.offset;
    const abs = Math.floor(u);
    const s = u - abs;
    if (abs !== this.passNo) this.enterPass(abs);

    const { n, y, group, goal, held, aim, rate } = this;
    const up = this.dir > 0;

    for (let i = 0; i < n; i++) {
      aim[i] = this.ambientAt(y[i]);
      rate[i] = PARAMS.ambient;
    }

    // Letting go: warming off the pool, or chilling off the top. A blob is a blob of its own
    // from the moment it is let go, so it comes away round, with no wax of the pool in it.
    const go = up ? PARAMS.hot : PARAMS.cold;
    const lets = (k: number, at: number) => {
      if (s < at || s >= at + LAUNCH_FOR) return;
      if (!(this.launched & (1 << k))) {
        this.launched |= 1 << k;
        const l = this.newLabel();
        for (let i = 0; i < n; i++) {
          if (group[i] !== k) continue;
          this.body[i] = l;
          this.look[i] = l;
        }
      }
      for (let i = 0; i < n; i++) {
        if (group[i] !== k) continue;
        aim[i] = go;
        rate[i] = PARAMS.heat;
      }
    };
    lets(1, BLOBS_AT[0]);
    lets(2, BLOBS_AT[1]);
    lets(3, LAUNCH_AT);
    // With no letter, the rest goes as three blobs, one after another.
    lets(4, LAUNCH_AT + 0.07);
    lets(5, LAUNCH_AT + 0.14);

    // The letter: grown out of the blob on the way, carried, melted back into a blob, let go.
    if (this.targets && !this.formed && s >= FORM_AT) this.formLetter();
    const k = clamp01((s - FORM_AT) / (ARRIVE_AT - FORM_AT));
    const into = ease((s - FORM_AT) / FORM_FOR);
    this.morph = into * (1 - ease((s - MELT_AT) / (ARRIVE_AT - MELT_AT)));
    this.shiftY = this.fromY + (this.toY - this.fromY) * travel(k) - this.letterY;
    this.shiftX =
      this.startX * (1 - into) + 3 * Math.sin(Math.PI * k) * Math.sin(2 * Math.PI * (0.8 * k + 0.1 * this.passNo));
    // Held from the start where it already is, so that nothing jumps; firmly once it is a letter.
    const grip =
      s < FORM_AT ? 0 : (0.4 + 0.6 * ease((s - FORM_AT) / (0.5 * FORM_FOR))) * (1 - ease((s - ARRIVE_AT) / LETGO_FOR));
    for (let i = 0; i < n; i++) {
      if (goal[i] < 0) {
        held[i] = 0;
        continue;
      }
      held[i] = grip;
      // Arriving: it takes the temperature that keeps it where it is going.
      if (s >= ARRIVE_AT) {
        aim[i] = up ? PARAMS.topTemp + 0.06 : PARAMS.poolTemp - 0.08;
        rate[i] = PARAMS.heat;
      }
    }
  }

  /**
   * A new pass: picks the wax that travels, nearest first to where it leaves from (the middle
   * of the top of the pool, or of the bottom of the wax under the top), and splits it into
   * the two small blobs that go first and the big one that becomes the letter.
   */
  private enterPass(abs: number) {
    const plan = this.plan;
    this.passNo = abs;
    const pass = ((abs % plan.count) + plan.count) % plan.count;
    this.dir = pass % 2 === 0 ? 1 : -1;
    this.targets = plan.targets(pass);
    this.formed = false;
    this.goal.fill(-1);
    this.group.fill(0);

    const { n, x, y, g, group } = this;
    const up = this.dir > 0;
    const mid = (g.top + g.bottom) / 2;
    const side: number[] = [];
    for (let i = 0; i < n; i++) if (up ? y[i] > mid : y[i] < mid) side.push(i);
    let edge = up ? g.bottom : g.top;
    for (const i of side) if (Math.abs(x[i] - g.cx) < 40) edge = up ? Math.min(edge, y[i]) : Math.max(edge, y[i]);
    const d = (i: number) => (x[i] - g.cx) ** 2 + (y[i] - edge) ** 2;
    side.sort((a, b) => d(a) - d(b) || a - b);

    const go = Math.min(this.travel, side.length);
    const need = this.targets ? Math.min(this.targets.length / 2, go) : 0;
    const extra = need ? go - need : Math.round(0.4 * go);
    const first = Math.round(extra / 2);
    // The two small blobs leave from either side of the middle, so that they go as two.
    const pick = (count: number, at: number, label: number) => {
      const free = side.filter((i) => group[i] === 0);
      const dd = (i: number) => (x[i] - at) ** 2 + (y[i] - edge) ** 2;
      free.sort((a, b) => dd(a) - dd(b) || a - b);
      for (let k = 0; k < Math.min(count, free.length); k++) group[free[k]] = label;
    };
    const spread = 0.45 * halfWidth(g, edge);
    pick(first, g.cx - spread, 1);
    pick(extra - first, g.cx + spread, 2);
    if (need) {
      pick(go - extra, g.cx, 3);
    } else {
      const third = Math.round((go - extra) / 3);
      pick(third, g.cx, 3);
      pick(third, g.cx - 0.6 * spread, 4);
      pick(go - extra - 2 * third, g.cx + 0.6 * spread, 5);
    }
    this.launched = 0;

    // The letter's middle goes from just clear of the end it leaves to just short of the other.
    const t = this.targets;
    if (t) {
      let lo = Infinity;
      let hi = -Infinity;
      for (let p = 1; p < t.length; p += 2) {
        lo = Math.min(lo, t[p]);
        hi = Math.max(hi, t[p]);
      }
      const half = (hi - lo) / 2;
      const span = g.bottom - g.top;
      this.letterY = (lo + hi) / 2;
      // Where the top of the pool will be: what stays of it on the way up, or what it will
      // have grown to, with the small blobs in it, on the way down; less the mound in its middle.
      let poolTop = g.bottom;
      if (up) {
        const pool: number[] = [];
        for (let i = 0; i < n; i++) if (y[i] > mid) pool.push(y[i]);
        pool.sort((a, b) => b - a);
        const keep = pool.length - go;
        poolTop = (keep > 0 ? pool[Math.min(pool.length - 1, keep - 1)] : g.bottom) - 12;
      } else {
        // On the way down the letter is carried right down onto the top of the pool's mound.
        for (let i = 0; i < n; i++) if (y[i] > mid && Math.abs(x[i] - g.cx) < 40) poolTop = Math.min(poolTop, y[i]);
      }
      // Where the bottom of the wax under the top is, in the middle.
      let capBottom = g.top;
      for (let i = 0; i < n; i++) {
        if (y[i] < mid && Math.abs(x[i] - g.cx) < 40 && !(group[i] && !up)) capBottom = Math.max(capBottom, y[i]);
      }
      let low = Math.min(g.bottom - 0.06 * span, poolTop + 10) - half;
      let high = Math.max(g.top + 0.05 * span, capBottom - 6) + half;
      if (low < high) low = high = (low + high) / 2;
      this.lowY = low;
      this.highY = high;
      // By the end it is a round blob again, and it stops just short of the wax it is going
      // to: it floats or sinks that last bit by itself, touches, and some time later merges.
      const r = Math.sqrt((need * SPACING * SPACING * 0.866) / Math.PI);
      const endUp = Math.min(low, capBottom + 4 + r);
      const endDown = Math.max(high, poolTop - r);
      this.fromY = up ? low : high;
      this.toY = up ? endUp : endDown;
    }
  }

  /** Gives every particle of the big blob one point of the letter, the nearest it can. */
  private formLetter() {
    const t = this.targets!;
    const { n, x, y, goal, group } = this;
    const chosen: number[] = [];
    for (let i = 0; i < n; i++) if (group[i] === 3) chosen.push(i);
    const m = Math.min(t.length / 2, chosen.length);
    chosen.length = m;
    // The letter takes shape where the blob has got to, and out of the shape the blob has.
    let bx = 0;
    let by = 0;
    if (m > 0) {
      for (const i of chosen) {
        bx += x[i];
        by += y[i];
      }
      bx /= m;
      by /= m;
      let lx = 0;
      for (let p = 0; p < m; p++) lx += t[2 * p];
      this.letterX = lx / m;
      this.fromY = Math.max(this.highY, Math.min(this.lowY, by));
      this.shiftY = this.fromY - this.letterY;
      this.startX = bx - this.letterX;
      this.shiftX = this.startX;
    }
    // The points as they are when the letter starts to form.
    const px = (p: number) => t[2 * p] + this.shiftX;
    const py = (p: number) => t[2 * p + 1] + (this.fromY - this.letterY);

    // Greedy: every point, the leading edge first, takes the nearest particle still free.
    const sign = this.dir;
    const pts = Array.from({ length: m }, (_, k) => k).sort((a, b) => sign * (t[2 * a + 1] - t[2 * b + 1]) || a - b);
    const taken = new Uint8Array(m);
    const owner = new Int32Array(m);
    for (const p of pts) {
      let best = -1;
      let bd = Infinity;
      for (let c = 0; c < m; c++) {
        if (taken[c]) continue;
        const i = chosen[c];
        const dd = (x[i] - px(p)) ** 2 + (y[i] - py(p)) ** 2;
        if (dd < bd) {
          bd = dd;
          best = c;
        }
      }
      taken[best] = 1;
      owner[p] = best;
    }
    // Then swap any two whose paths would cross, until none would.
    const cost = (p: number, c: number) => {
      const i = chosen[c];
      return (x[i] - px(p)) ** 2 + (y[i] - py(p)) ** 2;
    };
    for (let pass = 0; pass < 6; pass++) {
      let better = false;
      for (let a = 0; a < m; a++) {
        for (let b = a + 1; b < m; b++) {
          const ca = owner[a];
          const cb = owner[b];
          if (cost(a, cb) + cost(b, ca) < cost(a, ca) + cost(b, cb) - 1e-6) {
            owner[a] = cb;
            owner[b] = ca;
            better = true;
          }
        }
      }
      if (!better) break;
    }
    for (let p = 0; p < m; p++) goal[chosen[owner[p]]] = p;
    // Where each bit of wax is in the blob, from the middle the letter starts at: the letter
    // grows out of exactly this shape, and melts back into it.
    for (const i of chosen) {
      this.rel[2 * i] = x[i] - (this.letterX + this.startX);
      this.rel[2 * i + 1] = y[i] - this.fromY;
    }
    // The letter is one blob of its own from now on: it lets go of the wax it came out of.
    const l = this.newLabel();
    for (let p = 0; p < m; p++) {
      this.body[chosen[owner[p]]] = l;
      this.look[chosen[owner[p]]] = l;
    }
    this.formed = true;
  }

  private findPairs() {
    const { n, x, y, head, next, cellOf, cell, cols, rows, gx0, gy0 } = this;
    const h = PARAMS.reach * SPACING;
    const h2 = h * h;
    head.fill(-1);
    for (let i = 0; i < n; i++) {
      let c = Math.floor((x[i] - gx0) / cell);
      let r = Math.floor((y[i] - gy0) / cell);
      c = c < 0 ? 0 : c >= cols ? cols - 1 : c;
      r = r < 0 ? 0 : r >= rows ? rows - 1 : r;
      const k = r * cols + c;
      cellOf[i] = k;
      next[i] = head[k];
      head[k] = i;
    }
    let p = 0;
    for (let i = 0; i < n; i++) {
      const c = cellOf[i] % cols;
      const r = (cellOf[i] - c) / cols;
      for (let rr = r - 1; rr <= r + 1; rr++) {
        if (rr < 0 || rr >= rows) continue;
        for (let cc = c - 1; cc <= c + 1; cc++) {
          if (cc < 0 || cc >= cols) continue;
          for (let j = head[rr * cols + cc]; j !== -1; j = next[j]) {
            if (j <= i) continue;
            const dx = x[j] - x[i];
            const dy = y[j] - y[i];
            const d2 = dx * dx + dy * dy;
            if (d2 >= h2) continue;
            if (p >= this.pairI.length) this.growPairs(this.pairI.length * 2);
            this.pairI[p] = i;
            this.pairJ[p] = j;
            this.pairW[p] = 1 - Math.sqrt(d2) / h;
            p++;
          }
        }
      }
    }
    this.pairs = p;
  }

  /** One step of the wax itself: buoyancy, drag, viscosity, pressure, walls and heat. */
  private physics() {
    const { n, x, y, vx, vy, ox, oy, temp, held, goal } = this;
    const dt = DT;
    this.findPairs();
    const P = this.pairs;
    const I = this.pairI;
    const J = this.pairJ;
    const W = this.pairW;

    // Buoyancy, and the drag of the liquid, which pulls the wax along with the liquid's own
    // flow: two cells from the stream function psi = -amp sin(2 pi xi) sin(pi eta).
    const g = this.g;
    const cellW = 2 * HW_FLOW;
    const span = g.bottom - g.top;
    const amp = (PARAMS.flow * cellW) / (2 * Math.PI);
    for (let i = 0; i < n; i++) {
      const free = 1 - held[i];
      vy[i] += dt * PARAMS.buoyancy * (NEUTRAL - temp[i]) * free;
      const xi = (x[i] - (g.cx - HW_FLOW)) / cellW;
      const eta = clamp01((y[i] - g.top) / span);
      const sx = Math.sin(2 * Math.PI * xi);
      const cx = Math.cos(2 * Math.PI * xi);
      const ux = (-amp * sx * Math.cos(Math.PI * eta) * Math.PI) / span;
      const uy = (amp * cx * Math.sin(Math.PI * eta) * 2 * Math.PI) / cellW;
      const damp = 1 / (1 + (PARAMS.drag + 6 * held[i]) * dt);
      vx[i] = (vx[i] - ux * free) * damp + ux * free;
      vy[i] = (vy[i] - uy * free) * damp + uy * free;
    }

    // Viscosity: wax of one blob tends to move together; two blobs slide past each other.
    const visc = PARAMS.viscosity;
    const body = this.body;
    for (let p = 0; p < P; p++) {
      const i = I[p];
      const j = J[p];
      if (body[i] !== body[j]) continue;
      const f = 0.5 * visc * W[p];
      const dx = (vx[j] - vx[i]) * f;
      const dy = (vy[j] - vy[i]) * f;
      vx[i] += dx;
      vy[i] += dy;
      vx[j] -= dx;
      vy[j] -= dy;
    }

    for (let i = 0; i < n; i++) {
      ox[i] = x[i];
      oy[i] = y[i];
      x[i] += vx[i] * dt;
      y[i] += vy[i] * dt;
    }

    // Held wax is drawn to its point of the letter, which stirs a little, as liquid does.
    const t = this.targets;
    if (t) {
      const now = this.time;
      for (let i = 0; i < n; i++) {
        if (goal[i] < 0 || held[i] <= 0) continue;
        const k = goal[i];
        const tx0 = t[2 * k];
        const ty0 = t[2 * k + 1];
        // Between where it was in the blob and where it is in the letter, as far as the blob has turned.
        const m = this.morph;
        const ox0 = this.rel[2 * i] + (tx0 - this.letterX - this.rel[2 * i]) * m;
        const oy0 = this.rel[2 * i + 1] + (ty0 - this.letterY - this.rel[2 * i + 1]) * m;
        const tx = this.letterX + this.shiftX + ox0 + 1.3 * m * Math.sin(0.9 * now + ty0 * 0.04);
        const ty = this.letterY + this.shiftY + oy0 + 1.1 * m * Math.sin(0.7 * now + tx0 * 0.05);
        const a = 1 - Math.exp(-PARAMS.hold * held[i] * dt);
        x[i] += (tx - x[i]) * a;
        y[i] += (ty - y[i]) * a;
      }
    }

    this.round();
    this.relax();
    this.collide();

    for (let i = 0; i < n; i++) {
      let ux = (x[i] - ox[i]) / dt;
      let uy = (y[i] - oy[i]) / dt;
      if (this.hit[i]) {
        ux *= 0.6;
        uy *= 0.6;
      }
      const sp = Math.hypot(ux, uy);
      if (sp > 220) {
        ux *= 220 / sp;
        uy *= 220 / sp;
      }
      vx[i] = ux;
      vy[i] = uy;
    }

    this.heatUp();
  }

  /**
   * Double density relaxation: pressure keeps the wax at its density, and its lack at the
   * surface holds it together. Each blob is its own fluid: it only feels its own wax, and
   * another blob only as something to keep `contactGap` away from.
   */
  private relax() {
    const { n, x, y, rho, rhoN, accX, accY, body } = this;
    const h = PARAMS.reach * SPACING;
    const gap = PARAMS.contactGap;
    const P = this.pairs;
    const I = this.pairI;
    const J = this.pairJ;
    const Q = this.pairQ;
    const R = this.pairR;
    rho.fill(0);
    rhoN.fill(0);
    accX.fill(0);
    accY.fill(0);
    for (let p = 0; p < P; p++) {
      const i = I[p];
      const j = J[p];
      const dx = x[j] - x[i];
      const dy = y[j] - y[i];
      const r = Math.sqrt(dx * dx + dy * dy);
      R[p] = r;
      if (body[i] !== body[j]) {
        Q[p] = 0;
        if (r <= 1e-4 || r >= h) continue;
        // Two blobs keep apart by the film between them; running together, the film thins
        // and they are drawn in to each other's wax.
        const w = this.merging.length ? this.joining(body[i], body[j]) : -1;
        const keep = w < 0 ? gap : gap * (1 - 0.3 * w);
        let d = r < keep ? 0.25 * (keep - r) : 0;
        if (w > 0 && r > SPACING) d -= 0.06 * w * (r - SPACING) * (1 - r / h);
        if (d === 0) continue;
        accX[j] += (d * dx) / r;
        accY[j] += (d * dy) / r;
        accX[i] -= (d * dx) / r;
        accY[i] -= (d * dy) / r;
        continue;
      }
      const w = r < h ? 1 - r / h : 0;
      Q[p] = w;
      if (w > 0) {
        const w2 = w * w;
        rho[i] += w2;
        rho[j] += w2;
        rhoN[i] += w2 * w;
        rhoN[j] += w2 * w;
      }
    }
    const k = PARAMS.stiffness;
    const kn = PARAMS.nearStiffness;
    const rho0 = this.rho0;
    for (let p = 0; p < P; p++) {
      const w = Q[p];
      if (w <= 0) continue;
      const i = I[p];
      const j = J[p];
      const pres = 0.5 * k * (rho[i] + rho[j] - 2 * rho0);
      const presN = 0.5 * kn * (rhoN[i] + rhoN[j]);
      const d = 0.5 * (pres * w + presN * w * w);
      const r = R[p];
      let ux: number;
      let uy: number;
      if (r > 1e-4) {
        ux = (x[j] - x[i]) / r;
        uy = (y[j] - y[i]) / r;
      } else {
        const a = (i * 2.399963) % (2 * Math.PI);
        ux = Math.cos(a);
        uy = Math.sin(a);
      }
      accX[j] += d * ux;
      accY[j] += d * uy;
      accX[i] -= d * ux;
      accY[i] -= d * uy;
    }
    for (let i = 0; i < n; i++) {
      x[i] += accX[i];
      y[i] += accY[i];
    }
  }

  /**
   * Surface tension: every blob draws its wax towards its middle and so pulls itself round;
   * one resting on the bottom or against the top, gently, and one held in a letter only as
   * much as it is being let go of, so that a letter that is let go melts into a round blob.
   */
  private round() {
    const { n, x, y, body, held, g } = this;
    const sums = new Map<number, number[]>();
    const pad = 1.6 * SPACING;
    for (let i = 0; i < n; i++) {
      let s = sums.get(body[i]);
      if (!s) sums.set(body[i], (s = [0, 0, 0, 0, 0]));
      s[0] += x[i];
      s[1] += y[i];
      s[2]++;
      s[4] = Math.max(s[4], held[i]);
      if (y[i] < g.top + pad || y[i] > g.bottom - pad) s[3] = 1;
    }
    // The bottom and the top of a real lamp are dished, so wax resting on them slides to the middle.
    const slide = 1 - Math.exp(-0.25 * DT);
    for (let i = 0; i < n; i++) {
      const s = sums.get(body[i])!;
      if (s[3] === 1 && s[4] < 0.02) x[i] += (g.cx - s[0] / s[2]) * slide;
    }
    for (let i = 0; i < n; i++) {
      const s = sums.get(body[i])!;
      if (s[2] < 4 || s[4] > 0.98) continue;
      // A blob of 60 particles pulls itself round at `rounding`; smaller ones faster. Wax
      // resting on the bottom or against the top does it gently: a mound, a hanging dome.
      const k =
        PARAMS.rounding * Math.min(2, Math.sqrt(60 / s[2])) * (s[3] && s[4] < 0.02 ? 0.03 : 1) * (1 - s[4]);
      const a = 1 - Math.exp(-k * DT);
      x[i] += (s[0] / s[2] - x[i]) * a;
      y[i] += (s[1] / s[2] - y[i]) * a;
    }
  }

  /** Keeps the wax inside the glass. */
  private collide() {
    const { n, x, y, g, hit } = this;
    const pad = 0.45 * SPACING;
    for (let i = 0; i < n; i++) {
      let yy = y[i];
      if (yy < g.top + pad) yy = g.top + pad;
      else if (yy > g.bottom - pad) yy = g.bottom - pad;
      const hw = halfWidth(g, yy) - pad;
      let xx = x[i];
      if (hw <= 0) xx = g.cx;
      else if (xx < g.cx - hw) xx = g.cx - hw;
      else if (xx > g.cx + hw) xx = g.cx + hw;
      hit[i] = xx !== x[i] || yy !== y[i] ? 1 : 0;
      x[i] = xx;
      y[i] = yy;
    }
  }

  /** Heat: shared between touching wax, and taken to what the director aims at. */
  private heatUp() {
    const { n, temp, aim, rate } = this;
    const dt = DT;
    const kc = PARAMS.conduction * dt;
    const P = this.pairs;
    const I = this.pairI;
    const J = this.pairJ;
    const W = this.pairW;
    for (let p = 0; p < P; p++) {
      const i = I[p];
      const j = J[p];
      const d = (temp[j] - temp[i]) * kc * W[p] * 0.5;
      temp[i] += d;
      temp[j] -= d;
    }
    for (let i = 0; i < n; i++) temp[i] = clamp01(temp[i] + (aim[i] - temp[i]) * (1 - Math.exp(-rate[i] * dt)));
  }
}

// ── Drawing the wax ───────────────────────────────────────────────────────────────

/** Reach of a particle when the wax is drawn, as a multiple of the spacing. */
export const DRAW_REACH = 1.9;
/** The wax is where the drawn field is at least this. */
export const WAX_LEVEL = 0.45;

let interior = 0;
/** The field inside wax at rest, averaged over a cell of the lattice, so that it can be made 1. */
function interiorField() {
  if (interior) return interior;
  const R = DRAW_REACH * SPACING;
  const row = (SPACING * Math.sqrt(3)) / 2;
  const reach = Math.ceil(R / SPACING) + 2;
  let sum = 0;
  let count = 0;
  for (let sy = 0; sy < 4; sy++) {
    for (let sx = 0; sx < 4; sx++) {
      const px = (sx / 4) * SPACING;
      const py = (sy / 4) * row;
      let f = 0;
      for (let j = -reach; j <= reach; j++) {
        for (let i = -reach; i <= reach; i++) {
          const dx = (i + (j & 1) * 0.5) * SPACING - px;
          const dy = j * row - py;
          const q = (dx * dx + dy * dy) / (R * R);
          if (q < 1) f += (1 - q) * (1 - q);
        }
      }
      sum += f;
      count++;
    }
  }
  interior = sum / count;
  return interior;
}

/** Two box passes of radius `r` pixels over a whole w×h grid, in place; `tmp` is as big as the grid. */
export function blurGrid(field: Float32Array, w: number, h: number, r: number, tmp: Float32Array) {
  blurRect(field, w, 0, w - 1, 0, h - 1, r, tmp);
}

/**
 * Two box passes of radius `r` pixels, over the pixels from (i0, j0) to (i1, j1) of a grid
 * `w` wide: smooths away the grain of the particles.
 */
function blurRect(field: Float32Array, w: number, i0: number, i1: number, j0: number, j1: number, r: number, tmp: Float32Array) {
  if (r < 1 || i1 < i0 || j1 < j0) return;
  const n = 2 * r + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = j0; y <= j1; y++) {
      const o = y * w;
      let acc = 0;
      for (let x = i0 - r; x <= i0 + r; x++) acc += field[o + Math.min(i1, Math.max(i0, x))];
      for (let x = i0; x <= i1; x++) {
        tmp[o + x] = acc / n;
        acc += field[o + Math.min(i1, x + r + 1)] - field[o + Math.max(i0, x - r)];
      }
    }
    for (let x = i0; x <= i1; x++) {
      let acc = 0;
      for (let y = j0 - r; y <= j0 + r; y++) acc += tmp[Math.min(j1, Math.max(j0, y)) * w + x];
      for (let y = j0; y <= j1; y++) {
        field[y * w + x] = acc / n;
        acc += tmp[Math.min(j1, y + r + 1) * w + x] - tmp[Math.max(j0, y - r) * w + x];
      }
    }
  }
}

/** Blobs drawn on their own; past this many, the smallest share one field. */
const MAX_LOOKS = 12;
/** How soft the line is where two blobs press against each other. */
const UNION_SOFT = 0.12;

const smax = (a: number, b: number) => {
  const t = clamp01(0.5 + (0.5 * (b - a)) / UNION_SOFT);
  return a + (b - a) * t + UNION_SOFT * t * (1 - t);
};

/**
 * Draws the wax of a lamp into a field, one blob at a time, so that two blobs that touch
 * stay two round shapes pressed together, with a crease between them, instead of one blob:
 * every blob gets its own field, and the fields are put together with a soft maximum. Two
 * blobs running together grow the neck between them as they go: the sum of their fields,
 * which is what one blob would have, takes over from the maximum.
 *
 * The field is a w×h grid whose pixel (i, j) has its centre at (x0 + (i + 0.5) / scale,
 * y0 + (j + 0.5) / scale); inside wax it is about 1.
 */
export class WaxDrawer {
  private readonly bufs: Float32Array[] = [];
  private readonly tmp: Float32Array;
  private readonly box = new Int32Array(MAX_LOOKS * 4);
  private readonly w: number;
  private readonly h: number;
  private readonly x0: number;
  private readonly y0: number;
  private readonly scale: number;
  private readonly blur: number;

  constructor(w: number, h: number, x0: number, y0: number, scale: number, blur: number) {
    this.w = w;
    this.h = h;
    this.x0 = x0;
    this.y0 = y0;
    this.scale = scale;
    this.blur = blur;
    this.tmp = new Float32Array(w * h);
  }

  draw(
    px: ArrayLike<number>,
    py: ArrayLike<number>,
    looks: ArrayLike<number>,
    n: number,
    merges: { a: number; b: number; w: number }[],
    out: Float32Array,
  ) {
    const { w, h, x0, y0, scale, box, bufs } = this;
    const count = new Map<number, number>();
    for (let i = 0; i < n; i++) count.set(looks[i], (count.get(looks[i]) ?? 0) + 1);
    const order = [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)! || a - b);
    const slots = Math.min(order.length, MAX_LOOKS);
    const slotOf = new Map<number, number>();
    order.forEach((l, k) => slotOf.set(l, Math.min(k, MAX_LOOKS - 1)));
    while (bufs.length < slots) bufs.push(new Float32Array(w * h));

    // Where each blob is, in pixels, with room for its reach and the blur.
    for (let s = 0; s < slots; s++) {
      box[4 * s] = w;
      box[4 * s + 1] = -1;
      box[4 * s + 2] = h;
      box[4 * s + 3] = -1;
    }
    for (let i = 0; i < n; i++) {
      const s = slotOf.get(looks[i])!;
      const ci = (px[i] - x0) * scale;
      const cj = (py[i] - y0) * scale;
      box[4 * s] = Math.min(box[4 * s], Math.floor(ci));
      box[4 * s + 1] = Math.max(box[4 * s + 1], Math.ceil(ci));
      box[4 * s + 2] = Math.min(box[4 * s + 2], Math.floor(cj));
      box[4 * s + 3] = Math.max(box[4 * s + 3], Math.ceil(cj));
    }
    const pad = Math.ceil(DRAW_REACH * SPACING * scale) + 2 * this.blur + 1;
    for (let s = 0; s < slots; s++) {
      box[4 * s] = Math.max(0, box[4 * s] - pad);
      box[4 * s + 1] = Math.min(w - 1, box[4 * s + 1] + pad);
      box[4 * s + 2] = Math.max(0, box[4 * s + 2] - pad);
      box[4 * s + 3] = Math.min(h - 1, box[4 * s + 3] + pad);
      const buf = bufs[s];
      for (let j = box[4 * s + 2]; j <= box[4 * s + 3]; j++) buf.fill(0, j * w + box[4 * s], j * w + box[4 * s + 1] + 1);
    }

    // Every particle into the field of its blob.
    const R = DRAW_REACH * SPACING;
    const R2 = R * R;
    const k = 1 / interiorField();
    for (let p = 0; p < n; p++) {
      const buf = bufs[slotOf.get(looks[p])!];
      const cx = px[p];
      const cy = py[p];
      const i0 = Math.max(0, Math.floor((cx - R - x0) * scale));
      const i1 = Math.min(w - 1, Math.ceil((cx + R - x0) * scale));
      const j0 = Math.max(0, Math.floor((cy - R - y0) * scale));
      const j1 = Math.min(h - 1, Math.ceil((cy + R - y0) * scale));
      for (let j = j0; j <= j1; j++) {
        const dy = y0 + (j + 0.5) / scale - cy;
        const dy2 = dy * dy;
        if (dy2 >= R2) continue;
        for (let i = i0; i <= i1; i++) {
          const dx = x0 + (i + 0.5) / scale - cx;
          const q = (dx * dx + dy2) / R2;
          if (q < 1) {
            const t = 1 - q;
            buf[j * w + i] += k * t * t;
          }
        }
      }
    }

    out.fill(0);
    for (let s = 0; s < slots; s++) {
      const buf = bufs[s];
      blurRect(buf, w, box[4 * s], box[4 * s + 1], box[4 * s + 2], box[4 * s + 3], this.blur, this.tmp);
      for (let j = box[4 * s + 2]; j <= box[4 * s + 3]; j++) {
        for (let i = box[4 * s]; i <= box[4 * s + 1]; i++) {
          const idx = j * w + i;
          out[idx] = smax(out[idx], buf[idx]);
        }
      }
    }

    // Necks growing between blobs that are running together.
    for (const m of merges) {
      const sa = slotOf.get(m.a);
      const sb = slotOf.get(m.b);
      if (sa === undefined || sb === undefined || sa === sb || m.w <= 0) continue;
      const i0 = Math.max(box[4 * sa], box[4 * sb]);
      const i1 = Math.min(box[4 * sa + 1], box[4 * sb + 1]);
      const j0 = Math.max(box[4 * sa + 2], box[4 * sb + 2]);
      const j1 = Math.min(box[4 * sa + 3], box[4 * sb + 3]);
      const fa = bufs[sa];
      const fb = bufs[sb];
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const idx = j * w + i;
          const a = fa[idx];
          const b = fb[idx];
          out[idx] += m.w * (a + b - smax(a, b));
        }
      }
    }
  }
}

// ── The letter, as points ─────────────────────────────────────────────────────────

/**
 * Euclidean distance from every set pixel to the nearest unset one (0 for unset pixels).
 * Felzenszwalb & Huttenlocher, one pass per axis.
 */
export function distanceTransform(mask: Uint8Array, w: number, h: number): Float32Array {
  const INF = 1e12;
  const out = new Float64Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = mask[i] ? INF : 0;
  const len = Math.max(w, h);
  const f = new Float64Array(len);
  const d = new Float64Array(len);
  const z = new Float64Array(len + 1);
  const v = new Int32Array(len);
  const line = (count: number) => {
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < count; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < count; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
  };
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = out[y * w + x];
    line(h);
    for (let y = 0; y < h; y++) out[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = out[y * w + x];
    line(w);
    for (let x = 0; x < w; x++) out[y * w + x] = d[x];
  }
  const res = new Float32Array(w * h);
  for (let i = 0; i < res.length; i++) res[i] = Math.sqrt(out[i]);
  return res;
}

/**
 * `distanceTransform` with its buffers kept, for running every frame: from every pixel where
 * `field` is at least `level`, the distance in pixels to the nearest one where it is not.
 */
export class DistanceMap {
  readonly d: Float32Array;
  private readonly w: number;
  private readonly h: number;
  private readonly out: Float64Array;
  private readonly f: Float64Array;
  private readonly dd: Float64Array;
  private readonly z: Float64Array;
  private readonly v: Int32Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    const len = Math.max(w, h);
    this.d = new Float32Array(w * h);
    this.out = new Float64Array(w * h);
    this.f = new Float64Array(len);
    this.dd = new Float64Array(len);
    this.z = new Float64Array(len + 1);
    this.v = new Int32Array(len);
  }

  compute(field: Float32Array, level: number) {
    const { w, h, out, f, dd, z, v } = this;
    const INF = 1e12;
    for (let i = 0; i < out.length; i++) out[i] = field[i] >= level ? INF : 0;
    const line = (count: number) => {
      let k = 0;
      v[0] = 0;
      z[0] = -INF;
      z[1] = INF;
      for (let q = 1; q < count; q++) {
        let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
        while (s <= z[k]) {
          k--;
          s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
        }
        k++;
        v[k] = q;
        z[k] = s;
        z[k + 1] = INF;
      }
      k = 0;
      for (let q = 0; q < count; q++) {
        while (z[k + 1] < q) k++;
        dd[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
      }
    };
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) f[y] = out[y * w + x];
      line(h);
      for (let y = 0; y < h; y++) out[y * w + x] = dd[y];
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) f[x] = out[y * w + x];
      line(w);
      for (let x = 0; x < w; x++) out[y * w + x] = dd[x];
    }
    for (let i = 0; i < out.length; i++) this.d[i] = Math.sqrt(out[i]);
    return this.d;
  }
}

/**
 * Inflates a glyph mask into a balloon letter: thinned to its core by `core` pixels, then
 * grown back by `grow`, so that every corner and every end of a stroke comes out round, and
 * the strokes come out fatter by `grow - core` on each side.
 */
export function puffMask(mask: Uint8Array, w: number, h: number, core: number, grow: number) {
  const inside = distanceTransform(mask, w, h);
  const out = new Uint8Array(w * h);
  for (let i = 0; i < out.length; i++) out[i] = inside[i] > core ? 0 : 1;
  const away = distanceTransform(out, w, h);
  for (let i = 0; i < out.length; i++) out[i] = away[i] <= grow ? 1 : 0;
  return out;
}

/**
 * Points on a hex lattice at SPACING that lie inside the glyph `mask` (w×h pixels, pixel
 * (i, j) covering lamp units from (x0 + i / scale, y0 + j / scale)), at least `inset` lamp
 * units in from its edge. The lattice is centred on the glyph, so a glyph always gets the same points.
 */
export function letterPoints(
  mask: Uint8Array,
  w: number,
  h: number,
  scale: number,
  x0: number,
  y0: number,
  inset: number,
): Float32Array {
  const dt = distanceTransform(mask, w, h);
  let sx = 0;
  let sy = 0;
  let count = 0;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      if (!mask[j * w + i]) continue;
      sx += i;
      sy += j;
      count++;
    }
  }
  if (count === 0) return new Float32Array(0);
  const cx = x0 + (sx / count + 0.5) / scale;
  const cy = y0 + (sy / count + 0.5) / scale;
  const row = (SPACING * Math.sqrt(3)) / 2;
  const jFrom = Math.floor((y0 - cy) / row) - 1;
  const jTo = Math.ceil((y0 + h / scale - cy) / row) + 1;
  const iFrom = Math.floor((x0 - cx) / SPACING) - 1;
  const iTo = Math.ceil((x0 + w / scale - cx) / SPACING) + 1;
  const pts: number[] = [];
  for (let j = jFrom; j <= jTo; j++) {
    for (let i = iFrom; i <= iTo; i++) {
      const lx = cx + (i + (j & 1) * 0.5) * SPACING;
      const ly = cy + j * row;
      const mi = Math.floor((lx - x0) * scale);
      const mj = Math.floor((ly - y0) * scale);
      if (mi < 0 || mj < 0 || mi >= w || mj >= h) continue;
      if (dt[mj * w + mi] >= inset * scale) pts.push(lx, ly);
    }
  }
  return Float32Array.from(pts);
}
