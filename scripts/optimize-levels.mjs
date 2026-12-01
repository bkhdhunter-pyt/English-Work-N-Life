// Converts the original tree images in levels/ (lv1.png, lv10+.png, lv30.png …) into small
// public/levels/lv{N}.webp copies used by the app. The originals are never modified.
import { mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const src = join(process.cwd(), "levels");
const out = join(process.cwd(), "public", "levels");
mkdirSync(out, { recursive: true });

for (const file of readdirSync(src)) {
  const m = file.match(/^lv(\d+)\+?\.png$/i);
  if (!m) continue;
  const target = join(out, `lv${Number(m[1])}.webp`);
  const info = await sharp(join(src, file)).resize({ width: 600, withoutEnlargement: true }).webp({ quality: 78 }).toFile(target);
  console.log(`${file} -> lv${Number(m[1])}.webp (${Math.round(info.size / 1024)} KB)`);
}
