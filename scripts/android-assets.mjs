// Generates Android launcher icons and splash screens from the game artwork.
// Usage: node scripts/android-assets.mjs   (after `npx cap add android`)
import sharp from 'sharp';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const RES = 'android/app/src/main/res';
const full = readFileSync('public/favicon.svg');
// Foreground for adaptive icons: the chit only, kept inside the 66% safe zone, transparent background.
const chit = full
  .toString()
  .replace(/<g id="bg"[\s\S]*?<\/g>/, '')
  .replace('<g id="chit" transform="rotate(-8 256 256)">', '<g id="chit" transform="translate(256 256) scale(0.78) translate(-256 -256) rotate(-8 256 256)">');
const fg = Buffer.from(chit);

const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(dens)) {
  const dir = join(RES, `mipmap-${d}`);
  const legacy = Math.round(48 * k);
  await sharp(full, { density: 400 }).resize(legacy, legacy).png().toFile(join(dir, 'ic_launcher.png'));
  const round = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${legacy}" height="${legacy}"><circle cx="${legacy / 2}" cy="${legacy / 2}" r="${legacy / 2}"/></svg>`);
  await sharp(full, { density: 400 }).resize(legacy, legacy).composite([{ input: round, blend: 'dest-in' }]).png().toFile(join(dir, 'ic_launcher_round.png'));
  const a = Math.round(108 * k);
  await sharp(fg, { density: 400 }).resize(a, a).png().toFile(join(dir, 'ic_launcher_foreground.png'));
}

writeFileSync(
  join(RES, 'values/ic_launcher_background.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FFDE70</color>\n</resources>\n',
);

// Splash screens: sunny yellow with the logo centred.
const splashDirs = readdirSync(RES).filter((d) => d.startsWith('drawable'));
for (const d of splashDirs) {
  const file = join(RES, d, 'splash.png');
  let meta;
  try {
    meta = await sharp(file).metadata();
  } catch {
    continue;
  }
  const { width, height } = meta;
  const logo = Math.round(Math.min(width, height) * 0.35);
  const icon = await sharp(full, { density: 400 }).resize(logo, logo).png().toBuffer();
  await sharp({ create: { width, height, channels: 4, background: '#FFDE70' } })
    .composite([{ input: icon, gravity: 'center' }])
    .png()
    .toFile(file + '.tmp');
  writeFileSync(file, readFileSync(file + '.tmp'));
  (await import('node:fs')).unlinkSync(file + '.tmp');
}
console.log('Android icons and splash screens generated.');
