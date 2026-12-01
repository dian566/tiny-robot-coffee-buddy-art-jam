// Entry point for "Tiny Robot Coffee Buddy Art Jam" (make.fun).
//
// The picture itself is entry.png: a 1024x1024 AI-generated picture of
// the cutest tiny robot buddy — a small round cream-and-caramel robot
// with big glowing amber eyes, a heart-tipped antenna and a warm smile —
// holding a small steaming cup of coffee with both hands, coffee beans
// scattered at its feet in warm morning light.
// All this program does is hand that finished picture to the grader:
// it verifies the picture is a real PNG inside the gate's limits
// (at most 1 MiB, at most 1024 pixels a side) and writes it to
// <output dir>/entry.png.
//
// Runs on Node 22 with the standard library only. No network access,
// no randomness, no environment dependence beyond MAKEFUN_OUTPUT_DIR:
// running it twice produces byte-identical output.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const BYTE_CAP = 1_048_576;
const SIDE_CAP = 1024;

const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate accepts a whole PNG or a whole JPEG, so sniff the magic
// bytes first and parse dimensions for either format.
async function imageSize(buf: Buffer): Promise<{ width: number; height: number; format: string }> {
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (buf.length >= 29 && buf.subarray(0, 8).equals(pngMagic)) {
    // PNG: IHDR chunk after the 8-byte signature — length (4 bytes),
    // the ASCII tag "IHDR", then width and height as big-endian uint32.
    if (buf.toString('latin1', 12, 16) !== 'IHDR') {
      throw new Error('entry.png has no IHDR chunk in the expected place');
    }
    const view = new DataView(buf.buffer, buf.byteOffset + 16, 8);
    return { width: view.getUint32(0, false), height: view.getUint32(4, false), format: 'PNG' };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    // JPEG: walk the markers until a Start Of Frame segment (0xC0-0xCF
    // except 0xC4, 0xC8, 0xCC) gives height then width, big-endian uint16.
    let pos = 2;
    while (pos + 9 < buf.length) {
      if (buf[pos] !== 0xff) throw new Error('entry.png is not a well-formed JPEG');
      const marker = buf[pos + 1];
      const segLen = buf.readUInt16BE(pos + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { height: buf.readUInt16BE(pos + 5), width: buf.readUInt16BE(pos + 7), format: 'JPEG' };
      }
      pos += 2 + segLen;
    }
    throw new Error('entry.png has no JPEG Start Of Frame segment');
  }
  throw new Error('entry.png is neither a PNG nor a JPEG file');
}

const image = await readFile(new URL('./entry.png', import.meta.url));

if (image.length === 0) {
  throw new Error('entry.png is empty');
}
if (image.length > BYTE_CAP) {
  throw new Error(`entry.png is ${image.length} bytes, over the ${BYTE_CAP} byte cap`);
}
const { width, height, format } = await imageSize(image);
if (width > SIDE_CAP || height > SIDE_CAP) {
  throw new Error(`entry.png is ${width}x${height}, over the ${SIDE_CAP}x${SIDE_CAP} cap`);
}
if (width !== height) {
  throw new Error(`entry.png is ${width}x${height}, but the brief needs a square picture`);
}

await mkdir(OUT_DIR, { recursive: true });
const dest = join(OUT_DIR, 'entry.png');
await writeFile(dest, image);

// Print a fingerprint so repeated grader runs can be compared by
// stdout alone: same bytes in, same hash out.
const sha256 = createHash('sha256').update(image).digest('hex');
console.log(`wrote ${dest} (${format}, ${image.length} bytes, ${width}x${height}, sha256 ${sha256})`);
