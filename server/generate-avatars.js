/**
 * Generates placeholder headshot-style PNG avatars for all sales reps,
 * saves them to server/public/avatars/, and updates the photo field in the DB.
 *
 * Run once from the server/ directory:
 *   node generate-avatars.js
 */

const { Jimp, rgbaToInt } = require('jimp');
const path = require('path');
const fs   = require('fs');
const db   = require('./db');

// One background color per rep slot
const BG_COLORS = [
  '2563EB', // blue
  '059669', // emerald
  '7C3AED', // violet
  'D97706', // amber
  'B91C1C', // red
  '0891B2', // cyan
  'BE185D', // pink
  '65A30D', // lime
  '9333EA', // purple
  '0369A1', // sky
];

function hexToRgb(hex) {
  return {
    r: parseInt(hex.slice(0, 2), 16),
    g: parseInt(hex.slice(2, 4), 16),
    b: parseInt(hex.slice(4, 6), 16),
  };
}

/** Draw a filled circle on a Jimp image */
function fillCircle(img, cx, cy, radius, colorInt, size) {
  const x0 = Math.max(0, Math.floor(cx - radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const x1 = Math.min(size - 1, Math.ceil(cx + radius));
  const y1 = Math.min(size - 1, Math.ceil(cy + radius));
  img.scan(x0, y0, x1 - x0 + 1, y1 - y0 + 1, (x, y) => {
    if ((x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2) {
      img.setPixelColor(colorInt, x, y);
    }
  });
}

async function generateAvatar(colorHex, outputPath) {
  const SIZE = 300;
  const bg  = hexToRgb(colorHex);

  // Silhouette color — white at 90% opacity blended into bg for a soft look
  const blend = 0.88;
  const fg = {
    r: Math.round(bg.r + (255 - bg.r) * blend),
    g: Math.round(bg.g + (255 - bg.g) * blend),
    b: Math.round(bg.b + (255 - bg.b) * blend),
  };

  // Slightly darkened shade for the outer ring / shadow on head
  const shadow = {
    r: Math.max(0, Math.round(bg.r * 0.75)),
    g: Math.max(0, Math.round(bg.g * 0.75)),
    b: Math.max(0, Math.round(bg.b * 0.75)),
  };

  const bgInt     = rgbaToInt(bg.r, bg.g, bg.b, 255);
  const fgInt     = rgbaToInt(fg.r, fg.g, fg.b, 255);
  const shadowInt = rgbaToInt(shadow.r, shadow.g, shadow.b, 255);

  // Start with solid background
  const img = new Jimp({ width: SIZE, height: SIZE, color: bgInt });

  const cx = SIZE / 2;

  // ── Body / shoulders (large arc peeking up from bottom) ────────────────
  // Center of the body circle is below the frame so only the top arc shows
  const bodyCy = SIZE * 0.95;
  const bodyR  = SIZE * 0.46;
  // Subtle shadow ring for body
  fillCircle(img, cx, bodyCy, bodyR + 5, shadowInt, SIZE);
  fillCircle(img, cx, bodyCy, bodyR,     fgInt,     SIZE);

  // ── Head ───────────────────────────────────────────────────────────────
  const headCy = SIZE * 0.38;
  const headR  = SIZE * 0.22;
  // Subtle shadow ring
  fillCircle(img, cx, headCy, headR + 5, shadowInt, SIZE);
  fillCircle(img, cx, headCy, headR,     fgInt,     SIZE);

  await img.write(outputPath);
}

async function main() {
  const publicDir  = path.join(__dirname, 'public');
  const avatarsDir = path.join(publicDir, 'avatars');
  if (!fs.existsSync(publicDir))  fs.mkdirSync(publicDir);
  if (!fs.existsSync(avatarsDir)) fs.mkdirSync(avatarsDir);

  const users = db.prepare(`SELECT * FROM users ORDER BY role, name`).all();
  console.log(`Generating avatars for ${users.length} users...\n`);

  for (let i = 0; i < users.length; i++) {
    const user  = users[i];
    const color = BG_COLORS[i % BG_COLORS.length];
    const file  = `user_${user.id}.png`;
    const dest  = path.join(avatarsDir, file);

    process.stdout.write(`  ${user.name.padEnd(22)} → `);
    await generateAvatar(color, dest);
    db.prepare('UPDATE users SET photo = ? WHERE id = ?').run(file, user.id);
    console.log(`${file}  ✓`);
  }

  console.log(`\nDone! ${users.length} avatars saved to server/public/avatars/`);
  process.exit(0);
}

main().catch(err => { console.error(err); process.exit(1); });
