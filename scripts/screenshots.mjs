// Captures phone-size README screenshots by playing through the app in headless Chrome.
// Usage: npm run dev (in another terminal), then
//   node scripts/screenshots.mjs [baseUrl] [chromePath]
// Needs .env.local with Supabase keys for the online lobby shot (skipped otherwise).
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';
import { createClient } from '@supabase/supabase-js';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';

const BASE = process.argv[2] ?? 'http://localhost:5173';
const CHROME = process.argv[3] ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = 'docs/screenshots';
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--no-first-run', '--mute-audio'] });

async function newPhone() {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(BASE, { waitUntil: 'networkidle0' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle0' });
  return { ctx, page };
}

/** Click the first visible, enabled button whose text matches. Waits up to 10 s. */
async function click(page, pattern, scope = 'button') {
  const src = pattern.source;
  const flags = pattern.flags;
  await page.waitForFunction(
    (s, f, sc) => [...document.querySelectorAll(sc)].some((b) => new RegExp(s, f).test(b.textContent) && !b.disabled),
    { timeout: 10000 },
    src,
    flags,
    scope,
  );
  await page.evaluate(
    (s, f, sc) => [...document.querySelectorAll(sc)].find((b) => new RegExp(s, f).test(b.textContent) && !b.disabled).click(),
    src,
    flags,
    scope,
  );
}
const waitText = (page, re) => page.waitForFunction((s) => new RegExp(s, 'i').test(document.body.innerText), { timeout: 10000 }, re.source);
/** Leave the splash and dismiss the first-run welcome card. */
async function enterMenu(page) {
  await page.mouse.click(195, 422);
  await click(page, /Got it/);
  await sleep(500);
}
const shot = async (page, name) => {
  const buf = await page.screenshot();
  await sharp(buf).resize(540).jpeg({ quality: 82, mozjpeg: true }).toFile(`${OUT}/${name}.jpg`);
  console.log('saved', name);
};
async function setInput(page, selector, value) {
  await page.evaluate(
    (sel, v) => {
      const el = document.querySelector(sel);
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    },
    selector,
    value,
  );
}

/* ---------- One-phone game ---------- */
const { page } = await newPhone();
await enterMenu(page);
await waitText(page, /Player statistics/);
await sleep(600);
await shot(page, '01-menu');

await click(page, /^\s*Play$/);
await click(page, /One phone/);
await waitText(page, /Add player/);
const names = ['Asha', 'Biju', 'Chinnu', 'Devi', 'Eldho', 'Fathima'];
for (let i = 0; i < names.length; i++) await setInput(page, `input[aria-label="Player ${i + 1}"]`, names[i]);
await click(page, /^\s*Next/);
await waitText(page, /Scoring rules/);
await sleep(500);
await shot(page, '02-characters');

await click(page, /Start game/);
// Tap the pile three times to shuffle and deal.
await page.waitForSelector('[data-shuffle]');
await sleep(500);
await page.click('[data-shuffle]');
await sleep(150);
await shot(page, '10-shuffle');
for (let i = 0; i < 2; i++) {
  await sleep(450);
  await page.click('[data-shuffle]');
}
await waitText(page, /Pass the phone to/);
await sleep(900);
await shot(page, '03-pass-phone');

// Reveal every chit; screenshot the first one while open.
for (let i = 0; i < names.length; i++) {
  await click(page, /show my chit/);
  await page.waitForSelector('.cursor-pointer');
  await sleep(500);
  await page.click('.cursor-pointer');
  await waitText(page, /Hide character/);
  await sleep(1200);
  if (i === 0) await shot(page, '04-reveal');
  await click(page, /Hide character/);
  await sleep(900);
}
await click(page, /Begin investigation/);
await waitText(page, /Who is the Thief/);
const thief = await page.evaluate(() => {
  const g = JSON.parse(localStorage.getItem('kallanum-policeum-v1')).state.game;
  const id = g.assignments.find((a) => a.character.kind === 'thief').playerId;
  return g.players.find((p) => p.id === id).name;
});
await page.evaluate((t) => [...document.querySelectorAll('button[aria-pressed]')].find((b) => b.textContent.includes(t)).click(), thief);
await sleep(700);
await shot(page, '05-investigation');

await click(page, /Accuse /);
await sleep(500);
await click(page, /Accuse /, '[role=dialog] button');
await waitText(page, /Thief caught|Thief escaped/);
await sleep(4300);
await shot(page, '06-result');

await click(page, /Scoreboard/);
await waitText(page, /Next round/);
await click(page, /End game/);
await sleep(400);
await click(page, /Confirm/, '[role=dialog] button');
await waitText(page, /Winner/);
await sleep(5500); // let the confetti fall off screen
await shot(page, '07-winner');

// Malayalam menu
await click(page, /Main menu/);
await click(page, /^\s*Settings$/);
await click(page, /മലയാളം/);
await page.evaluate(() => document.querySelector('button[aria-label="തിരികെ"]').click());
await sleep(800);
await shot(page, '08-malayalam');

/* ---------- Online lobby ---------- */
const envFile = existsSync('.env.local') ? readFileSync('.env.local', 'utf8') : '';
const env = Object.fromEntries(envFile.split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) {
  const { page: host } = await newPhone();
  await enterMenu(host);
  await click(host, /^\s*Play$/);
  await click(host, /Multiple phones/);
  await host.waitForSelector('input[autocomplete="nickname"]');
  await setInput(host, 'input[autocomplete="nickname"]', 'Asha');
  await click(host, /Create room/);
  await waitText(host, /Room code/);
  const code = await host.evaluate(() => document.querySelector('p.font-mono').textContent.trim());
  const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
  const bots = [];
  for (const n of ['Biju', 'Chinnu', 'Devi', 'Eldho']) {
    const sb = createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY, { auth: { storage: mem() } });
    const { data } = await sb.auth.signInAnonymously();
    const r = await sb.rpc('join_room', { p_code: code, p_name: n });
    const ch = sb.channel(`room:${r.data.room_id}`, { config: { presence: { key: data.user.id } } });
    ch.subscribe(async (s) => { if (s === 'SUBSCRIBED') await ch.track({ at: Date.now() }); });
    bots.push({ sb, room: r.data.room_id });
  }
  await sleep(4000);
  await shot(host, '09-online-lobby');
  for (const b of bots) await b.sb.rpc('leave_room', { p_room: b.room });
  await host.evaluate(async () => {
    document.querySelector('button[aria-label="Leave room"]').click();
  });
  await sleep(500);
  await click(host, /Confirm/, '[role=dialog] button');
  await sleep(1500);
  for (const b of bots) await b.sb.removeAllChannels();
} else {
  console.log('skipped online lobby (no .env.local)');
}

await browser.close();
console.log('done');
process.exit(0);
