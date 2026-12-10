# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Event kiosk frontend for the TVS Apache 2026 "#TuRaceLaga" bike game: a **registration** page (tablet, portrait) and a live **leaderboard** page (TV, portrait 9:16). The game itself (TFT screen) is a separate app that talks to the same PHP backend.

## Commands
- `npm run dev`: Vite dev server on all interfaces (port 5173; open the Network URL from the tablet/TV on the LAN)
- `npm run build`: builds `dist/`, deployed as-is next to the PHP backend
- `npm test`: `node --test src/**/*.test.js` (only `utils/newEntrants.test.js`); run a single file with `node --test src/utils/newEntrants.test.js`

## Architecture
Stack follows the user's `/react-architecture` standard: React + Vite + JSX, TailwindCSS v4 (`@tailwindcss/vite`), React Router `createHashRouter`, Framer Motion, React Icons. Kept deliberately small: no `features/`, `hooks/`, `constants/` or `App.jsx` until the app needs them.
- **Routes** (`src/routes/index.jsx`): `#/` → `pages/RegistrationPage.jsx` (tablet), `#/leaderboard` → `pages/LeaderboardPage.jsx` (TV), `#/terms` → `pages/TermsPage.jsx` (T&C reader; pdf.js is big, so it's a separate chunk via the route's `lazy` (not React.lazy + Suspense, which blanked the screen ~300ms), preloaded by the form with `loadTermsPage()`), anything else redirects to `#/`. `main.jsx` renders `RouterProvider` (from `react-router/dom`; react-router v8).
- Both pages wrap their content in `components/Frame.jsx` (art bands, logo, hashtag image `assets/hashtag.svg`). Each page renders its own `<h1>`.
- Framer Motion: registration screen fade (`AnimatePresence` keyed on status) and the leaderboard entry/reflow/exit animations (see Leaderboard).
- **T&C** (`services/terms.js`): `window.APP_CONFIG.TERMS` in `public/config.js` sets the tick-box wording (`TEXT` + `LINK_TEXT`) and the `PDF` path (default `./terms.pdf`, `public/terms.pdf` is a placeholder until the client's file arrives), so all of it can change on the server without a rebuild. `TermsPage` draws the PDF with `react-pdf` (pdf.js, worker bundled, no CDN) at the screen width (tablets can't reliably show PDFs inline); BACK returns to the form (`navigate(-1)`, or `#/` when opened directly). It scrolls in its own `fixed` box with `scrollbar-gutter: stable`: a page-level scrollbar appearing narrowed the width and made every page redraw (flicker). The form shows `LINK_TEXT` as an outlined cream pill button (document icon) next to the tick box. The form's typed values and tick live in the in-memory `draft` while the rider reads; it's cleared on a successful POST (and by a refresh).
- **API config**: the build reads `window.APP_CONFIG.API_BASE` from `public/config.js`, a plain script copied unbundled to `dist/` and editable on the server without rebuilding. In dev (`import.meta.env.DEV`), `services/api.js` uses `/API` instead, which `vite.config.js` proxies to `http://192.168.1.88/ministack/TVS_Apache_2026/API`. **No .env files**: the user wants config.js only.
- **All backend calls go through `api()` in `src/services/api.js`**. It turns `{success:false, message}` into a thrown `Error(message)`.
- `base: './'` in vite.config, so `dist/` works from any subfolder. There's one `index.html`; the hash router covers both screens, so Apache needs no rewrites. Assets live in `src/assets` (imported, hashed), not `public/`.

## Backend contract (PHP, `api.php`; docs at the API base URL)
Field names are case-sensitive: `id, Name, Phone, Status, Total_Laps, Average_Speed, Total_Distance`. `Phone` (2026-12-10, replaced `Age`): a string of 7-15 digits with an optional leading `+`; older records return `Phone: null`; the leaderboard never includes it.
```
POST {Name, Phone}                  → Created
PUT  {id, Status:"Start"}           Created → Start       (registration page START button)
PUT  {id, Status:"Cancelled"}       Created → Cancelled   (CANCEL button; not allowed after Start → 400)
PUT  {id, Total_Laps, Average_Speed, Total_Distance} Start → Complete   (sent by the game, never by us)
PUT  {id, Status:"Restart"}         Complete → Restart    (RESTART button; only from Complete, Start → Restart is a 400). Final.
GET  ?id=N                          record in any status
GET  (no id)                        latest Created record (the game polls this); if none and the newest record is Restart:
                                    404 {message:'Data not found', Status:'Restart'}, which is the game's reset signal
GET  leaderboard.php?limit=5&recent=5&duplicate=false   {top, recent}: ranked Complete+Restart records (top 5) and the
                                    last 5 finished players NOT in top (newest first, by Completed_At), each with its real
                                    all-time Rank. The most recently completed record has Is_Latest:true (in top or recent). Without `recent` the
                                    old shape ({data}, latest appended below the top) is returned; we don't use it.
                                    Fields: Rank,id,Name,Total_Laps,Total_Distance,Average_Speed,Completed_At,Is_Latest. 404 'Data not found' when none
```
Errors: 400 invalid input or wrong transition, 404 not found, 409 already Complete/Restart/Cancelled. Backend docs (with changelog) are at the API base URL.

## Registration flow (`pages/RegistrationPage.jsx`)
`record.Status` drives the view: form (NAME + CONTACT NO + T&C tick box; SUBMIT is disabled until it's ticked; the phone input takes exactly 10 digits behind a fixed "+91" label (non-digits and a pasted +91/0 prefix dropped as typed; no maxLength, which would cut a paste first) and the page sends `+91` + the digits, autocomplete off on the shared kiosk; the number is never shown on screen) → Created (START/CANCEL) → Start (polls `GET ?id` every 2s until the game completes; RESTART is shown but disabled because the backend rejects it here) → Complete (lap data + enabled RESTART; **no auto-reset**, since RESTART is what tells the game to reset) → `PUT Restart` → blank form. Cancelled auto-resets to the form after 5s. `show()` treats a Restart record as "no record". The current id is kept in `localStorage` so a refresh mid-race resumes. On a failed PUT it re-GETs the record so the screen can't get stuck.

## Leaderboard (`pages/LeaderboardPage.jsx`)
- `getLeaderboard(TOP, RECENT)` polls `leaderboard.php?limit=5&recent=5` every 3s and gets `{top, recent}`. **The server ranks** (Total_Laps, then Total_Distance, then Average_Speed; ties: lower id); the page shows the server's `Rank` and does no sorting. Two stacked boards (`Board` component, same columns): **Top 5** all-time, then **RECENT RIDERS** (heading only, no column header row): the last 5 finishers outside the top 5 (`duplicate=false`), newest first, each with their real all-time rank. Stacked in landscape too, never side by side. A rider is never in both. Same-name riders are different records (keyed by id). The `Is_Latest` row glows (cream outline). Each board reserves 5 rows (`ROWS_U`), so nothing moves as riders arrive. Table is 96% wide; row text `text-row`/`text-rowhead`. **Cells never truncate**: one line (names may wrap to two), and `fitCells` (rows, flying card and headers carry `data-fit`) shrinks any cell that still doesn't fit, after each render and on resize. A 404 'Data not found' → both lists empty. leaderboard.php sends CORS headers and a plain GET needs no preflight, so the leaderboard works cross-origin.
- **Sounds** (`assets/sounds/`): `J_good-run.mp3` (2.6s) for **every** new finisher, playing while the card steps down the ranks; then `J_new-leader.mp3` (6.5s) as a **bonus only for a new top 5**, starting as good-run ends (on landing). Never on first load. **No sound is ever cut off**: `play()` waits for a sound to finish before replaying it and resolves when playback really starts (the steps are timed from that); the next rider's entrance waits until both sounds have ended (`finished()`, capped so a stuck sound can't freeze the board). Browsers block unattended audio: a silent test play on load detects this and covers the leaderboard with a full-screen "TAP TO START" gate (one tap anywhere unlocks sound for the session and reveals the board). To avoid the tap on the TV, launch the kiosk browser with `--autoplay-policy=no-user-gesture-required`.
- **Entrance sequence** for the latest finisher (`Is_Latest`, new in `top` or `recent` since the last poll; `utils/newEntrants.js`), driven by `useAnimate` in an effect on `intro` state:
  1. The boards dim (`.lb-dim`) and a spotlight card (`.lb-spot`) pops up big with name and laps, speed and distance.
  2. good-run starts; the spotlight shrinks away as the flying card (`.lb-fly`, styled like a row) drops into the rank 1 slot.
  3. The card steps down the top board while its counter rolls 1 → 2 → 3…; **the steps share good-run's length**, so it lands as the sound ends (rank 1 holds the slot). Ranked below the top 5: after the 5th slot it jumps to the first recent row, the counter running fast to the real rank (`animateValue`, `counting` = no roll).
  4. On landing `commit()` swaps in the new data: in the board it landed on, rows below glide down (`layout`), the pushed-out row slides out, and the real row mounts under the card with `initial={false}` (`landedTop`/`landedRecent`) and gets the light sweep. Then the card is removed, so the hand-off is seamless. A top 5 then plays new-leader; the next rider waits until every sound has ended.
  - Slot positions: top board `offsetTop` + `HEADER_U` + `PITCH` × index (the recent board has no header: its first row is at its `offsetTop`), in --spacing units measured by a 100-unit probe (`unitRef`). **Keep `HEADER_U`/`ROW_H`/`GAP_U` in sync with the row/header classes.** The shared `row` class has no `position` (real rows add `relative`, the card `absolute`); mixing both breaks the card's position.
  - Polls arriving mid-sequence wait in `queued` (`busy` ref) and apply afterwards. The sequence is ~4.5s, plus ~6s more for a top 5 (the bonus).
  - Other changes (e.g. two finishers between polls): newcomers slide in, ranks roll when they change, leaving rows slide out right (`AnimatePresence initial={false} mode="popLayout"`). `MotionConfig reducedMotion="user"`.
- `DIVIDERS` and the `grid-cols-[…]` / `pl-[3.7%] pr-[5.1%]` classes in LeaderboardPage.jsx encode the same column edges from the design; change them together.

## Styling (Tailwind v4, `src/index.css`)
- **Full-bleed, any ratio** (`.frame` in index.css, `components/Frame.jsx`). No letterboxing; the tablet may be held either way:
  - *Portrait*: art bands span 100% width, anchored top/bottom. Logo and paddings use `vw` (`w-[45vw]`, `pt-[17vw]`/`pt-[19vw]`, taken from the designs) so they stay locked to the bands. Content sits in a `flex-1 min-h-0` body (centred) between logo and hashtag. Registration: the rider photo fills the top ~74vw, so a `spacer` (`basis-[26vw]`, shrinkable) keeps the form below it; the page is `portrait:h-dvh`, so on cramped screens (3:4, the Finished view) the spacer gives way instead of the page scrolling.
  - *Landscape registration*: `reg-land.jpg` (TFT art) with `cover`, anchored left. The art is scaled to `--iw` (≥119vw) and shifted so its free column between rider and strokes (centred at 42% of the art) sits mid-screen; content is centred, `--half` of `--iw` either side. Classes switch with Tailwind's `landscape:` variant.
  - *Landscape leaderboard*: same shifted TFT art (`--land`), wider `--half` for the table, unit capped at 0.6dvh so both boards fit the height. *Portrait leaderboard* (the 9:16 TV): title + boards centred between logo and hashtag, one unit for all: `min(1vw, (100dvh - 62vw) / 145.5)` (logo + paddings 62vw; title + hashtag ~46 units; `.lb-table` 99.5 units). Update those constants if logo/title/row sizes change.
- **Content unit**: `.frame` redefines Tailwind's `--spacing` (portrait: `min(1vw, 1dvh × ratio)`), so normal utilities (`w-65`, `gap-3.5`, `h-5.5`) fit whichever side limits. Font sizes (`text-title`, `text-label`, …) are in `@theme inline` so they resolve per element too. Spacing values must be multiples of 0.25 or Tailwind silently drops the class.
- `index.css` also holds `@font-face`, theme tokens (`ink`, `brand`, `cream`, `font-gilroy`) and gradient utilities (`bar-gradient`, `row-gradient`, `divider-fade`, `title-rule`).
- **Art** (client update of 2026-12-09, `raw-assests/09_client_creatives/`): rendered from the .ai files with PyMuPDF (.ai files are PDF-compatible). Only `Registration page`, `Leaderboard Screen` and `TFT Screen` page 1 are ours; TFT pages 2-8 and `Speedometer` are game screens. The rider is now a photo (masked raster) in the registration and TFT art; the leaderboard has only checkered flags. Before rendering, the logo and hashtag vectors (white / `(0.92,0.18,0.23)` fills, removed as whole groups since one path can span several letters) and all text are redacted.
  - Bands `{reg,lb}-{top,bottom}.jpg`: their inner-edge background pixels were recoloured to exactly `#110b0d` (art pixels untouched) so they meet the page background without a seam. Redo that after any re-render.
  - `reg-land.jpg`: TFT Screen.ai page 1, logo and hashtag removed. Its right-most pixel column (a grey edge line in the source) was overwritten in the reg bands.
  - `hashtag.svg`: the client's `#TU RACE LAGA` lettering (outlined vectors, not a font), redrawn from the leaderboard art. Width `w-50` (registration) / `w-61` (leaderboard), from the designs.
  - The portrait designs *link* the logo (`raw-assests/Link/TVS Logo Raw.png` → `logo.png`); the app overlays it.
- Fonts: Gilroy SemiBold (form) and Gilroy Bold Italic (leaderboard) from `raw-assests/Fonts`. The hashtag is an image, not text.

## Known backend gaps (as of 2026-12-07)
CORS headers are present, but `OPTIONS` on api.php returns 405 (it must return 2xx for browser PUT/JSON-POST preflights), so the registration page fails cross-origin until that's fixed. The leaderboard is unaffected. The dev proxy avoids the problem, and so does serving `dist/` from the same Apache host as the API.
