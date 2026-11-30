/**
 * A small GIF89a writer.
 *
 * Written by hand rather than pulled in, because the pictures here are the easiest
 * possible case: every frame is a grid of flat cells drawn from a palette of about a
 * dozen colours, so there is no quantising to do and no dithering to get wrong. The
 * caller hands over palette indices, one byte per pixel, and gets back the bytes of
 * an animated GIF that loops.
 *
 * The format, in the order it comes out:
 *
 *   "GIF89a"                    header
 *   logical screen descriptor   size, and that a global palette follows
 *   global colour table         3 bytes per colour, padded to a power of two
 *   application extension       the Netscape block, which is what makes it loop
 *   per frame:
 *     graphic control ext.      how long to hold the frame
 *     image descriptor          where it goes
 *     LZW data                  in sub-blocks of at most 255 bytes
 *   0x3B                        trailer
 *
 * The compression is GIF's variable-width LZW. Codes are written low bit first, the
 * width grows as the dictionary fills, and the dictionary is reset once it reaches
 * 4096 entries. `decodeGifFrames` in the check script decodes what this produces and
 * compares it against the input, which is the only way to be sure the two agree.
 */

export interface GifFrame {
  /** One palette index per pixel, row-major, width × height of them. */
  pixels: Uint8Array;
  /** How long to hold this frame, in milliseconds. Rounded to 10ms by the format. */
  delayMs: number;
}

export interface GifOptions {
  width: number;
  height: number;
  /** Colours as #rrggbb. Up to 256; padded to the next power of two. */
  palette: string[];
  frames: GifFrame[];
}

// ── Byte sink ─────────────────────────────────────────────────────────────────

class Bytes {
  private buf = new Uint8Array(1 << 16);
  private len = 0;

  private room(n: number) {
    if (this.len + n <= this.buf.length) return;
    let size = this.buf.length * 2;
    while (size < this.len + n) size *= 2;
    const next = new Uint8Array(size);
    next.set(this.buf.subarray(0, this.len));
    this.buf = next;
  }

  byte(v: number) {
    this.room(1);
    this.buf[this.len++] = v & 0xff;
  }

  short(v: number) {
    this.byte(v);
    this.byte(v >> 8);
  }

  bytes(v: ArrayLike<number>) {
    this.room(v.length);
    for (let i = 0; i < v.length; i++) this.buf[this.len++] = v[i] & 0xff;
  }

  ascii(s: string) {
    for (let i = 0; i < s.length; i++) this.byte(s.charCodeAt(i));
  }

  done(): Uint8Array {
    return this.buf.slice(0, this.len);
  }
}

// ── LZW ───────────────────────────────────────────────────────────────────────

/**
 * GIF-flavoured LZW, written into `out` as length-prefixed sub-blocks.
 *
 * The dictionary is keyed on (prefix code, next byte) packed into one number, which
 * keeps it in a single Map and avoids building strings for every pixel.
 */
function lzw(out: Bytes, pixels: Uint8Array, minCodeSize: number): void {
  const clear = 1 << minCodeSize;
  const eoi = clear + 1;

  let codeSize = minCodeSize + 1;
  let next = eoi + 1;
  let dict = new Map<number, number>();

  // Bit accumulator, low bit first, flushed into 255-byte sub-blocks.
  let acc = 0;
  let accBits = 0;
  const chunk: number[] = [];

  const flushChunk = () => {
    if (chunk.length === 0) return;
    out.byte(chunk.length);
    out.bytes(chunk);
    chunk.length = 0;
  };

  const emit = (code: number) => {
    acc |= code << accBits;
    accBits += codeSize;
    while (accBits >= 8) {
      chunk.push(acc & 0xff);
      acc >>>= 8;
      accBits -= 8;
      if (chunk.length === 255) flushChunk();
    }
  };

  emit(clear);

  if (pixels.length > 0) {
    let prefix = pixels[0];

    for (let i = 1; i < pixels.length; i++) {
      const k = pixels[i];
      const key = (prefix << 8) | k;
      const found = dict.get(key);

      if (found !== undefined) {
        prefix = found;
        continue;
      }

      emit(prefix);

      if (next < 4096) {
        // Widen *before* taking the slot, not after. The decoder cannot add its own
        // entry for a pair until it has read the code that follows, so it is always
        // one entry behind; widening as soon as this side fills a power of two puts
        // the two out of step by a single code and every frame decodes as noise.
        if (next === (1 << codeSize) && codeSize < 12) codeSize++;
        dict.set(key, next);
        next++;
      } else {
        emit(clear);
        dict = new Map();
        codeSize = minCodeSize + 1;
        next = eoi + 1;
      }

      prefix = k;
    }

    emit(prefix);
  }

  emit(eoi);

  // Whatever is left in the accumulator.
  if (accBits > 0) {
    chunk.push(acc & 0xff);
    if (chunk.length === 255) flushChunk();
  }
  flushChunk();
  out.byte(0); // end of the sub-block chain
}

// ── Writer ────────────────────────────────────────────────────────────────────

function bitsFor(count: number): number {
  let bits = 1;
  while (1 << bits < count) bits++;
  return Math.max(1, Math.min(8, bits));
}

function rgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  const v = h.length === 3
    ? h.split("").map((c) => c + c).join("")
    : h;
  return [
    parseInt(v.slice(0, 2), 16),
    parseInt(v.slice(2, 4), 16),
    parseInt(v.slice(4, 6), 16),
  ];
}

export function encodeGif({ width, height, palette, frames }: GifOptions): Uint8Array {
  if (palette.length === 0) throw new Error("gif: empty palette");
  if (palette.length > 256) throw new Error("gif: palette over 256 colours");

  const bits = bitsFor(palette.length);
  const tableSize = 1 << bits;
  const out = new Bytes();

  out.ascii("GIF89a");

  // Logical screen descriptor. 0x80 says a global colour table follows; the low three
  // bits give its size as a power of two.
  out.short(width);
  out.short(height);
  out.byte(0x80 | (bits - 1));
  out.byte(0); // background colour index
  out.byte(0); // pixel aspect ratio: none given

  for (let i = 0; i < tableSize; i++) {
    const [r, g, b] = rgb(palette[i] ?? palette[palette.length - 1]);
    out.byte(r); out.byte(g); out.byte(b);
  }

  // Netscape application extension: loop forever.
  out.byte(0x21); out.byte(0xff); out.byte(0x0b);
  out.ascii("NETSCAPE2.0");
  out.byte(0x03); out.byte(0x01);
  out.short(0); // 0 repetitions means endlessly
  out.byte(0);

  // The LZW minimum code size has a floor of 2 in the format, even for two colours.
  const minCodeSize = Math.max(2, bits);

  for (const frame of frames) {
    if (frame.pixels.length !== width * height) {
      throw new Error(
        `gif: frame is ${frame.pixels.length} pixels, expected ${width * height}`
      );
    }

    // Graphic control extension. Disposal 1 leaves the frame in place, which is right
    // here: every frame is a full picture and the stack only ever grows.
    out.byte(0x21); out.byte(0xf9); out.byte(0x04);
    out.byte(0x04);
    out.short(Math.max(2, Math.round(frame.delayMs / 10)));
    out.byte(0); // no transparent colour
    out.byte(0);

    out.byte(0x2c);
    out.short(0); out.short(0);
    out.short(width); out.short(height);
    out.byte(0); // no local colour table, not interlaced

    out.byte(minCodeSize);
    lzw(out, frame.pixels, minCodeSize);
  }

  out.byte(0x3b);
  return out.done();
}
