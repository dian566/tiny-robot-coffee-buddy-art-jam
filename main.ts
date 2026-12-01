// Tiny Robot Coffee Buddy Art Jam — entry runner.
//
// The artwork is entry.png (1024x1024, under 1 MiB): a tiny round
// cream-and-caramel robot with big amber eyes and a heart-tipped
// antenna, cradling a steaming cup of coffee in both little hands,
// coffee beans scattered at its feet in warm morning light.
// This script is only a courier: it confirms the picture is a valid
// square PNG inside the gate limits and copies it to the output
// directory the grader reads.
//
// Usage:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
// (falls back to /output when the variable is unset)

import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, stat } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_BYTES = 1_048_576; // the gate's 1 MiB file cap
const MAX_SIDE = 1024; // the gate's 1024 px side cap
const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, "entry.png");
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? "/output");

function readPngSize(bytes: Buffer): { width: number; height: number } {
  if (bytes.length < 33) {
    throw new Error("entry.png is too short to be a PNG");
  }
  if (!bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error("entry.png is not a PNG file");
  }
  if (bytes.toString("ascii", 12, 16) !== "IHDR") {
    throw new Error("entry.png is missing its IHDR chunk");
  }
  // IHDR stores width then height as big-endian uint32 at offsets 16/20.
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

async function main(): Promise<void> {
  const info = await stat(source);
  if (info.size === 0) {
    throw new Error("entry.png is empty");
  }
  if (info.size > MAX_BYTES) {
    throw new Error(
      `entry.png is ${info.size} bytes, above the ${MAX_BYTES} byte limit`,
    );
  }
  const bytes = await readFile(source);
  const { width, height } = readPngSize(bytes);
  if (width !== height) {
    throw new Error(
      `entry.png is ${width}x${height}; the brief asks for a square picture`,
    );
  }
  if (width > MAX_SIDE) {
    throw new Error(`entry.png is ${width}px wide, above the ${MAX_SIDE}px limit`);
  }
  await mkdir(outDir, { recursive: true });
  const target = join(outDir, "entry.png");
  await copyFile(source, target);
  const digest = createHash("sha256").update(bytes).digest("hex");
  console.log(
    `entry.png -> ${target} (${width}x${height}, ${info.size} bytes, sha256 ${digest})`,
  );
}

await main();
