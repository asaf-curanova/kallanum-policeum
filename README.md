# Kallanum Policeum · കള്ളനും പോലീസും

A mobile-first PWA version of the classic Indian paper-chit game (King, Minister, Police, Soldier, Citizen, Thief).

**▶ Play now: https://kallanum-policeum.pages.dev** — on iPhone open it in Safari and tap Share → *Add to Home Screen*.

**Android app:** download the APK from the [latest release](https://github.com/asaf-curanova/kallanum-policeum/releases/latest).

- **One phone (pass and play):** works fully offline, no backend needed.
- **Multiple phones (online rooms):** each player uses their own phone. Built on Supabase (Postgres, RLS, Realtime). Roles are dealt and scored **on the server**.

Stack: React 18 · TypeScript · Tailwind CSS · Framer Motion · Lucide · Zustand · Supabase · vite-plugin-pwa.

---

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # game-engine unit tests (dealing, validation, scoring)
npm run build      # production build in dist/ (includes service worker)
npm run preview    # serve the production build
```

One-phone mode works right away. Online mode shows a "not configured" screen until you add Supabase credentials.

## Project layout

```
src/
  game/engine.ts         Pure game logic: secure shuffle, deck fitting, validation, scoring, ranking
  game/engine.test.ts    Vitest unit tests
  store/store.ts         Zustand store (persisted to localStorage): settings, setup, local game, history, stats
  lib/i18n.ts            English + Malayalam strings
  lib/sound.ts           Web Audio sound effects (no audio files; work offline)
  components/            Chit (flip card), SecretReveal, CharacterEditor, ScoreTable, RoundViews, UI kit
  screens/               Splash, menu, mode select, setup, reveal, investigation, result, scoreboard, settings, history, stats
  online/                Supabase client, RPC wrappers, useRoom realtime hook, online screens
supabase/migrations/     Database schema, RLS policies and RPC functions
```

## Game rules (defaults, all configurable)

| Character | Points |
|---|---|
| King (രാജാവ്) | 1000 |
| Minister (മന്ത്രി) | 800 |
| Police (പോലീസ്) | 500 |
| Soldier (സൈനികൻ) | 300 |
| Citizen (പൗരൻ) | 100 |
| Thief (കള്ളൻ) | 0 |

- The deck always has as many cards as players, with exactly one Police and one Thief. With 4 players the deck is King/Minister/Police/Thief; above 6 players extra Citizens are added (the "Auto-fit" button does this, and you can add your own characters).
- Police guesses right: Police gets their points, Thief gets *Thief points when caught* (default 0).
- Police guesses wrong: Police gets *Police points when wrong* (default 0), Thief gets their points + *Thief bonus* (default 500).
- Everyone else always gets their character points.
- Optional round limit (3/5/10/20) or unlimited; the winner is announced at the end.

## Privacy in one-phone mode

- Each turn starts with "Pass the phone to *name*" → "I'm *name*" → covered chit → tap to reveal.
- The character is only put in the page when revealed, and is hidden immediately on "Hide", when the app is backgrounded, or after an optional auto-hide countdown (Settings).
- A player is marked as having seen their chit the moment it is revealed, so it can't be opened again by someone else, even after a refresh.
- The public screens never show roles until the round result.

---

## Online mode: Supabase setup

1. **Create a project** at [supabase.com](https://supabase.com).
2. **Enable anonymous sign-ins:** Dashboard → Authentication → Sign In / Providers → *Allow anonymous sign-ins* → on. Players are identified by an anonymous user per device, so a refresh or reconnect returns them to the same seat.
3. **Run the migration.** Either:
   - Dashboard → SQL Editor → paste `supabase/migrations/20261207000000_kallanum_policeum.sql` → Run, or
   - with the Supabase CLI: `supabase link --project-ref <ref>` then `supabase db push`.
4. **Realtime:** the migration adds `rooms`, `room_players` and `rounds` to the `supabase_realtime` publication. (Check Database → Publications if your project uses a custom setup.)
5. **Environment variables:** copy `.env.example` to `.env.local` and fill in Project Settings → API → *Project URL* and *anon public key*:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
6. Restart `npm run dev`.
7. *(Optional)* Clean up idle rooms daily with pg_cron:
   ```sql
   select cron.schedule('cleanup-rooms', '0 3 * * *', $$select public.cleanup_stale_rooms()$$);
   ```

### Testing the backend

`node scripts/online-smoke-test.mjs` signs in 4–5 anonymous players against the project in `.env.local` and runs 37 checks: joining, reconnecting, duplicate names, private chits, Police-only accusation, double submissions, server scoring, round limit, rematch, host hand-over and room cleanup.

### How the server keeps it fair

- Clients have **SELECT only**. Every change goes through `SECURITY DEFINER` functions (`create_room`, `join_room`, `start_round`, `mark_seen`, `submit_accusation`, …) which check who is calling and what state the room is in.
- `start_round` validates the deck (cards = players, one Police, one Thief, 4–10 players) and shuffles with `gen_random_bytes` (cryptographically secure).
- Secret roles live in `round_roles`. RLS lets a player read **only their own row** until the round is resolved; then everyone in the room can read that round. `round_roles` is not on the realtime publication.
- The Police's identity is only published when the investigation starts.
- `submit_accusation` locks the room row, accepts one call only from the current Police, and computes scores on the server. Duplicate or late submissions are rejected.
- Room codes are 6 characters from a 32-symbol alphabet with no look-alike characters (0/O, 1/I).

### Disconnects

- Presence shows who is online (green/grey dot).
- A player who refreshes or reconnects is put back in their seat.
- The host can **continue without** players who haven't opened their chit, **cancel** a stuck round (no points), and **remove** players between rounds.
- If the host leaves, the next player becomes host. Empty rooms are deleted.

---

## Deployment

**Live site:** https://kallanum-policeum.pages.dev (Cloudflare Pages project `kallanum-policeum`, direct upload).

To publish a new version:

```bash
npm run build
npx wrangler login            # once; approve in the browser within a couple of minutes
npx wrangler pages deploy dist --project-name kallanum-policeum
```

Or, without Wrangler: zip the *contents* of `dist/` with forward-slash paths and upload it in Cloudflare → Workers & Pages → kallanum-policeum → Create deployment. (Windows' built-in "Compress-Archive" writes backslash paths, which break the site.)

It's a static site, so any static host works.

**Vercel / Netlify / Cloudflare Pages**
- Build command: `npm run build`
- Output directory: `dist`
- Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables (optional; without them only one-phone mode is offered).
- Serve over HTTPS, which installation and the service worker need.

After deploying, open the site on a phone:
- **Android (Chrome):** menu → *Install app* (or the *Install app* button on the main menu).
- **iOS (Safari):** Share → *Add to Home Screen*.

The service worker pre-caches the app shell and caches the Google Fonts, so one-phone mode works offline after the first visit.

## Android APK (Capacitor)

The `android/` folder is a Capacitor 6 project that packs the built web app into a native APK, so it runs fully offline.

Requirements: JDK 17 and the Android SDK (platform 34, build-tools 34). Set `sdk.dir` in `android/local.properties`.

```bash
npm run build                 # build the web app into dist/
npx cap sync android          # copy dist/ into the Android project
node scripts/android-assets.mjs   # (only after re-creating android/) icons + splash
cd android && ./gradlew assembleDebug
# → android/app/build/outputs/apk/debug/app-debug.apk
```

To install on a phone: copy the APK to the phone, open it, and allow "Install unknown apps" for your file manager when Android asks.
For Play Store releases build `./gradlew bundleRelease` with your own signing key.

Online mode inside the APK uses the Supabase keys that were in `.env.local` at `npm run build` time.

## Regenerating icons

Icons are generated from `public/favicon.svg`:

```bash
npm run icons
```
