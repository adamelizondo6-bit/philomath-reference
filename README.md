# Philomath Reference

A single-page GMAT study site built for the phone: the reference pages exported from the
Philomath app, a formula sheet, a must-know list you can test yourself on, and practice drills
and question sets. It is plain HTML, CSS and JavaScript with no build step, served from GitHub Pages.

## What is where

| File | What it holds |
| --- | --- |
| `index.html` | The page shell plus the **exported content block**: 135 reference-page templates, the formula sheet and the two JSON indexes. The block between the `===== Content exported …` comments comes from the app's publish step. Regenerate it; do not hand-edit it. |
| `assets/app.css` | All styles. Dark mode is `html[data-theme="dark"]`, chosen from the saved preference or the system setting. |
| `assets/app.js` | Router (history, scroll positions, tabs, header back button), side navigation (built from the sections index), home, section, page and formula views, search, theme and the shared progress store (`localStorage` key `pmref.v1`). |
| `assets/mustknows.js` | The must-know items, grouped by section letter. |
| `assets/drills.js` | Drill generators and grid games. Every answer is computed, so keys cannot be wrong. Each drill declares `opts` (round length, typed vs multiple choice, ranges, question kinds) that the settings page renders. |
| `assets/questions.js` | Problem-solving and data-sufficiency question sets. |
| `assets/questions-verbal.js` | Critical-reasoning and reading-comprehension question sets. |
| `assets/play.js` | The play screen: the fixed full-screen stage, the on-screen keypad, touch handling, vibration and click sound, and the three players that run on it (rounds, grid games, flashcards). |
| `assets/practice.js` | The must-knows and practice screens: hubs, set-up pages, question sets, progress. It starts games through `PM.play`. |
| `sw.js`, `manifest.webmanifest`, `assets/icon*.png` | Offline support and home-screen install. See "Releasing" below. |
| `tools/bump.js` | Gives the site a new release version. Run it before every deploy. |
| `tools/check.js` | Validates the data files and the release (versions, file lists, script order, syntax). Run it before every deploy. |
| `tests/` | Browser checks (Playwright, Chromium with touch emulation). Not loaded by the site. See "Tests" below. |

## Routes

`#/` home · `#/sec/num/A` section · `#/num/remainders` page · `#/formulas` and `#/formulas/<slug>` ·
`#/must`, `#/must/g/<group>`, `#/must/cards/<scope>`, `#/must/quiz/<scope>` (scope is a group letter,
`all` or `weak`) · `#/practice`, `#/practice/drill/<id>` (settings) and `#/practice/drill/<id>/play`, `#/practice/grid/<id>` and
`#/practice/grid/<id>/play`, `#/practice/set/<id>`, `#/practice/mixed`, `#/practice/missed` · `#/about`.

The addresses that run a game (`…/play`, the quizzes, cards and question sets) are registered with a
`parent`. A game only starts when you arrive by a tap. Opening such an address directly, reloading
it, or coming back to it with Back shows the parent screen instead, so a round never starts by
surprise. A round you leave (Back, a "Learn" link, a tab) is paused and kept: Back or Forward onto
it resumes the same round, and a finished round shows its result again.

## Navigation

`app.js` numbers every history entry (`history.state.pmi`), so it knows whether a move was Back,
Forward, a new screen, a tab or a reload, and restores the scroll position of screens you return to.
Each tab remembers its last screen; tapping the active tab goes to its first screen. The header shows
a back button on every screen that has a parent. Search replaces the header row instead of adding
one, and closing it puts back exactly what was underneath.

## Round formats

Drills run as a fixed count (10, 20, 30), a timed sprint (60 s, 2 min, 3 min) or a 3-lives survival
round; the choice lives on each drill's settings page. Must-know quizzes have the same choice on the
Must-knows page. Question sets have two switches on the Practice page: feedback after each question or
only at the end (exam mode, with a full review), and a 2:00-per-question clock that can be shown or
enforced. All of this is handled by `PM.play.round` in `assets/play.js` through its `limit`,
`deferred`, `pace` and `strict` options.

## The play screen

While a game runs, the page is a fixed full-screen stage (`body.playing`, `.stage`): a top bar, a
question area that scrolls on its own if it must, and a bottom block with the answer display, the
keypad or the big choices, and the action key. The rules that keep it steady:

- The bottom block is sized in pixels from the screen (`--row`, `--disp`, `--gap`, set by `layout()`
  in `play.js`) and is only measured again when the screen itself changes size. Nothing that happens
  during a round may change its height. Feedback and corrections are laid over the keys, never
  inserted above them.
- The page cannot scroll or zoom while playing, and the tab bar is hidden.
- Keys act when the finger lands (`pointerdown`), not when it lifts. A tap in the gap between two
  keys goes to the nearer key. Digits typed during the short "correct" flash go to the next question.
- The keypad is in phone order, 1-2-3 on top.

Keypad feel is a setting ("Keypad & feel" on every drill's set-up page and under About): vibration
Light, Strong or Off, a click sound, and checking typed answers instantly when right. Android phones vibrate through
`navigator.vibrate`. iPhones have no vibration API for web pages, so `play.js` toggles a hidden
`<input type="checkbox" switch>`, which makes Safari play its own switch tick (iOS 18 or later, with
System Haptics on in Settings › Sounds & Haptics). On an iPhone a tick can only be started from a
finished tap, so Light ticks as the finger lifts.

## Adding content

**A must-know** is one object in `assets/mustknows.js`:

```js
{ id: 'E21', g: 'E', q: 'prompt', a: 'answer', n: 'optional note', l: '#/num/percent-formulas',
  alts: ['wrong 1', 'wrong 2', 'wrong 3'] }
```

`alts` are the wrong answers used in quizzes. Leave them out for table facts (squares, roots,
fraction–percent pairs, …) and give the item a `k` sub-kind instead; the quiz then borrows answers
from other items with the same `k`. Keep every group at four items or more.

**A question** is one object inside a set in `assets/questions.js` or `assets/questions-verbal.js`:

```js
{ id: 'psf11', q: 'stem (newlines allowed)', c: ['A', 'B', 'C', 'D', 'E'], a: 2,
  e: 'explanation', l: '#/num/percent-formulas' }
```

`a` is the zero-based index of the correct choice. Data-sufficiency questions omit `c` (the five
standard verdicts are added automatically) and must contain `(1)` and `(2)` in the stem. Critical
reasoning and reading questions carry the argument or passage in `p`; consecutive reading questions
with the same `p` show the passage collapsed after the first one. Question ids must be unique across
every set because they are used to remember misses.

**A drill** is a `drill(id, title, subtitle, sectionLetter, opts, generator)` call in `assets/drills.js`.
The generator receives the chosen settings and returns either `num(q, answer, distractors, explanation, {unit, neg, tol})`
for a typed numeric answer (converted to multiple choice automatically when the player picks that mode) or
`mc(q, correct, distractors, explanation)` for a choice-only question. Options come from `pickOpt`, `multiOpt`
and `kindsOpt`; `N_OPT` and `MODE_OPT` are the shared round-length and answer-mode settings. A grid game is a
`grid(...)` call returning `{ q, cols, mode: 'select' | 'fill', cells, targets, exp }`.

## Releasing

After any change to `index.html`, `sw.js` or anything in `assets/`:

```
node tools/bump.js     # new version, e.g. 2026-12-17.2
node tools/check.js    # must say "All checks passed."
```

then commit and push to `main`; GitHub Pages publishes it within a minute or two.

The version lives in three places that `bump.js` keeps equal: `VERSION` in `sw.js`, `APP_VERSION` in
`assets/app.js`, and the `?v=` stamp on every script and style link in `index.html`. It is shown at
the bottom of the About page. `check.js` fails if the three differ, if a file is missing from the
page or from the worker's list, or if files changed since the last push without a new version.

What the service worker (`sw.js`) does with it:

- When a release installs, it downloads the page and every stamped file and saves them together, or
  not at all. The saved page and scripts therefore always belong to one release.
- Scripts and styles are served from the saved copy, so the site starts fast and works offline. Each
  is compared with the server in the background; a file edited without a new version still arrives,
  one visit late.
- The page comes from the network when it answers within 3 seconds, otherwise from the saved copy.
- A new release takes over as soon as it has installed. A page that is still open and older than the
  worker shows "A new version is ready" with a Reload button; a current page shows nothing.

A phone that still holds a page from before versioning gets the missing script loaded by `app.js`,
so the first visit after an upgrade works even on a weak connection.

## Tests

`node tests/run.js` drives the site in a phone-sized Chromium with touch input and prints one line per
suite. It needs Playwright (`npm i -D playwright`, then `npx playwright install chromium`).

| Suite | What it proves |
| --- | --- |
| `stage` | On seven screen sizes the play screen cannot scroll, fills the screen, and the keypad, display and action key stay on exactly the same pixels through a whole round. |
| `touch` | Keys act on finger-down, drags do not scroll, two fingers both count, gap taps reach the nearer key, type-ahead works, vibration fires as set, mouse and keyboard work. |
| `nav` | Back, Forward and reload restore scroll; tabs remember their screen; search; paused and resumed rounds; game addresses opened directly. |
| `crawl` | Every screen reachable by links opens with content and no sideways overflow. |
| `offline` | Service worker: what a release saves, offline use, a stalled network, files edited without a new version, a new release arriving. |

`node tests/run.js --http` repeats the first four through a local server with the service worker
active. `node tests/run.js nav` runs only the suites named. The checks run in Chromium only, so
anything specific to iPhone Safari (its switch haptic, its toolbars) still needs a look on a phone.

## Republishing from the app

The app's publish step writes a complete `index.html`. If you republish, keep only the exported
content block from the new file and paste it between the two `=====` comments in this `index.html`
(or update the publish step to emit this shell). The data and script files are untouched by a
republish. Then release as above (`bump.js`, `check.js`).

## Progress and privacy

Progress (must-know boxes, best scores, stars, missed questions, theme, keypad settings) lives only in
the browser's `localStorage` on that device. "About" has a reset button.
