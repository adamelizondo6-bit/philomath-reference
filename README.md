# Philomath Reference

A single-page GMAT study site built for the phone: the reference pages exported from the
Philomath app, a formula sheet, a formula map that lays every formula out by topic, a must-know
list you can test yourself on, and practice drills and question sets. It is plain HTML, CSS and JavaScript with no build step, served from GitHub Pages.

## What is where

| File | What it holds |
| --- | --- |
| `index.html` | The page shell plus the **exported content block**: 135 reference-page templates, the formula sheet and the two JSON indexes. The block between the `===== Content exported …` comments comes from the app's publish step. Regenerate it; do not hand-edit it. |
| `assets/app.css` | All styles. Dark mode is `html[data-theme="dark"]`, chosen from the saved preference or the system setting. |
| `assets/app.js` | Router (history, scroll positions, tabs, header back button), side navigation (built from the sections index), home, section, page and formula views, search, theme and the shared progress store (`localStorage` key `pmref.v1`). |
| `assets/mustknows.js` | The must-know items, grouped by section letter. |
| `assets/drills.js` | Drill generators and grid games. Every answer is computed, so keys cannot be wrong. Each drill declares `opts` (round length, typed vs multiple choice, ranges, question types) that the set-up page shows as rows of chips, and its generator follows every one of them. |
| `assets/questions.js` | Problem-solving and data-sufficiency question sets. |
| `assets/questions-verbal.js` | Critical-reasoning and reading-comprehension question sets. |
| `assets/play.js` | The play screen: the fixed full-screen stage, the on-screen keypad, touch handling, vibration and click sound, and the three players that run on it (rounds, grid games, flashcards). |
| `assets/practice.js` | The must-knows and practice screens: hubs, set-up pages, question sets, progress. It starts games through `PM.play`. |
| `assets/mapdata.js` | The formula map's data: which area and group each formula sits in, what each group connects to and why, each area's colour, and the order of the areas. |
| `assets/map.js` | The formula map screen: layout, scrolling, pinch and button zoom, the remembered place, and the links to the map from the home screen, the formula sheet, the lessons, the side menu and search. |
| `sw.js`, `manifest.webmanifest`, `assets/icon*.png` | Offline support and home-screen install. See "Releasing" below. |
| `tools/bump.js` | Gives the site a new release version. Run it before every deploy. |
| `tools/check.js` | Validates the data files (including the formula map), that every drill follows its options, and the release (versions, file lists, script order, syntax). Run it before every deploy. |
| `tests/` | Browser checks (Playwright, Chromium with touch emulation). Not loaded by the site. See "Tests" below. |

## Routes

`#/` home · `#/sec/num/A` section · `#/num/remainders` page · `#/formulas` and `#/formulas/<slug>` ·
`#/map` (the formula map where you last left it), `#/map/r/<area>`, `#/map/f/<formula>` and
`#/map/p/<page>` (opened on an area, on one formula, or on all formulas of a lesson) ·
`#/num/<page>/f/<formula>` (a lesson opened from the map, with that formula shown on top) ·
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

## The formula map

`#/map` is one large sheet that holds every formula of the formula sheet, grouped into 25 coloured
areas (counting, overlapping sets, rates, …). You move around it like a map: drag in any direction,
pinch or use the buttons to zoom, tap an area's name on the zoomed-out map to open it, and tap a
formula to open the lesson that teaches it. The lesson then shows that formula in a box on top with
a button back to the map, and the map is where you left it.

- **Data.** The formula sheet in `index.html` stays the only source of names, formula text and
  lesson links. `assets/mapdata.js` only says where a formula sits (`regions` → `groups` → `f`),
  what a group connects to in other areas and why (`see`), each area's colour (`hue`), and one
  chain through all areas in which neighbours are related (`order`).
- **Layout.** Every area is the same width. The chain is cut into columns of even height, as many
  as let the whole map show largest on the screen at hand (about 6 on a phone, 12 on a wide
  screen), and every other column runs upward, so neighbours in the chain always touch.
- **Moving and zooming.** Moving is the browser's own two-way scrolling, so it has the phone's
  normal momentum. Zoom is a CSS scale on the sheet; a wrapper is resized to match so the scroll
  range stays right, and the point under the fingers is kept in place by adjusting the scroll
  position. Below 42% the cards give way to the area names. A pinch zooms the map wherever on the
  map screen the two fingers land, the chips and the buttons included, and never the page itself
  (`touch-action` on `.fm-stage`).
- **Remembered place.** A place is an area plus a position inside it and the zoom, which stays
  true when the number of columns changes (turning the phone). It is kept per history entry, so
  Back, Forward, a reload and closing the search return to exactly what that screen showed, and
  once more as "the last place", which is where a new visit to `#/map` starts.
- **Ways in.** `map.js` adds its own links through hooks in `app.js` (`PM.ext.homeMap`, `sheetMap`,
  `pageMap`): the home card, a "Map" link on every row of the formula sheet, a link from each
  lesson to its formulas, the side menu entry, and the areas in search. Without `map.js` none of
  them appear.

## Round formats

Drills run as a fixed count (10, 20, 30), a timed sprint (60 s, 2 min, 3 min) or a 3-lives survival
round; the choice lives on each drill's settings page. Must-know quizzes have the same choice on the
Must-knows page. Question sets have two switches on the Practice page: feedback after each question or
only at the end (exam mode, with a full review), and a 2:00-per-question clock that can be shown or
enforced. All of this is handled by `PM.play.round` in `assets/play.js` through its `limit`,
`deferred`, `pace` and `strict` options.

## Choosing what a game asks

Every drill and grid game opens on a set-up page with one row of chips per option. What is lit is
what the round asks.

- A row where one value applies (Round, Up to, Ask for, Answers) always has exactly one chip lit.
- A row where several can apply (Question types, Tables, Bases, Divisors) starts on **All**. A tap
  picks a chip, so the first tap means "only this one". More taps add chips, a tap on a lit chip
  drops it, and **All** clears the picks. With nothing picked the round draws from all of them.
- A row is shown only while it changes something. "Answers" goes away while every chosen question
  type is answered with buttons anyway, "List length" while no chosen question has a list, and
  "Tables" offers only the tables up to the chosen limit. A row that can change sits below the row
  that changes it, so a chip never moves under the finger.
- A choice is saved as it is made, per game (`dopts` in the progress store). Only the picks are
  stored; `DRILL_UTIL.settings` in `drills.js` turns them into the complete settings a generator
  gets, where a pick-many option is always a non-empty list. The chips repaint in place, so the
  page does not jump.

Up to release 2026-12-17.2 a pick-many row lit every chip and a tap switched one off. Picks saved
under that rule are dropped once (`optsRule` in the store), except the tables of the times-table
drill, which already worked by picking.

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

**A formula on the map.** When the exported formula sheet gains a formula, `check.js` reports it
as "on the sheet but not on the map". Add its slug (the row's id without `f-`) to the `f` list of
the group it belongs to in `assets/mapdata.js`:

```js
{ t: 'Two groups', n: 'Adding the two group totals counts the overlap twice, so subtract it once.',
  f: ['two-overlapping-sets', 'overlapping-sets-only-form'],
  see: [['and-or-rules', 'the or rule in probability removes the same overlap']] }
```

`t` is the group's heading, `n` one line on how its formulas fit together, and each `see` entry
names a formula in **another** area with a short reason (64 characters at most). A new area needs
an `id`, `title`, `short` (the label on the zoomed-out map; `\u00AD` marks where a long word may
break), a `hue` no other area uses, a `blurb`, and a place in `order` next to the areas it relates
to. `check.js` verifies that every formula is placed exactly once and that every link resolves.

**A drill** is a `drill(id, title, subtitle, sectionLetter, opts, generator)` call in `assets/drills.js`.
The generator receives the chosen settings and returns either `num(q, answer, distractors, explanation, {unit, neg, tol})`
for a typed numeric answer (converted to multiple choice automatically when the player picks that mode) or
`mc(q, correct, distractors, explanation)` for a choice-only question. A grid game is a
`grid(...)` call returning `{ q, cols, mode: 'select' | 'fill', cells, targets, exp }`.

Options come from `pickOpt` (one value, with a default), and `multiOpt` and `kindsOpt` (any number
of values; nothing picked means all, so the generator always gets a non-empty list). `N_OPT` and
`MODE_OPT` are the shared round and answer-mode rows; `modeOpt` is the answer-mode row for a drill
in which some question types always use buttons. An option may carry `allow(s)` (the values on
offer, given the rows above it), `when(s)` (false while the row would change nothing) and
`hint(s)` (a line of small print under the chips).

A generator has to follow every option in every type of question it asks. `tests/drillspec.js`
proves that by reading questions back from their text, so a new drill needs an entry there: how to
tell its question types apart, and a rule for each option that is not a question type. Until then
`check.js` and the `filters` suite report its questions as unknown.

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
| `filters` | What is lit on a set-up page is what the round asks. About 730 combinations of settings, 200 questions each, read back one by one; about 980 taps on every chip of all 30 set-up pages, with the page checked against the settings after each; every round format, Play again, a reload and a round that was quit; picks saved by older releases, damaged saved data, the must-know quiz options, a 320 px screen. |
| `map` | The formula map: all 342 formulas placed once, 25 areas in 25 colours; one-finger scrolling, pinch zoom around the fingers (from the chips and buttons too, and never of the page itself), buttons, mouse, wheel and keys; a formula opens its lesson and Back returns to the same spot; the links in from the home screen, the sheet, the lessons, the side menu and search; six screen sizes. |
| `crawl` | Every screen reachable by links (about 1,080, including every formula's place on the map and every lesson opened from it) opens with content and no sideways overflow. |
| `offline` | Service worker: what a release saves, offline use, a stalled network, files edited without a new version, a new release arriving. |

`node tests/run.js --http` repeats the first six through a local server with the service worker
active. `node tests/run.js nav` runs only the suites named. The checks run in Chromium only, so
anything specific to iPhone Safari (its switch haptic, its toolbars, how its pinch and momentum
feel on the map) still needs a look on a phone.

## Republishing from the app

The app's publish step writes a complete `index.html`. If you republish, keep only the exported
content block from the new file and paste it between the two `=====` comments in this `index.html`
(or update the publish step to emit this shell). The data and script files are untouched by a
republish. Then release as above (`bump.js`, `check.js`).

## Progress and privacy

Progress (must-know boxes, best scores, stars, missed questions, theme, keypad settings) lives only in
the browser's `localStorage` on that device. "About" has a reset button.
