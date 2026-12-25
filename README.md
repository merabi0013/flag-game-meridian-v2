# Meridian — React Edition

This is the same flag-guessing game (categories, difficulty modes, game
length, scoring, streaks, flag rendering) rebuilt in React with a
component-based, mobile-portable architecture. It's a **migration**, not a
redesign — see "What changed vs. what didn't" below.

The optional accounts backend (`server/`) is unchanged from the previous
version and works exactly the same way; only how it serves the frontend
was updated (see "Running with accounts").

```
meridian-react/
├── index.html              Vite entry (mounts <div id="root">)
├── vite.config.js
├── src/
│   ├── main.jsx              React root
│   ├── App.jsx                Router + providers
│   ├── screens/                One component per route
│   │   ├── Home.jsx              Category + game-length + difficulty setup
│   │   ├── Game.jsx               Gameplay screen
│   │   └── Results.jsx             End-of-round summary (rendered by Game)
│   ├── components/               Reusable, single-responsibility UI
│   │   ├── Header.jsx, Button.jsx, ProgressBar.jsx, ScoreDisplay.jsx
│   │   ├── FlagDisplay.jsx, AnswerOption.jsx, AnswerInput.jsx
│   │   ├── CategoryCard.jsx, CategoryGrid.jsx
│   │   └── GameModeSelector.jsx, DifficultySelector.jsx, TimerToggle.jsx
│   │   └── MissedFlagsList.jsx
│   ├── hooks/
│   │   ├── useGame.js               Wraps gameLogic.js in a React reducer
│   │   └── useAuth.js                Session check, login URLs, logout
│   ├── context/
│   │   ├── AuthContext.jsx            App-wide session (one useAuth() call)
│   │   └── ToastContext.jsx            Tiny toast notification
│   ├── utils/                          ← the portable / framework-agnostic layer
│   │   ├── gameLogic.js                  Pure reducer: the entire game engine
│   │   ├── countryUtils.js                Answer matching, aliases, MC options
│   │   ├── categories.js                   Continent/region/world definitions
│   │   ├── shuffle.js                       Fisher-Yates
│   │   └── storage.js                        Guest stats (localStorage)
│   ├── data/
│   │   ├── countries.json                 197-entry dataset (unchanged)
│   │   ├── usStates.json                  50 US state flags
│   │   └── countries.js                     Loader + getCountryById()
│   └── styles/
│       ├── main.css, game.css, responsive.css   Unchanged from the previous version
│       └── index.css                              Imports the three above
└── server/                             Optional accounts backend (unchanged logic)
```

## What changed vs. what didn't

**Unchanged (ported as-is or near-as-is):**
- All CSS (`styles/main.css`, `game.css`, `responsive.css`) — copied
  verbatim. Same colors, type, spacing, cards, buttons, border radius,
  animations.
- `data/countries.json` — identical 197-entry dataset.
- Scoring formula, hint penalty, streak bonus, text-matching leniency and
  aliases, multiple-choice option generation, game-length modes
  (10/20/All/Custom) with duplicate-free question selection, and the
  flag `object-fit: contain` fix — all ported rule-for-rule into
  `utils/gameLogic.js` and `utils/countryUtils.js`.
- The optional backend (`server/`) — same Express routes, same Passport
  Google/Discord OAuth setup, same SQLite schema, same
  server-recomputes-stats-from-stored-rows approach. It now also serves
  the React build's `dist/` folder with a client-side-routing fallback
  (previously it served three separate static HTML pages).

**Changed (the point of this migration):**
- Vanilla JS + hand-written DOM updates → React function components +
  hooks.
- Three separate HTML pages (`index.html`/`game.html`/`profile.html`) →
  one single-page app with three routes (`react-router-dom`).
- The old `game.js` event-emitter engine → `utils/gameLogic.js`, a pure
  `(state, action) → state` reducer with **no DOM, no React, no browser
  APIs** — see "Mobile portability" below.
- `data/countries.json` is now bundled at build time via a static import
  (Vite handles JSON imports natively) instead of `fetch()`'d at runtime,
  so the old loading spinner for the dataset is no longer needed.
- No new gameplay features were added in this migration, per the brief.

## Mobile portability

The brief's real goal was preparing for a future React Native/Expo
version, so the split is intentional:

- **Portable (no DOM/browser APIs), directly reusable in a React Native
  screen:** `utils/gameLogic.js`, `utils/countryUtils.js`,
  `utils/categories.js`, `utils/shuffle.js`, `data/countries.json`. These
  files import nothing from `react-dom`, `window`, or any web-only API.
- **Portable with a one-line swap:** `utils/storage.js` uses
  `localStorage`; a React Native port swaps that for `AsyncStorage` and
  keeps every function signature identical.
- **Web-only, would be rewritten (not ported) for React Native:**
  everything in `components/` and `screens/` (JSX targeting DOM
  elements/CSS classes), `App.jsx`'s `react-router-dom` usage, and
  `hooks/useAuth.js`'s `fetch`-based session check (React Native would
  use the same fetch API, so this one mostly carries over as-is too).

`hooks/useGame.js` is the one file that bridges the two: it's a thin
`useReducer` wrapper around `gameLogic.js` plus two small `useEffect`s
(timer tick, save-on-end). A React Native screen would write the same
kind of thin wrapper around the same `gameLogic.js` — the rules
themselves would never need to change.

## Running it

### Frontend only (guest mode)

```bash
npm install
npm run dev
# open http://localhost:5173
```

### Production build

```bash
npm run build     # outputs to dist/
npm run preview   # serve the build locally to sanity-check it
```

### With accounts (Google/Discord sign-in)

Same setup as before, just from a new location:

```bash
npm run build              # build the React app first
cd server
npm install
cp .env.example .env       # fill in SESSION_SECRET + OAuth credentials
npm start
# open http://localhost:8787 — serves the built React app AND the API
```

If you'd rather iterate on the frontend with Vite's dev server (hot
reload) while the backend runs separately, create `.env` at the project
root from `.env.example` and set `VITE_API_BASE=http://localhost:8787`,
then run `npm run dev` and `cd server && npm start` side by side. See
`server/.env.example`'s `CLIENT_URL` for the matching backend-side
setting.

Everything under "Authentication setup", "Database", "Geographic data",
and "What's real vs. what needs your configuration" from the previous
version's README still applies unchanged — the backend didn't change.

## US States category

All 50 states, in its own tab. State flag images come from
[flagcdn.com](https://flagcdn.com), the CDN of
[Flagpedia](https://flagpedia.net/us-states/download), which lists them as
public domain and based on Wikimedia Commons vector files. They are kept
separate from the countries, so World, the continents, the Daily Challenge and
the Atlas are unchanged.

## Learning mode

A switch on the main page and under each flag. After a flag is answered it shows
what the flag looks like, what it represents and some history. The Atlas uses
the same text.

The only source is the CIA World Factbook (retired February 2026), from a
public-domain [archive](https://github.com/factbook/factbook.json). Its coverage
is uneven: many countries have no history note or adoption date, Palestine has
no flag entry, and it does not cover US states. Where there is nothing, the app
says so. Rebuild with `scripts/build-flag-facts.py`.
In Solo and Toss and Play the round timer pauses while you read; a shared Lobby
timer does not.

## Daily Challenge and leaderboards

- `/daily`: 10 flags from the World set, Normal difficulty, the same for every
  player on a given UTC day. One attempt per browser; a refresh resumes it.
  Works without a backend.
- `/leaderboard`: Today, Yesterday and All time (sum of daily scores). The
  global table needs `server/` running (and `VITE_API_BASE` set when the
  frontend is on GitHub Pages). Only signed-in players appear, one result per
  day. Without a backend it shows your own recent results.
- Solo: one board per category, difficulty and length (10, 20 or All), showing
  each signed-in player's best game. Custom lengths, Daily rounds
  and Toss and Play are not ranked. Like the daily table, it needs
  `server/`.
- Scores are computed in the browser. The server rejects impossible values,
  but a determined player can still cheat.

## Online lobby

Multiplayer has two styles: **Toss and Play** (one shared device) and
**Lobby** (`/lobby`, one device each, up to 16). The host gets an `XX-XXXX`
letter code and an invite link, `/multiplayer/XX-XXXX`. It needs no backend:
PeerJS connects the devices, using its free public server for the
introduction. To use your own PeerServer, set `VITE_PEER_HOST`,
`VITE_PEER_PORT` and `VITE_PEER_PATH`.

The host sets up a lobby like a Solo game: 10, 20, All or a custom number of
flags, difficulty, an optional time limit per flag (none, 10, 20, 30 or custom seconds) and an
optional timer in minutes for the whole round.
Anyone, the host included, can move to **spectators** and back. Spectators see
who has finished each flag and every player's score, and can guess privately
without affecting the game.

### Limitations

- **GitHub Pages does not run the game.** It only serves the website and room
  links. The browser of the player who created the lobby runs the game.
- **The host must keep the page open.** Closing or refreshing it ends the
  lobby. Locking the phone or switching apps for long may disconnect players.
- A lobby that survives the host leaving would need a separate server or
  database.
- The public PeerJS server has no uptime guarantee, and some restrictive
  networks block device-to-device connections.
- Lobbies use the free categories only.
- A player who knows how to inspect the browser can work out answers.

## Deploying to GitHub Pages

The frontend (this repo, minus `server/`) can be built and published as a
static site on GitHub Pages, either at a project URL
(`https://<user>.github.io/<repo>/`) or a user/org root site
(`https://<user>.github.io/`), and is ready for a custom domain too.
GitHub Pages can only serve static files, so **the accounts backend
(`server/`) is not part of this and needs its own host** — see "What
still needs the backend" below for exactly what that means for players.

### How the frontend knows its own base path

Everything the app needs to run correctly under a subpath is driven by
one build-time value, `VITE_BASE_PATH` (read in `vite.config.js`):

- Asset URLs, the manifest, and the GitHub Pages 404-redirect fallback
  (`spa-404.html`, emitted as `dist/404.html` by `vite.config.js` with the base baked in, + the matching decoder in `index.html`) all resolve
  against it via Vite's `%BASE_URL%`/`import.meta.env.BASE_URL`, rather
  than assuming the app is hosted at `/`.
- React Router's `<BrowserRouter basename>` (`src/App.jsx`) is set from
  the same value, so every route (`/game`, `/profile`, `/admin`, ...)
  resolves under the subpath automatically — no route definitions
  needed to change.
- The two places that do a full-page navigation with a hardcoded path
  (`Game.jsx` and `MultiplayerGame.jsx`'s "Play Again", which
  intentionally hard-reloads to re-derive game config from the URL) and
  the sign-in return-URL logic (`Profile.jsx`, `Header.jsx`) all build
  their target from the real current path or `BASE_URL` rather than a
  literal `/...`.

You never need to set `VITE_BASE_PATH` yourself for a normal deploy —
see the next section — and it's simply unset (meaning `/`) for local
dev, `npm run build` without it, a custom domain, or a
`<user>.github.io` root repo.

### One-time GitHub setup

1. Push this repo to GitHub.
2. **Settings → Pages → Build and deployment → Source:** select
   **"GitHub Actions"** (not "Deploy from a branch" — the included
   workflow needs this setting).
3. If the accounts backend is deployed separately and you want the
   Pages build to talk to it, add its public URL as a repository
   variable: **Settings → Secrets and variables → Actions → Variables
   → New repository variable**, name `VITE_API_BASE`, value e.g.
   `https://meridian-api.onrender.com` (no trailing slash). Leave it
   unset to ship guest-mode-only, which still works fully.
4. Push to `main`. **Actions** will build and publish automatically —
   see `.github/workflows/deploy-pages.yml`.

The workflow computes the right base path for you (root `/` for a
`<user>.github.io` repo or a committed `public/CNAME`, `/<repo>/`
otherwise) by reading the repository's own name at build time — nothing
in this repo hardcodes `flag-game-meridian` or any other project name,
so forking or renaming it needs no code changes.

### Custom domain

Add a `public/CNAME` file containing just your domain
(`flags.example.com`) and configure the DNS record GitHub's docs
describe for Pages custom domains. The workflow detects the file and
automatically builds with a root base path, since a custom domain is
normally served at `/`, not `/<repo>/`. (No `public/CNAME` ships in this
repo — add your own; a real domain is never invented for you.)

### Deploying without the Actions workflow

Building locally and checking the result works the same way, if you'd
rather deploy some other way (a manual `gh-pages` branch push, etc.):

```bash
VITE_BASE_PATH=/your-repo-name/ npm run build
npm run preview   # sanity-check the build; note preview also needs the same base
```

`dist/` is what gets published — this repo intentionally does not
commit `dist/` itself (see `.gitignore`); it's rebuilt by CI on every
deploy instead.

### What still needs the backend

Once the frontend is on GitHub Pages by itself (no `VITE_API_BASE`
configured, or the configured backend unreachable), the app runs in
guest mode exactly as it already does locally without `server/` running
— nothing new was added for this. Concretely, that means:

- **Works fully, no backend needed:** solo play across every category,, local pass-and-play multiplayer, difficulty and game-length
  modes, guest stats and guest multiplayer history (both `localStorage`,
  as before).
- **Needs the backend deployed and `VITE_API_BASE` pointed at it:**
  Google/Discord sign-in, server-synced statistics across devices, the
  leaderboards and the admin panel.

Deploying `server/` itself is unchanged by this work — any Node host
that can run an Express app and give you a persistent disk for the
SQLite file (Render, Railway, Fly.io, a small VPS, etc.) works, following
"With accounts" above. Once it's live, set its URL as `CLIENT_URL` in
its own `.env` (this now also builds absolute post-login redirect URLs,
which is what makes split-origin — Pages frontend + separately hosted
backend — work at all; see `server/routes/auth.js`) and as the
frontend's `VITE_API_BASE`.

### Security notes specific to this split

- No secret of any kind is introduced on the frontend side by this
  change. `VITE_API_BASE` is a public URL, not a credential, and Vite
  variables are always inlined into the built JS bundle in plain text —
  never put anything else in a `VITE_*` variable (see `.env.example`).
- CORS (`server/index.js`) already restricts credentialed requests to a
  single configured `CLIENT_URL` origin; deploying the frontend
  elsewhere doesn't loosen that — you're expected to set `CLIENT_URL` to
  the real deployed frontend origin, not `*`.
- The GitHub Pages 404 fallback only ever re-encodes and restores a
  same-origin path (see `spa-404.html`); it does not introduce an
  open redirect, and it's inert (no-op) on a normal page load.

## Support / donation link

There's an optional external "Support the Game" link — a footer line on
every screen, plus a small, secondary note on the results screen (never
more prominent than Play Again). Both are driven entirely by
`src/config/appConfig.js`:

```js
export const SUPPORT_URL = 'YOUR_SUPPORT_PAGE_URL';
```

**As shipped, both UI elements render nothing at all** — not a
placeholder, not a disabled-looking link — because `SUPPORT_URL` is still
the placeholder string. Set it to your real page and they appear
automatically, e.g.:

```js
export const SUPPORT_URL = 'https://ko-fi.com/yourname';
```

**Recommendation:** [Ko-fi](https://ko-fi.com). For one-off tips it takes
0% platform fee (Buy Me a Coffee takes ~5% on its free tier), signup is
just as quick, and it's just as reputable/recognizable to players. Buy Me
a Coffee or GitHub Sponsors both work identically here if you'd rather
use one of those — just paste that URL into the same constant.

The link always opens in a new tab (`target="_blank" rel="noopener
noreferrer"`) and is a plain external `<a>`, not a React Router route, so
clicking it never touches game state, auth, or navigation — verified in
`Game.jsx` and the reducer, neither of which this feature touches at all.

## Administration

Administrators are the accounts whose email is listed in `ADMIN_EMAILS` when
they first sign in. Removing an email later does not revoke access: set
`is_admin` to 0 in the database for that.

At `/admin` an administrator can **pause**, **resume** and **remove** accounts,
and see a log of those actions. A paused account is signed out and cannot sign
in. Removing one deletes its game history. Nothing else can be changed there,
and every admin request is checked on the server.

## Multiplayer (local pass-and-play)

This is **local pass-and-play multiplayer, not online multiplayer**.
Multiple people take turns on the same device/screen — no WebSockets,
rooms, matchmaking, or remote players. That's a deliberate scope
decision, not a missing feature; see "A note on future online
multiplayer" below for how this was built to make that addition later
straightforward rather than a rewrite.

### How it extends the existing engine, not a second one

Nothing about matching, scoring, hints, or difficulty was reimplemented.
`utils/multiplayerLogic.js` imports and reuses, unchanged:
`shuffle()`, `isCorrectText()`, `buildMcOptions()`,
`countriesForCategory()`, and two functions promoted out of the solo
engine specifically for this — `scoreForCorrectAnswer()` and
`nextQuestionFields()` (see `utils/gameLogic.js`). The only genuinely new
logic is turn-order bookkeeping: whose turn is it, and crediting the
right player's score/streak instead of a single global one.

`hooks/useMultiplayerGame.js` mirrors `hooks/useGame.js` exactly in
shape (`useReducer` + one timer effect + one persist-on-end effect) —
same pattern, pointed at the multiplayer reducer and multiplayer
storage/endpoint instead.

### Selecting multiplayer

In game setup (Home), a **Solo / Multiplayer** toggle sits next to
Difficulty. Choosing Multiplayer changes the primary button to **Setup
Teams**, which — unlike Play — doesn't start a game. It navigates to
`/multiplayer/setup`, carrying the already-chosen category, difficulty,
game length, and timer setting along as URL parameters.

### Player names and turn order

The setup screen's textarea accepts names separated by commas, newlines,
or a mix of both (`"Alice, Bob\nCharlie"` → three players) — parsing and
validation live in `utils/playerNames.js`. Two people can share a
chosen name; the second (and later) is auto-suffixed (`"Sam"`,
`"Sam (2)"`) rather than silently merged or rejected, since merging would
corrupt turn-order attribution. **There is no maximum player count** —
the only floor is a minimum of 2 (you can't have pass-and-play with one
person). See "Polish pass" below for how a very large roster stays
usable in both the in-game display and the results screen.

**Written order** plays names in exactly the order entered. **Randomized**
shuffles the player list exactly once, when the game is created — verified
directly (see "Testing performed"): the frozen order is checked against
the actual current player on every single question of a 9-question,
3-player game, and the order array itself is confirmed byte-for-byte
unchanged after play. There is no per-question re-roll. The current
player for question index `i` is always `turnOrder[i % turnOrder.length]`
— a pure function of progress, not a separately-tracked pointer that
could drift.

Game length still means total flags for the whole game, not per player —
"20 flags, 3 players" is 20 questions total, distributed across players
by the turn order, cycling as needed.

### Scoring, independence, and the results screen

Every scoring rule (difficulty, hint penalty, streak bonus) applies
exactly as in solo — only to whichever player's turn it currently is.
Verified directly: one player's wrong answer resets only their own
streak while another player's in-progress streak is untouched in the
same game state update.

At the end, `screens/MultiplayerResults.jsx` ranks all players using
dense competition ranking (see "Polish pass" below) and shows each
player's score, correct/incorrect, accuracy, best streak, and total time.


### Guest vs. authenticated-host history — genuinely separate paths

- **Guest**: the completed game is saved to `localStorage` only
  (`utils/multiplayerStorage.js`, a different key from solo guest
  stats) — never sent to the backend as a permanent record.
- **Authenticated host**: the game is *also* POSTed to
  `/api/multiplayer-games`. The host is always the authenticated
  session's user — never a client-submitted id — and the payload is
  validated server-side before being stored: difficulty and guessing-order
  enums, at least 2 players (no upper bound — see "Polish pass"), each player's fields as non-negative integers
  within a sane bound, and a structural check that the sum of every
  player's turns taken equals the game's total question count (a
  question can only go to one player, so these must match — a real
  integrity check, not just per-field range validation).
- Other players never need their own accounts; their names are just
  data inside the host's history record.

Solo and multiplayer history are stored in **separate database tables**
(`games` vs. a new `multiplayer_games`) and shown in separate profile
sections ("Solo game history" / "Multiplayer game history"), never
merged.

### A pre-existing bug fixed while building this

While validating multiplayer's question-count bound, I found the solo
endpoint's was stale: `MAX_QUESTIONS` was hard-coded to `20` from before
the "10/20/All/Custom" game-length feature existed, meaning a completed
"World → All" game (197 questions) has been silently failing to sync to
signed-in users' accounts ever since (guest local stats were unaffected;
only the backend sync failed quietly). Fixed as a single shared,
documented constant (`server/lib/limits.js`) used by both the solo and
multiplayer endpoints — verified directly: a simulated 197-question solo
submission that would have 400'd against the old bound now succeeds.

### Admin visibility

The admin panel's new "Multiplayer games" section lists recent games
across every host (category, players, winner, timestamp) — read-only,
behind the same `requireAuth`+`requireAdmin` chain as everything else in
the admin API. Normal users can't see other hosts' multiplayer games;
verified directly (`403` on `/api/admin/multiplayer-games` as a normal
user).

### Polish pass: unlimited players, per-player time, in-game focus, fair ranking

A follow-up round refined the initial implementation in five ways,
without touching the reused solo engine or restarting/rebuilding
multiplayer's own core loop:

**No maximum player count.** The old `MAX_PLAYERS = 12` is gone from
both `utils/playerNames.js` and the backend's field validation. The
backend keeps a separate, generous anti-abuse ceiling
(`PLAYER_COUNT_ABUSE_CEILING = 2000` in `server/routes/multiplayer.js`)
purely against a malformed/malicious request — never surfaced anywhere
as a game rule, and far above anything a real host would type by hand.

**In-game display shows only the current player.** The old full-roster
table during active play is gone; `screens/MultiplayerGame.jsx` now
shows just the current player's name, score, streak, and total time —
everyone else's stats stay hidden until the results screen. This also
means the UI no longer assumes a small player count while a game is in
progress (a 50-player roster and a 2-player roster look identical
during play).

**Per-player cumulative time tracking**, entirely new in
`utils/multiplayerLogic.js`: a `turnStartedAt` timestamp marks when a
question became the current player's responsibility; resolving that
turn (answering or skipping — a hint alone does *not* end the turn, and
was verified directly to add nothing) adds the elapsed milliseconds to
that player's `totalTimeMs` and resets the clock for whoever's next.
This is a genuinely separate concept from the existing optional
whole-game countdown (`timerEnabled`/`timeRemaining`) — both can be
active at once and are shown as clearly separate, labeled stats
("Total time" vs. "Time left") exactly as the brief asked, never
conflated. Verified directly: one player's turn taking real wall-clock
time was confirmed to accumulate correctly across multiple non-
consecutive turns, without leaking so much as a millisecond onto
another player's total.

**Dense competition ranking**, in the new `utils/ranking.js`: players
sort by score descending, then `totalTimeMs` ascending as the tiebreak;
two players share a rank only when *both* fields match exactly, and the
next distinct group's rank continues immediately after with no gap
(`[1000,1000,900,800,800,800]` → `[1,1,2,3,3,3]`). This exact six-player
case from the brief is one of the automated tests. Time is always
compared as the raw number of milliseconds, never as a formatted
string, so ranking can't be thrown off by string comparison quirks.

**Scrollable results past 12 players.** Below 12, the results list
renders exactly as before. Above it, `.recent-list-scroll` (a max-height
plus `overflow-y: auto`) kicks in — every player is still present in the
markup and reachable by scrolling, none are hidden; verified directly
that a 20-player result renders the very first and very last player in
the list.

**Automatic randomization when players outnumber flags**, enforced in
the engine itself, not only the setup UI: `createMultiplayerInitialState`
compares the actual resolved player count against the actual resolved
question count (whatever "10/20/All/Custom" ultimately clamped down to —
see `count` already being the real, clamped number by the time it
reaches this screen) and forces `guessingOrder: 'randomized'` regardless
of what was requested, so a caller can't put the engine into an
inconsistent state by going around the UI. The setup screen mirrors this
live: typing past the flag count instantly disables the Written Order
button, selects Randomized, shows an explanatory warning directly below
the player list, and updates the natural-language description — and all
of it reverses automatically if the player count drops back at or below
the flag count. Verified directly: 6 players/3 flags forces randomized
even when written order was explicitly requested; 5 players/5 flags does
not force it, confirming the boundary is "strictly more than," not
"at least as many."

### A note on future online multiplayer

This was deliberately structured so that adding real-time online play
later would mean building a *new* transport/sync layer on top of the
same rules, not rewriting them: `multiplayerLogic.js` is a pure
`(state, action) → state` reducer with no network code in it at all — an
online version would replace `hooks/useMultiplayerGame.js`'s local
`useReducer` with something that broadcasts/receives the same actions
over a connection (WebSocket, etc.) and applies them through the exact
same reducer on every client, keeping `multiplayerLogic.js`,
`gameLogic.js`, and everything they both reuse completely untouched.

## Mobile-ready & future native app path

This pass made the game genuinely comfortable on phones (not just
"doesn't overflow") and documents, without implementing, the path to
Android/iOS store distribution.

### What changed for mobile

- **Mobile navigation was a real gap, now fixed.** The nav bar's
  Play/Profile/Admin/Support links were CSS-hidden below 620px with
  nothing replacing them — a guest or host on a phone had no way to
  reach Profile except by remembering the URL. `components/Header.jsx`
  now has a hamburger button + slide-down drawer with the same
  destinations, closing on navigation, outside click, or Escape.
  Verified directly: an SSR render confirms the drawer markup exists
  and "Profile" appears in the document twice (desktop row + mobile
  drawer) — the link was never actually removed, only re-presented.
- **Viewport units that account for mobile browser chrome.**
  `viewport-fit=cover` added to the meta tag; `body`'s height now
  prefers `100dvh` (falls back to `100vh` on older browsers) so the
  page doesn't jump when a phone's address bar shows/hides.
- **Safe-area insets** (`env(safe-area-inset-*)`) on the nav and page
  bottom, for the iPhone notch/Dynamic Island/home indicator and
  Android gesture-nav areas.
- **Landscape phones** get a dedicated `(max-height: 480px) and
  (orientation: landscape)` rule that trims vertical padding so the
  flag and answer controls both fit without scrolling mid-question —
  landscape's scarce resource is height, not width.
- **Touch targets**: buttons, segmented controls, multiple-choice
  options, and OAuth provider buttons now carry an explicit
  `min-height` (44–48px), rather than relying on padding alone landing
  in a comfortable range.
- **A real bug found and fixed while auditing this**: the multiplayer
  player-name textarea had been given the admin search box's CSS class
  for convenience, which silently imposed that class's `max-width:
  340px` — fine on a phone, but oddly cramped on tablet/desktop. It now
  has its own `.player-names-input` class sized to its actual container.
- **Accidental game loss**: `hooks/useWarnBeforeUnload.js` attaches a
  native `beforeunload` confirmation only while a solo or multiplayer
  game is actively in progress (not on setup/results screens), so a
  stray back-swipe or refresh doesn't silently discard an in-progress
  game. It's the browser's own dialog, not a custom modal, and only
  ever attached/detached via one `useEffect` per session component —
  never left dangling after the game ends or the component unmounts.
- **PWA basics**: `public/manifest.webmanifest`, real PNG icons (32/16
  favicons, 180px Apple touch icon, 192/512 + a maskable 512 variant)
  generated from the existing compass-rose brand mark rather than a
  placeholder square, and the corresponding `<link>`/`<meta>` tags in
  `index.html`. This makes the site installable ("Add to Home Screen")
  today — it is *not* an offline-first rewrite, which the brief
  explicitly cautioned against; there's no service worker or offline
  cache here, just standard installability metadata.
- **Centralized feature flags**: `src/config/appConfig.js` gained
  `FEATURE_FLAGS` (currently `multiplayer`,
  `supportLink`), wired into `Home.jsx` (hides the Solo/Multiplayer
  toggle) as a
  working example of the pattern — a static, build-time object, not a
  remote-config framework, since that's the right amount of ceremony
  for a project this size (see the file's own comment for when it would
  be worth outgrowing this).

### What was already fine, on inspection

- **Flag loading**: each question's flag was already fetched only when
  that question is shown (a plain `<img src>` per question, not a
  preloaded batch of hundreds) — no change needed.
- **Timers**: every `setInterval` in the codebase (the solo/multiplayer
  countdown, the multiplayer live-time display) was already paired with
  a `useEffect` cleanup — audited directly, no leaks found.
- **Game state survives rotation/backgrounding** by construction: the
  game reducers (`gameLogic.js`, `multiplayerLogic.js`) live in
  `useReducer` state owned by the screen component, and CSS media
  queries never remount that component — there was nothing to fix here,
  only to confirm.
- **No hover-dependent functionality**: every interactive affordance in
  the game (answer selection, category cards, toggles) is click/tap-
  driven; `:hover` is only ever a cosmetic accent on top of that.
- **Backend authority**: admin status is re-checked server-side on every
  request.

### Public vs. private configuration (confirmed, not changed)

The frontend's only environment-driven value is `VITE_API_BASE`
(`.env.example` at the project root) — where the optional backend
lives, never a secret. Every actual secret
(`SESSION_SECRET`, `GOOGLE_CLIENT_SECRET`, `DISCORD_CLIENT_SECRET`,
`ADMIN_EMAILS`) lives only
in `server/.env`, a separate file in a separate directory that is never
part of the Vite build — nothing under `server/` is bundled into the
browser. This was true before this pass; it was audited, not changed.

### Recommended future native path: React + Capacitor

**Capacitor over React Native**, for this specific codebase: React
Native would mean rewriting every screen and component (`Home.jsx`,
`Game.jsx`, `MultiplayerGame.jsx`, the entire `components/` tree) since
none of it renders to React Native's native-component API — the exact
"another major rewrite" the brief says to avoid. Capacitor instead
wraps the *existing* built web app (the same `npm run build` output
already served by `server/`) in a thin native shell, so the actual
payoff of everything already built here — the responsive UI, the mobile
nav, the touch targets — carries over directly rather than being
redone.

What's already portable without any change (confirmed by this
project's own architecture, not aspirational): `utils/gameLogic.js`,
`utils/multiplayerLogic.js`, `utils/countryUtils.js`,
`utils/categories.js`, `utils/shuffle.js`, `utils/ranking.js`, and
`data/countries.json` — zero DOM/browser API references, pure
`(state, action) → state` reducers and pure functions. A Capacitor
build uses these completely unmodified, same as the web build does.

What would need a platform-specific look when the native step actually
happens:
- **Local storage**: `utils/storage.js` / `utils/multiplayerStorage.js`
  use `localStorage` directly. Capacitor's `Preferences` API is a
  drop-in-shaped async replacement; the function signatures here would
  stay the same, only the implementation swaps.
- **OAuth**: the current flow is a full-page browser redirect
  (`window.location.href` to `/auth/google` etc., server-side
  Passport). Inside a Capacitor shell this needs the
  `@capacitor/browser` plugin (opens the system browser, not an
  in-app webview, which Google/Discord and most OAuth providers
  require) plus a custom URL scheme or Universal/App Link so the
  provider's redirect can hand control back to the app. The backend's
  OAuth routes and session logic would not need to change — only how
  the browser is opened and how the callback returns.
### Not done in this pass (deliberately)

No `capacitor.config.ts`, no Android/iOS project folders, no service
worker, and no store submission — the brief was explicit that this is
architectural preparation, not the native build itself. This section
exists so that step is additive work on top of what's here, not a
rewrite of it.

## Security

No credentials are stored in this repository. See [SECURITY.md](SECURITY.md).
In production the server refuses to start without a strong `SESSION_SECRET`,
an https `CLIENT_URL` and https sign-in callbacks.

## License

[MIT](LICENSE) © 2026 Merabi. Flag images and CIA World Factbook text come from
third parties and are not covered by this copyright.

