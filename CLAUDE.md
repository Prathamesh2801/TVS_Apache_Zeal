# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Event kiosk frontend for the TVS Apache 2026 "#TuRaceLaga" bike game: a **registration** page (tablet, portrait) and a live **leaderboard** page (TV, portrait 9:16). The game itself (TFT screen) is a separate app that talks to the same PHP backend.

## Commands
- `npm run dev`: Vite dev server on all interfaces (port 5173; open the Network URL from the tablet/TV on the LAN)
- `npm run build`: builds `dist/`, deployed as-is next to the PHP backend
- `npm test`: `node --test src/**/*.test.js` (only `utils/newEntrants.test.js`); run a single file with `node --test src/utils/newEntrants.test.js`

## Architecture
Stack follows the user's `/react-architecture` standard: React + Vite + JSX, TailwindCSS v4 (`@tailwindcss/vite`), React Router `createHashRouter`, Framer Motion, React Icons. Kept deliberately small: no `features/`, `hooks/`, `constants/` or `App.jsx` until the app needs them.
- **Routes** (`src/routes/index.jsx`): `#/` → `pages/RegistrationPage.jsx` (tablet), `#/leaderboard` → `pages/LeaderboardPage.jsx` (TV), anything else redirects to `#/`. `main.jsx` renders `RouterProvider` (from `react-router/dom`; react-router v8).
- Both pages wrap their content in `components/Frame.jsx` (art bands, logo, hashtag image `assets/hashtag.svg`). Each page renders its own `<h1>`.
- Framer Motion: registration screen fade (`AnimatePresence` keyed on status) and the leaderboard entry/reflow/exit animations (see Leaderboard).
- **API config**: the build reads `window.APP_CONFIG.API_BASE` from `public/config.js`, a plain script copied unbundled to `dist/` and editable on the server without rebuilding. In dev (`import.meta.env.DEV`), `services/api.js` uses `/API` instead, which `vite.config.js` proxies to `http://192.168.1.88/ministack/TVS_Apache_2026/API`. **No .env files**: the user wants config.js only.
- **All backend calls go through `api()` in `src/services/api.js`**. It turns `{success:false, message}` into a thrown `Error(message)`.
- `base: './'` in vite.config, so `dist/` works from any subfolder. There's one `index.html`; the hash router covers both screens, so Apache needs no rewrites. Assets live in `src/assets` (imported, hashed), not `public/`.

## Backend contract (PHP, `api.php`; docs at the API base URL)
Field names are case-sensitive: `id, Name, Age, Status, Total_Laps, Average_Speed, Total_Distance`.
```
POST {Name, Age}                    → Created
PUT  {id, Status:"Start"}           Created → Start       (registration page START button)
PUT  {id, Status:"Cancelled"}       Created → Cancelled   (CANCEL button; not allowed after Start → 400)
PUT  {id, Total_Laps, Average_Speed, Total_Distance} Start → Complete   (sent by the game, never by us)
PUT  {id, Status:"Restart"}         Complete → Restart    (RESTART button; only from Complete, Start → Restart is a 400). Final.
GET  ?id=N                          record in any status
GET  (no id)                        latest Created record (the game polls this); if none and the newest record is Restart:
                                    404 {message:'Data not found', Status:'Restart'}, which is the game's reset signal
GET  leaderboard.php[?limit=N]      ranked Complete+Restart records, top 5 by default. The most recently completed
                                    record has Is_Latest:true and, if it ranks below the top, is appended with its real Rank.
                                    Fields: Rank,id,Name,Age,Total_Laps,Total_Distance,Average_Speed,Is_Latest. 404 'Data not found' when none
```
Errors: 400 invalid input or wrong transition, 404 not found, 409 already Complete/Restart/Cancelled. Backend docs (with changelog) are at the API base URL.

## Registration flow (`pages/RegistrationPage.jsx`)
`record.Status` drives the view: form → Created (START/CANCEL) → Start (polls `GET ?id` every 2s until the game completes; RESTART is shown but disabled because the backend rejects it here) → Complete (lap data + enabled RESTART; **no auto-reset**, since RESTART is what tells the game to reset) → `PUT Restart` → blank form. Cancelled auto-resets to the form after 5s. `show()` treats a Restart record as "no record". The current id is kept in `localStorage` so a refresh mid-race resumes. On a failed PUT it re-GETs the record so the screen can't get stuck.

## Leaderboard (`pages/LeaderboardPage.jsx`)
- `getLeaderboard(TOP)` polls `leaderboard.php?limit=5` every 3s (`TOP = 5`): the top 5, plus the latest finisher appended with their real rank when they place lower (6 rows). **The server ranks**: Total_Laps, then Total_Distance, then Average_Speed, with ties going to the lower id. The page shows the server's `Rank` and does no sorting. The `Is_Latest` row gets a glowing cream outline. When ranks jump, a "•••" marker sits in the row gap before the appended row (zero height). **Rows always fill `ROWS_U`**: 5 rows spread out (`pitch(n)`), 6 rows close up, gaps equal either way (`spread` state; inline `marginBottom`), so the table never changes height. Table is 96% wide (side breathing room); row text uses `text-row`/`text-rowhead`. **Cells never truncate**: one line (names may wrap to two), and `fitCells` (rows, flying card and header carry `data-fit`) shrinks the font of any cell that still doesn't fit, after each render and on resize. The table unit is capped at 1vw so headers always fit at full size. A 404 'Data not found' means nobody has finished yet → `[]`. leaderboard.php sends CORS headers and a plain GET needs no preflight, so the leaderboard works cross-origin.
- **Sound** (`assets/sounds/J_new-leader.mp3`): plays **only when someone new makes the top 5** (`Rank <= TOP`), never for a finisher below it, never on first load, never for rows that only move (`utils/newEntrants.js`). Browsers block unattended audio: a silent test play on load detects this and shows a "Tap to enable sound" button (one tap unlocks it for the session). To avoid the tap on the TV, launch the kiosk browser with `--autoplay-policy=no-user-gesture-required`.
- **Entrance sequence** for the latest finisher (`Is_Latest`, new since the last poll), driven by `useAnimate` in an effect on `intro` state:
  1. The table dims (`.lb-dim`) and a spotlight card (`.lb-spot`) pops up big with name and laps, speed and distance. The sound plays here if they made the top 5.
  2. The spotlight shrinks away as the flying card (`.lb-fly`, styled like a row) drops into the rank 1 slot.
  3. The card steps down one slot per ~0.24s while its counter rolls 1 → 2 → 3… If the rider is appended below the top 5, it carries on past the "•••" with the counter running fast (`animateValue`, `counting` = no roll).
  4. At the real slot `commit()` swaps in the new data: rows below glide down (`layout`) and the pushed-out row slides out. The real row mounts under the card with `initial={false}` (`landedId`) and gets the light sweep. Then the card is removed, so the hand-off is seamless.
  - Slot positions are computed in --spacing units (`HEADER_U`, `ROW_H`, `ROWS_U`/`pitch`; the gap marker adds none; measured via a 100-unit probe `unitRef`). **Keep them in sync with the row/header/gap classes.** The shared `row` class has no `position` (real rows add `relative`, the card `absolute`); mixing both breaks the card's position.
  - When the new rider adds a 6th row, `spread` switches at the start of the sequence, so the rows close up during the spotlight and the bottom slot is free. The descent uses the shown spacing; the final slot uses the new data's spacing (`finalY`).
  - Polls arriving mid-sequence wait in `queued` (`busy` ref) and apply afterwards. The sequence is ~3–3.7s.
  - Other changes: other newcomers slide in, ranks roll when they change, and leaving rows slide out right (`AnimatePresence initial={false} mode="popLayout"` over a flat keyed list). The `Is_Latest` row keeps `animate-glow` (passive). `MotionConfig reducedMotion="user"`.
- `DIVIDERS` and the `grid-cols-[…]` / `pl-[3.7%] pr-[5.1%]` classes in LeaderboardPage.jsx encode the same column edges from the design; change them together.

## Styling (Tailwind v4, `src/index.css`)
- **Full-bleed, any ratio** (`.frame` in index.css, `components/Frame.jsx`). No letterboxing; the tablet may be held either way:
  - *Portrait*: art bands span 100% width, anchored top/bottom. Logo and paddings use `vw` (`w-[45vw]`, `pt-[17vw]`/`pt-[19vw]`, taken from the designs) so they stay locked to the bands. Content sits in a `flex-1 min-h-0` body (centred) between logo and hashtag. Registration: the rider photo fills the top ~74vw, so a `spacer` (`basis-[26vw]`, shrinkable) keeps the form below it; the page is `portrait:h-dvh`, so on cramped screens (3:4, the Finished view) the spacer gives way instead of the page scrolling.
  - *Landscape registration*: `reg-land.jpg` (TFT art) with `cover`, anchored left. The art is scaled to `--iw` (≥119vw) and shifted so its free column between rider and strokes (centred at 42% of the art) sits mid-screen; content is centred, `--half` of `--iw` either side. Classes switch with Tailwind's `landscape:` variant.
  - *Landscape leaderboard*: same shifted TFT art (`--land`), wider `--half` for the table. *Portrait leaderboard* (the 9:16 TV): title + table are centred between logo and hashtag (`motion` `layout="position"`, only moves while fewer than 5 riders exist). The page unit `--u` shrinks on wide portraits (3:4). `.lb-table` gets its own larger `--spacing` (up to 1vw) so the table (69.5 units) fills the height. The entrance slots stay right because `unitRef` measures inside the table. The height constants (62vw, 46, 69.5, 116) live in index.css: update them if logo/title/row sizes change.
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
