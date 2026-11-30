/**
 * The animation as a GIF.
 *
 * Typotris paints flat cells, so its pictures have a dozen colours and need no
 * quantising. Wax and glass are gradients, so here every frame is rendered, reduced to
 * 5 bits a channel while a histogram of the whole animation is built, and a single
 * 256-colour palette is cut from that histogram (median cut) for all frames. One shared
 * palette is what stops the colours from flickering between frames.
 */

import { buildScene, scenePeriod, sceneSize, LW, LH, type SceneConfig } from "./lamp";
import { encodeGif } from "./gif";

/** Shortest delay between frames; long messages get a longer one, so a file stays near MAX_FRAMES. */
const MIN_FRAME_MS = 80;
const MAX_FRAMES = 300;
/** Pixels the whole file may draw: frames × width × height. */
const PIXEL_BUDGET = 16_000_000;
const MIN_SCALE = 0.4;
const MAX_SCALE = 0.8;

export interface GifResult {
  bytes: Uint8Array;
  frames: number;
  width: number;
  height: number;
  seconds: number;
}

/** Median cut over the non-empty bins of a 15-bit RGB histogram. */
function cutPalette(hist: Uint32Array, size: number): number[][] {
  const bins: number[] = [];
  for (let k = 0; k < hist.length; k++) if (hist[k] > 0) bins.push(k);

  const chan = (k: number, c: number) => ((k >> (10 - 5 * c)) & 31);
  type Box = { bins: number[]; spread: number; axis: number };

  const measure = (b: number[]): Box => {
    let best = 0;
    let axis = 0;
    for (let c = 0; c < 3; c++) {
      let lo = 31;
      let hi = 0;
      for (const k of b) {
        const v = chan(k, c);
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      if (hi - lo >= best) { best = hi - lo; axis = c; }
    }
    return { bins: b, spread: best, axis };
  };

  const boxes: Box[] = [measure(bins)];
  while (boxes.length < size) {
    // Split the box with the widest colour range that can still be split.
    let at = -1;
    for (let i = 0; i < boxes.length; i++) {
      if (boxes[i].bins.length > 1 && (at < 0 || boxes[i].spread > boxes[at].spread)) at = i;
    }
    if (at < 0) break;
    const box = boxes[at];
    const sorted = [...box.bins].sort((a, b) => chan(a, box.axis) - chan(b, box.axis));
    let total = 0;
    for (const k of sorted) total += hist[k];
    let run = 0;
    let cut = 1;
    for (let i = 0; i < sorted.length - 1; i++) {
      run += hist[sorted[i]];
      cut = i + 1;
      if (run >= total / 2) break;
    }
    boxes.splice(at, 1, measure(sorted.slice(0, cut)), measure(sorted.slice(cut)));
  }

  return boxes.map((box) => {
    let n = 0;
    const sum = [0, 0, 0];
    for (const k of box.bins) {
      n += hist[k];
      for (let c = 0; c < 3; c++) sum[c] += chan(k, c) * hist[k];
    }
    // Centre of the 8-wide bin each 5-bit value stands for.
    return sum.map((s) => Math.round((s / n) * 8 + 4));
  });
}

export async function exportGif(
  cfg: SceneConfig,
  onProgress?: (done: number) => void,
): Promise<GifResult> {
  const { cols, rows } = sceneSize(cfg);
  const full = (cols * LW + (cols - 1) * 14) * (rows * LH + (rows - 1) * 14);
  const periodMs = scenePeriod(cfg) * 1000;
  // GIF delays are in hundredths of a second.
  const FRAME_MS = Math.max(MIN_FRAME_MS, Math.ceil(periodMs / MAX_FRAMES / 10) * 10);
  const frames = Math.max(2, Math.round(periodMs / FRAME_MS));
  const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Math.sqrt(PIXEL_BUDGET / frames / full)));

  // The wax is simulated: a looping scene runs one letter before the first frame and
  // blends the last moments into it, so the file starts over with no jump.
  const scene = buildScene(cfg, scale, { loop: true });
  const canvas = document.createElement("canvas");
  canvas.width = scene.width;
  canvas.height = scene.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;

  const hist = new Uint32Array(32768);
  const keyed: Uint16Array[] = [];
  for (let f = 0; f < frames; f++) {
    scene.draw(ctx, (f * scene.period) / frames);
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    const keys = new Uint16Array(d.length / 4);
    for (let i = 0; i < keys.length; i++) {
      const k = ((d[i * 4] >> 3) << 10) | ((d[i * 4 + 1] >> 3) << 5) | (d[i * 4 + 2] >> 3);
      keys[i] = k;
      hist[k]++;
    }
    keyed.push(keys);
    onProgress?.((f + 1) / frames);
    if (f % 3 === 2) await new Promise((r) => setTimeout(r, 0));
  }

  const palette = cutPalette(hist, 256);

  // Nearest palette entry for each bin that actually occurs, found once.
  const lut = new Uint8Array(32768);
  for (let k = 0; k < 32768; k++) {
    if (hist[k] === 0) continue;
    const r = ((k >> 10) & 31) * 8 + 4;
    const g = ((k >> 5) & 31) * 8 + 4;
    const b = (k & 31) * 8 + 4;
    let best = 0;
    let bd = Infinity;
    for (let p = 0; p < palette.length; p++) {
      const dr = r - palette[p][0];
      const dg = g - palette[p][1];
      const db = b - palette[p][2];
      const dist = dr * dr + dg * dg + db * db;
      if (dist < bd) { bd = dist; best = p; }
    }
    lut[k] = best;
  }

  const bytes = encodeGif({
    width: canvas.width,
    height: canvas.height,
    palette: palette.map(([r, g, b]) => "#" + [r, g, b].map((v) => Math.min(255, v).toString(16).padStart(2, "0")).join("")),
    frames: keyed.map((keys) => {
      const pixels = new Uint8Array(keys.length);
      for (let i = 0; i < keys.length; i++) pixels[i] = lut[keys[i]];
      return { pixels, delayMs: FRAME_MS };
    }),
  });

  return { bytes, frames, width: canvas.width, height: canvas.height, seconds: (frames * FRAME_MS) / 1000 };
}
