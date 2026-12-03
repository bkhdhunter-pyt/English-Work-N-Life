// Builds the PWA / home-screen icons from scripts/app.ico (its largest image). Run: node scripts/make-icons.mjs
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const BG = "#0b1117";

/** The largest image inside an .ico file (entries are PNG or BMP; sharp reads the PNG ones). */
function largestIcoImage(buf) {
  const count = buf.readUInt16LE(4);
  let best = null;
  for (let i = 0; i < count; i++) {
    const e = 6 + 16 * i;
    const size = buf[e] || 256;
    const bytes = buf.readUInt32LE(e + 8);
    const offset = buf.readUInt32LE(e + 12);
    if (!best || size > best.size) best = { size, data: buf.subarray(offset, offset + bytes) };
  }
  if (!best) throw new Error("app.ico has no images");
  return best.data;
}

const source = largestIcoImage(readFileSync(join(root, "scripts", "app.ico")));
const out = (name) => join(root, "public", "icons", name);

await sharp(source).resize(192, 192).png().toFile(out("icon-192.png"));
await sharp(source).resize(512, 512).png().toFile(out("icon-512.png"));
// Maskable: the launcher may crop to a circle, so keep the artwork inside the middle 80% on a solid background.
const inner = await sharp(source).resize(410, 410).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: BG } })
  .composite([{ input: inner, gravity: "center" }])
  .png()
  .toFile(out("icon-maskable-512.png"));
// iOS home screen icon (no transparency).
await sharp(source).resize(180, 180).flatten({ background: BG }).png().toFile(join(root, "src", "app", "apple-icon.png"));
console.log("icons written");
