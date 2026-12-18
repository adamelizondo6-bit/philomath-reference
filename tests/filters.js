// Filters on the practice games: every chip on every set-up page does what it says.
//   A  generators    every setting the chips can produce (each value alone, each pair from two rows,
//                    random mixes): 200 questions all obey it, and everything chosen shows up
//   B  set-up page   by touch on a phone-sized screen: "All" until something is picked, a tap picks
//                    only that chip, more taps add and remove, rows that depend on another row,
//                    and nothing moves under the finger
//   C  the round     what is lit is what gets asked: fixed rounds, sprints, lives, multiple choice,
//                    after a reload, Play again, Settings, a round that was quit, the grid games
//   D  the rest      choices saved by older releases, damaged saved data, the hub rows, must-know
//                    quizzes, small screens
const L = require('./lib.js');
const { check, open, goto, cur, typeAns, keysFor } = L;
const { classify, known, judge, judgeGrid, BUTTONS, ALWAYS_BUTTONS } = require('./drillspec.js');
const VP = { width: 390, height: 844 };
const REPS = 200;
const J = JSON.stringify;
const few = a => a.slice(0, 3);
// the suite makes its own choices from a fixed seed, so a failure can be repeated
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const rand = rng(20261218);
const pickOne = a => a[Math.floor(rand() * a.length)];
const sample = (a, n) => { const c = a.slice(), out = []; while (out.length < n && c.length) out.push(c.splice(Math.floor(rand() * c.length), 1)[0]); return out; };
const inOrder = (o, vals) => o.values.filter(v => vals.indexOf(v) >= 0);

/* ---------- reading the page ---------- */
const defsOf = page => page.evaluate(() => {
  const f = (d, grid) => ({ id: d.id, title: d.title, grid, opts: d.opts.map(o => ({ key: o.key, multi: o.type === 'multi', values: o.values, labels: o.labels || o.values.map(String), def: o.def })) });
  return DRILLS.map(d => f(d, false)).concat(GRIDS.map(g => f(g, true)));
});
const setupHash = d => '#/practice/' + (d.grid ? 'grid' : 'drill') + '/' + d.id;
const readRows = page => page.evaluate(() => Array.from(document.querySelectorAll('#view .optrow[data-opt]')).map(r => {
  const h = r.querySelector('.opthint');
  return { key: r.getAttribute('data-opt'), hidden: r.classList.contains('hidden'), hint: h && !h.classList.contains('hidden') ? h.textContent : '',
    chips: Array.from(r.querySelectorAll('.chip')).map(c => ({ t: c.textContent, on: c.classList.contains('on'), pressed: c.getAttribute('aria-pressed') === 'true', hidden: c.classList.contains('hidden'), all: c.classList.contains('all') })) };
}));
// what the app itself would hand a round started now, and what each row should show for it
// (picked: the chips of a pick-many row that were picked by hand and are on offer)
const model = (page, id) => page.evaluate(id => {
  const d = DRILLS.concat(GRIDS).filter(x => x.id === id)[0], s = PM.ext.settingsFor(id), sv = (JSON.parse(localStorage.getItem('pmref.v1') || '{}').dopts || {})[id];
  return { s, opts: d.opts.map(o => { const offered = DRILL_UTIL.offered(o, s), v = sv && typeof sv === 'object' ? sv[o.key] : null; return { key: o.key, shown: o.when ? !!o.when(s) : true, offered, hint: (o.hint && o.hint(s)) || '', picked: Array.isArray(v) ? offered.filter(x => v.indexOf(x) >= 0) : [] }; }) };
}, id);
const savedFor = (page, id) => page.evaluate(id => (JSON.parse(localStorage.getItem('pmref.v1') || '{}').dopts || {})[id] || null, id);
const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('pmref.v1') || '{}'));
/* The rows on screen against the settings: which rows and chips show, which are lit, the small print. */
function agree(def, rows, m) {
  const bad = [];
  if (rows.map(r => r.key).join() !== def.opts.map(o => o.key).join()) return ['rows on the page are ' + rows.map(r => r.key).join()];
  def.opts.forEach((o, i) => {
    const row = rows[i], mo = m.opts[i], sel = m.s[o.key];
    if (row.hidden !== !mo.shown) bad.push(o.key + ': row is ' + (row.hidden ? 'hidden' : 'shown'));
    if (row.hint !== mo.hint) bad.push(o.key + ': small print reads "' + row.hint + '"');
    const chips = row.chips.filter(c => !c.all), allChip = row.chips.filter(c => c.all)[0];
    if (chips.length !== o.values.length || !!allChip !== o.multi || (o.multi && !row.chips[0].all)) { bad.push(o.key + ': wrong set of chips'); return; }
    const all = o.multi && sel.length === mo.offered.length; // nothing picked, or every chip picked
    if (o.multi && allChip.on !== all) bad.push(o.key + ': "All" is ' + (allChip.on ? 'lit' : 'not lit'));
    if (o.multi && J(sel) !== J(mo.picked.length ? mo.picked : mo.offered)) bad.push(o.key + ': picked ' + J(mo.picked) + ' but a round would get ' + J(sel));
    chips.forEach((c, j) => {
      const v = o.values[j], want = o.multi ? mo.picked.indexOf(v) >= 0 : sel === v;
      if (c.t !== o.labels[j]) bad.push(o.key + ': chip ' + j + ' reads "' + c.t + '"');
      if (c.hidden !== (mo.offered.indexOf(v) < 0)) bad.push(o.key + ': chip "' + c.t + '" is ' + (c.hidden ? 'hidden' : 'shown'));
      if (c.on !== want) bad.push(o.key + ': chip "' + c.t + '" is ' + (c.on ? 'lit' : 'not lit'));
    });
    row.chips.forEach(c => { if (c.on !== c.pressed) bad.push(o.key + ': aria-pressed is out of step on "' + c.t + '"'); });
    if (!o.multi && chips.filter(c => c.on).length !== 1) bad.push(o.key + ': ' + chips.filter(c => c.on).length + ' chips lit in a pick-one row');
  });
  return bad;
}
/* Tap the n-th chip of a row with a finger (0 is "All" in a pick-many row). False if the chip moved. */
async function tapChip(page, key, n) {
  const el = page.locator('#view .optrow[data-opt="' + key + '"] .chip').nth(n);
  await el.evaluate(e => e.scrollIntoView({ block: 'center' }));
  const a = await el.boundingBox(); await el.tap(); const b = await el.boundingBox();
  return !!a && !!b && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5;
}
const place = (o, v) => o.values.indexOf(v) + (o.multi ? 1 : 0);
const rowShown = (page, key) => page.evaluate(key => { const r = document.querySelector('#view .optrow[data-opt="' + key + '"]'); return !!r && !r.classList.contains('hidden'); }, key);
/* Set chips by touch from whatever state the page is in: pick-many rows go through "All" first. */
async function applyPlan(page, def, plan) {
  for (const o of def.opts) {
    if (!(o.key in plan) || !(await rowShown(page, o.key))) continue;
    if (o.multi) { await tapChip(page, o.key, 0); for (const v of plan[o.key]) await tapChip(page, o.key, place(o, v)); }
    else await tapChip(page, o.key, place(o, plan[o.key]));
  }
}
const start = async page => { await page.locator('#view .startbar a').tap(); await page.waitForTimeout(250); };
const items = page => page.evaluate(() => (PM.ext.lastRound || []).map(it => ({ q: it.q, type: it.type || 'mc', c: it.c || null, yn: !!it.yn })));
const hash = page => page.evaluate(() => location.hash);
async function quit(page) { // the quit key asks once more after two answers
  await page.locator('.s-x').tap(); await page.waitForTimeout(120);
  if (await page.evaluate(() => !!document.querySelector('.s-x.armed'))) await page.locator('.s-x').tap();
  await page.waitForTimeout(250);
}
async function answer(page, from, n) { // right answers through the keypad or the buttons
  for (let i = from; i < from + n; i++) {
    const it = await cur(page, i); if (!it) return false;
    if (it.type === 'num') { await typeAns(page, keysFor(it)); await page.locator('.s-act').tap(); }
    else if (await page.evaluate(() => /t-mc/.test(document.querySelector('.s-bot').className))) await page.locator('.s-bigc .bc').nth(it.a).tap();
    else await page.locator('.s-area .choice').nth(it.a).tap();
    await page.waitForTimeout(340);
  }
  return true;
}
/* A round's questions against the settings it was started with: content, length, typed or buttons. */
function judgeRound(def, s, its) {
  const bad = judge(def.id, s, its.map(i => i.q), false);
  const n = /^q(\d+)$/.exec(s.round); if (n && its.length !== +n[1]) bad.push(its.length + ' questions in a round of ' + n[1]);
  its.forEach(it => {
    const c = classify(def.id, it.q) || {}, buttons = ALWAYS_BUTTONS.indexOf(def.id) >= 0 || (BUTTONS[def.id] || []).indexOf(c.kind) >= 0;
    const want = buttons || s.mode === 'choice' ? 'mc' : 'num';
    if (it.type !== want) bad.push((want === 'mc' ? 'typed, not buttons' : 'buttons, not typed') + ': ' + it.q);
    if (it.type === 'mc' && (new Set(it.c).size !== it.c.length || (it.c.length !== 4 && !(it.yn && it.c.length === 2)))) bad.push('choices ' + J(it.c) + ': ' + it.q);
  });
  return bad;
}

(async () => {
  const browser = await L.chromium.launch();
  const { ctx, page, errors } = await open(browser, VP);
  await goto(page, '#/practice', 300);
  const defs = await defsOf(page), drills = defs.filter(d => !d.grid), grids = defs.filter(d => d.grid), byId = {};
  defs.forEach(d => { byId[d.id] = d; });
  const filterOpts = d => d.opts.filter(o => o.key !== 'round' && o.key !== 'mode');
  check('found the games', drills.length >= 27 && grids.length === 3, drills.length + ' drills, ' + grids.length + ' grids');
  check('every drill has a way to read its questions back', drills.every(d => known(d.id)), drills.filter(d => !known(d.id)).map(d => d.id));

  /* ============ A. generators ============ */
  let combosAll = 0;
  for (const d of drills) {
    const opts = filterOpts(d), val = (o, v) => o.multi ? [v] : v, combos = [{}];
    opts.forEach(o => o.values.forEach(v => combos.push({ [o.key]: val(o, v) })));
    for (let i = 0; i < opts.length; i++) for (let j = i + 1; j < opts.length; j++) opts[i].values.forEach(a => opts[j].values.forEach(b => combos.push({ [opts[i].key]: val(opts[i], a), [opts[j].key]: val(opts[j], b) })));
    for (let t = 0; t < 12; t++) { const sv = {}; opts.forEach(o => { sv[o.key] = o.multi ? o.values.filter(() => rand() < 0.4) : pickOne(o.values); }); combos.push(sv); }
    const out = await page.evaluate(({ id, combos, reps }) => {
      const d = DRILLS.filter(x => x.id === id)[0];
      return combos.map(sv => {
        const s = DRILL_UTIL.settings(d, sv), qs = [], odd = [];
        for (let i = 0; i < reps; i++) {
          let r; try { r = d.gen(JSON.parse(JSON.stringify(s))); } catch (e) { odd.push('the generator threw: ' + e.message); continue; }
          qs.push(r.q);
          if (/NaN|undefined|Infinity/.test(r.q + ' ' + r.exp)) odd.push('broken text: ' + r.q + ' // ' + r.exp);
        }
        return { s, qs, odd };
      });
    }, { id: d.id, combos, reps: REPS });
    const bad = [];
    out.forEach((o, i) => { const b = o.odd.concat(judge(d.id, o.s, o.qs, true)); if (b.length) bad.push(J(combos[i]) + ' -> ' + b[0] + (b.length > 1 ? ' (+' + (b.length - 1) + ' more)' : '')); });
    combosAll += combos.length;
    check('A ' + d.id + ' | ' + combos.length + ' settings x ' + REPS + ' questions: every question obeys the chips, everything chosen is asked', bad.length === 0, few(bad));
  }
  for (const g of grids) {
    const combos = []; (function rec(i, sv) { if (i === g.opts.length) { combos.push(sv); return; } g.opts[i].values.forEach(v => rec(i + 1, Object.assign({ [g.opts[i].key]: v }, sv))); })(0, {});
    const out = await page.evaluate(({ id, combos }) => {
      const g = GRIDS.filter(x => x.id === id)[0];
      return combos.map(sv => { const s = DRILL_UTIL.settings(g, sv), runs = []; for (let i = 0; i < 60; i++) { const o = g.gen(JSON.parse(JSON.stringify(s))); runs.push({ q: o.q, cols: o.cols, targets: o.targets, heads: o.cells.filter(c => c.head && /^\d+$/.test(c.show)).map(c => +c.show) }); } return { s, runs }; });
    }, { id: g.id, combos });
    const bad = [];
    out.forEach((o, i) => {
      o.runs.forEach(r => judgeGrid(g.id, o.s, r).forEach(x => bad.push(J(combos[i]) + ' -> ' + x)));
      const stems = new Set(o.runs.map(r => r.q.replace(/from.*/, '')));
      if (g.id === 'grid-mult' && o.s.k === 'any' && stems.size < 5) bad.push(J(combos[i]) + ' -> "Any" gave only ' + stems.size + ' different multiples');
      if (g.id === 'grid-primes' && o.s.block === 'both' && new Set(o.runs.map(r => r.q)).size < 2) bad.push(J(combos[i]) + ' -> "either" gave one block only');
    });
    combosAll += combos.length;
    check('A ' + g.id + ' | ' + combos.length + ' settings x 60 grids obey the chips', bad.length === 0, few(bad));
  }
  check('A no script errors while generating (' + combosAll + ' settings)', errors.length === 0, few(errors));

  /* ============ B. the set-up page, by touch ============ */
  let taps = 0;
  for (const d of defs) {
    await goto(page, setupHash(d), 60);
    const bad = []; let moved = 0, n = 0;
    const look = async (what, key, want) => { // what the page shows and what a round would get, after a tap
      const rows = await readRows(page), m = await model(page, d.id);
      agree(d, rows, m).forEach(x => bad.push(what + ' -> ' + x));
      if (key && J(m.s[key]) !== J(want)) bad.push(what + ' -> a round would get ' + key + ' = ' + J(m.s[key]) + ', not ' + J(want));
      return m;
    };
    const tap = async (o, k) => { n++; if (!(await tapChip(page, o.key, k))) moved++; };
    let m = await look('fresh page');
    d.opts.forEach((o, i) => { if (o.multi ? m.s[o.key].length !== m.opts[i].offered.length : m.s[o.key] !== o.def) bad.push('fresh page -> ' + o.key + ' starts at ' + J(m.s[o.key])); });
    for (const o of d.opts) {
      const off = (await model(page, d.id)).opts.filter(x => x.key === o.key)[0].offered;
      if (!(await rowShown(page, o.key))) { bad.push(o.key + ': row hidden on a fresh page'); continue; }
      if (!o.multi) { // a pick-one row: each chip in turn, then back to where it started
        for (const v of off) { await tap(o, place(o, v)); await look(o.key + ': tap ' + J(v), o.key, v); }
        await tap(o, place(o, o.def)); await look(o.key + ': back to ' + J(o.def), o.key, o.def);
        continue;
      }
      const a = off[0], b = off[off.length - 1];
      await tap(o, place(o, a)); await look(o.key + ': first tap means only this one', o.key, [a]);
      await tap(o, place(o, b)); await look(o.key + ': a second chip is added', o.key, inOrder(o, [a, b]));
      await tap(o, place(o, a)); await look(o.key + ': tapping a lit chip drops it', o.key, [b]);
      await tap(o, place(o, b)); await look(o.key + ': dropping the last one is All', o.key, off);
      for (const v of off) { // every chip on its own, and off again
        await tap(o, place(o, v)); await look(o.key + ': only ' + J(v), o.key, [v]);
        if (J(await savedFor(page, d.id).then(sv => sv && sv[o.key])) !== J([v])) bad.push(o.key + ': ' + J(v) + ' was not saved');
        await tap(o, place(o, v)); await look(o.key + ': ' + J(v) + ' off again', o.key, off);
      }
      for (let i = 0; i < off.length; i++) { await tap(o, place(o, off[i])); await look(o.key + ': picking them one by one, ' + (i + 1) + ' of ' + off.length, o.key, off.slice(0, i + 1)); }
      const full = (await readRows(page)).filter(r => r.key === o.key)[0].chips.filter(c => !c.hidden);
      if (!full.every(c => c.on)) bad.push(o.key + ': with every chip picked, lit are ' + J(full.filter(c => c.on).map(c => c.t)));
      await tap(o, place(o, a)); await look(o.key + ': with every chip lit, a tap drops that one', o.key, off.slice(1));
      await tap(o, 0); const cleared = await look(o.key + ': the All chip clears the picks', o.key, off);
      if (cleared.opts.filter(x => x.key === o.key)[0].picked.length) bad.push(o.key + ': the All chip left picks behind');
      await tap(o, place(o, b)); await look(o.key + ': after All, a tap is only this one again', o.key, [b]);
      await tap(o, 0); await look(o.key + ': back to All', o.key, off);
    }
    taps += n;
    check('B ' + d.id + ' | ' + n + ' taps: every chip does what it says and lights what a round would get', bad.length === 0, few(bad));
    check('B ' + d.id + ' | no chip moves when it is tapped', moved === 0, moved + ' moved');
  }
  // rows that depend on another row
  {
    const d = byId.mult, mx = d.opts.filter(o => o.key === 'max')[0], fo = d.opts.filter(o => o.key === 'focus')[0];
    await goto(page, setupHash(d), 60);
    const shownTables = async () => (await readRows(page)).filter(r => r.key === 'focus')[0].chips.filter(c => !c.all && !c.hidden).map(c => +c.t);
    await tapChip(page, 'focus', place(fo, 17)); await tapChip(page, 'focus', place(fo, 7));
    let m = await model(page, 'mult');
    check('B times tables | tables 7 and 17 picked, up to 20', J(m.s.focus) === '[7,17]' && m.s.max === 20, m.s);
    await tapChip(page, 'max', place(mx, 12)); m = await model(page, 'mult');
    const t12 = await shownTables();
    check('B times tables | "Up to 12 x 12" offers tables 2 to 12 only and keeps 7', J(t12) === J([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) && J(m.s.focus) === '[7]', { shown: t12, focus: m.s.focus });
    check('B times tables | the page still agrees with the settings', agree(d, await readRows(page), m).length === 0, few(agree(d, await readRows(page), m)));
    await tapChip(page, 'max', place(mx, 20)); m = await model(page, 'mult');
    check('B times tables | back at 20 x 20 the 17 table returns', J(m.s.focus) === '[7,17]' && (await shownTables()).length === 19, m.s.focus);
    await tapChip(page, 'focus', 0); await tapChip(page, 'focus', place(fo, 17)); await tapChip(page, 'max', place(mx, 15)); m = await model(page, 'mult');
    const rows15 = await readRows(page), allLit = rows15.filter(r => r.key === 'focus')[0].chips[0].on;
    check('B times tables | a table above the limit is set aside: "All" tables up to 15', allLit && m.s.focus.length === 14 && m.s.max === 15, { allLit, focus: m.s.focus });
    await tapChip(page, 'focus', place(fo, 9)); await tapChip(page, 'max', place(mx, 20)); m = await model(page, 'mult');
    check('B times tables | picking a table then drops the one that was set aside', J(m.s.focus) === '[9]', m.s.focus);
    await tapChip(page, 'focus', 0);
  }
  {
    const d = byId.stats, ko = d.opts.filter(o => o.key === 'kinds')[0];
    await goto(page, setupHash(d), 60);
    const sizeShown = () => rowShown(page, 'size');
    const before = await sizeShown();
    await tapChip(page, 'kinds', place(ko, 'weighted'));
    const onlyWeighted = await sizeShown();
    await tapChip(page, 'kinds', place(ko, 'median'));
    const withMedian = await sizeShown();
    await tapChip(page, 'kinds', place(ko, 'median')); await tapChip(page, 'kinds', place(ko, 'missing'));
    const withMissing = await sizeShown();
    check('B statistics | "List length" shows only while a question with a list is chosen', before && !onlyWeighted && withMedian && withMissing, { before, onlyWeighted, withMedian, withMissing });
    await tapChip(page, 'kinds', 0);
  }
  for (const [id, btn, typed] of [['primes', 'which', 'count'], ['divis', 'yesno', 'rem'], ['roots', 'bracket', 'perfect'], ['fracpct', 'p2f', 'f2d']]) {
    const d = byId[id], ko = d.opts.filter(o => o.key === 'kinds')[0];
    await goto(page, setupHash(d), 60);
    const st = async () => { const r = (await readRows(page)).filter(x => x.key === 'mode')[0]; return { shown: !r.hidden, hint: r.hint }; };
    const fresh = await st();
    await tapChip(page, 'kinds', place(ko, btn)); const onlyButtons = await st();
    await tapChip(page, 'kinds', place(ko, typed)); const mixed = await st();
    await tapChip(page, 'kinds', place(ko, btn)); const onlyTyped = await st();
    check('B ' + id + ' | "Answers" is offered only while a typed question is chosen, and says which ones use buttons', fresh.shown && !!fresh.hint && !onlyButtons.shown && mixed.shown && !!mixed.hint && onlyTyped.shown && !onlyTyped.hint, { fresh, onlyButtons, mixed, onlyTyped });
    await tapChip(page, 'kinds', 0);
  }
  check('B no script errors on the set-up pages (' + taps + ' taps)', errors.length === 0, few(errors));

  /* ============ C. from the chips to the round ============ */
  for (const d of drills) {
    const bad = [], hasMode = d.opts.some(o => o.key === 'mode');
    await goto(page, setupHash(d), 60);
    for (let p = 0; p < 2; p++) {
      const plan = { round: p ? 'q20' : 'q10' };
      if (hasMode) plan.mode = p ? 'choice' : 'type';
      filterOpts(d).forEach(o => {
        let vals = o.values; if (d.id === 'mult' && o.key === 'focus') vals = vals.filter(v => v <= plan.max);
        plan[o.key] = o.multi ? inOrder(o, sample(vals, p ? Math.min(vals.length - 1, 2 + Math.floor(rand() * 2)) : 1)) : pickOne(vals);
      });
      await applyPlan(page, d, plan);
      const m = await model(page, d.id);
      for (const o of d.opts) if ((await rowShown(page, o.key)) && J(m.s[o.key]) !== J(plan[o.key])) bad.push(J(plan) + ' -> ' + o.key + ' came out as ' + J(m.s[o.key]));
      agree(d, await readRows(page), m).forEach(x => bad.push(J(plan) + ' -> ' + x));
      await start(page);
      const its = await items(page), on = await hash(page);
      if (!/\/play$/.test(on)) bad.push(J(plan) + ' -> Start did not open the round (' + on + ')');
      judgeRound(d, m.s, its).forEach(x => bad.push(J(plan) + ' -> ' + x));
      await quit(page);
      if ((await hash(page)) !== setupHash(d)) { bad.push('quit did not return to the set-up page'); await goto(page, setupHash(d), 60); }
    }
    check('C ' + d.id + ' | chips set by touch, two rounds: every question is what was lit', bad.length === 0, few(bad));
  }
  // sprints and lives draw questions one at a time; they obey the chips as well
  {
    const d = byId.mult; await goto(page, setupHash(d), 60);
    await applyPlan(page, d, { round: 't60', max: 12, focus: [7, 8], mode: 'type' });
    const m = await model(page, 'mult'); await start(page);
    const ok = await answer(page, 0, 7), its = await items(page), clock = await page.evaluate(() => (document.querySelector('.s-info .m') || {}).textContent);
    const bad = judgeRound(d, m.s, its);
    check('C 60-second sprint | tables 7 and 8 up to 12: all ' + its.length + ' questions drawn so far obey', ok && its.length >= 7 && bad.length === 0 && /^0:\d\d$/.test(clock), { n: its.length, clock, bad: few(bad) });
    await quit(page);
  }
  {
    const d = byId.percent; await goto(page, setupHash(d), 60);
    await applyPlan(page, d, { round: 'lives3', kinds: ['change'], mode: 'type' });
    const m = await model(page, 'percent'); await start(page);
    const ok = await answer(page, 0, 5), its = await items(page), lives = await page.evaluate(() => (document.querySelector('.s-info .m') || {}).textContent);
    const bad = judgeRound(d, m.s, its);
    check('C 3 lives | percent change only: all ' + its.length + ' questions drawn so far obey', ok && its.length >= 5 && bad.length === 0 && /\u2665/.test(lives), { n: its.length, lives, bad: few(bad) });
    await quit(page);
  }
  { // every round format on the Round row starts as that format
    const d = byId.arith, ro = d.opts.filter(o => o.key === 'round')[0], bad = [];
    await goto(page, setupHash(d), 60);
    for (const v of ro.values) {
      await tapChip(page, 'round', place(ro, v)); await start(page);
      const info = await page.evaluate(() => (document.querySelector('.s-info .m') || {}).textContent || ''), n = (await items(page)).length;
      const q = /^q(\d+)$/.exec(v), t = /^t(\d+)$/.exec(v), clock = /^(\d+):(\d\d)$/.exec(info), left = clock ? +clock[1] * 60 + +clock[2] : -1;
      const ok = q ? info === '1 / ' + q[1] && n === +q[1] : t ? left <= +t[1] && left >= +t[1] - 2 : info === '\u2665\u2665\u2665';
      if (!ok) bad.push(ro.labels[ro.values.indexOf(v)] + ' -> shows "' + info + '" with ' + n + ' questions drawn');
      await quit(page);
      if ((await hash(page)) !== setupHash(d)) await goto(page, setupHash(d), 60);
    }
    check('C round formats | all ' + ro.values.length + ' start as lit: 10, 20, 30 questions, three sprint lengths, 3 lives', bad.length === 0, bad);
    await tapChip(page, 'round', place(ro, 'q10'));
  }
  // a reload keeps the chips, and the round after it obeys them
  {
    const d = byId.percent; await goto(page, setupHash(d), 60);
    const plan = { round: 'q20', kinds: ['change', 'interest'], mode: 'choice' };
    await applyPlan(page, d, plan);
    await page.reload(); await page.waitForTimeout(300);
    const m = await model(page, 'percent'), rows = await readRows(page);
    const lit = rows.filter(r => r.key === 'kinds')[0].chips.filter(c => c.on).map(c => c.t);
    check('C reload | the chips are still as they were set', J(m.s.kinds) === J(plan.kinds) && m.s.round === 'q20' && m.s.mode === 'choice' && agree(d, rows, m).length === 0 && J(lit) === J(['percent change', 'simple interest']), { s: m.s, lit });
    await start(page);
    const its = await items(page), bad = judgeRound(d, m.s, its);
    check('C reload | the round asks 20 multiple-choice questions of the two lit types', its.length === 20 && bad.length === 0, few(bad));
    await quit(page);
    await applyPlan(page, d, { round: 'q10', kinds: [], mode: 'type' });
  }
  // Play again, Settings from the result page, and a round that was quit half way
  {
    const d = byId.squares, dir = d.opts.filter(o => o.key === 'dir')[0], mx = d.opts.filter(o => o.key === 'max')[0];
    await goto(page, setupHash(d), 60);
    await applyPlan(page, d, { round: 'q10', from: 2, max: 12, dir: 'sq', mode: 'type' });
    let m = await model(page, 'squares'); await start(page);
    await answer(page, 0, 10); await page.waitForTimeout(300);
    const score = await page.evaluate(() => (document.querySelector('.result .score') || {}).textContent);
    check('C squares 2 to 12, n\u00b2 only | the round is played through', score === '10 / 10', score);
    await page.locator('.result .btnrow button.btn.primary').tap(); await page.waitForTimeout(300);
    let its = await items(page), bad = judgeRound(d, m.s, its);
    check('C Play again | the next round keeps the same chips', its.length === 10 && bad.length === 0 && /\/play$/.test(await hash(page)), few(bad));
    await answer(page, 0, 10); await page.waitForTimeout(300);
    await page.locator('.result .btnrow a.btn', { hasText: 'Settings' }).tap(); await page.waitForTimeout(300);
    m = await model(page, 'squares');
    check('C Settings from the result page | opens the set-up page with the chips as they were', (await hash(page)) === setupHash(d) && m.s.dir === 'sq' && m.s.max === 12 && agree(d, await readRows(page), m).length === 0, m.s);
    await tapChip(page, 'dir', place(dir, 'rt')); m = await model(page, 'squares'); await start(page);
    its = await items(page); bad = judgeRound(d, m.s, its);
    check('C Settings from the result page | a chip changed there shapes the next round', m.s.dir === 'rt' && its.length === 10 && its.every(i => /^\u221a/.test(i.q)) && bad.length === 0, few(its.map(i => i.q)));
    await answer(page, 0, 3); await quit(page);
    check('C quit half way | back on the set-up page', (await hash(page)) === setupHash(d), await hash(page));
    await tapChip(page, 'dir', place(dir, 'sq')); await tapChip(page, 'max', place(mx, 15)); m = await model(page, 'squares'); await start(page);
    its = await items(page); bad = judgeRound(d, m.s, its);
    const prog = await page.evaluate(() => (document.querySelector('.s-info .m') || {}).textContent);
    check('C quit half way | Start gives a new round with the new chips, not the old round', its.length === 10 && bad.length === 0 && its.every(i => /\u00b2$/.test(i.q)) && prog === '1 / 10', { prog, bad: few(bad), qs: few(its.map(i => i.q)) });
    await quit(page);
    await applyPlan(page, d, { from: 11, max: 20, dir: 'both' });
  }
  // grid games
  for (const g of grids) {
    const bad = [], plans = [];
    g.opts.forEach(o => o.values.forEach(v => plans.push({ [o.key]: v })));
    plans.push(g.opts.reduce((p, o) => Object.assign(p, { [o.key]: o.values[o.values.length - 1] }), {}));
    await goto(page, setupHash(g), 60);
    for (const plan of plans) {
      await applyPlan(page, g, plan);
      const m = await model(page, g.id);
      Object.keys(plan).forEach(k => { if (m.s[k] !== plan[k]) bad.push(J(plan) + ' -> ' + k + ' came out as ' + J(m.s[k])); });
      await start(page);
      const got = await page.evaluate(() => {
        const stem = document.querySelector('.stage .s-stem'), grid = document.querySelector('.stage .ggrid'); if (!stem || !grid) return null;
        return { q: stem.textContent, cols: +((grid.style.gridTemplateColumns.match(/repeat\((\d+)/) || [])[1]), targets: 1, heads: Array.from(grid.querySelectorAll('.gcell.head')).map(c => c.textContent).filter(t => /^\d+$/.test(t)).map(Number) };
      });
      if (!got) bad.push(J(plan) + ' -> no grid on screen'); else judgeGrid(g.id, m.s, got).forEach(x => bad.push(J(plan) + ' -> ' + x));
      await quit(page);
      if ((await hash(page)) !== setupHash(g)) await goto(page, setupHash(g), 60);
    }
    check('C ' + g.id + ' | ' + plans.length + ' grids started from the chips: each is the one that was lit', bad.length === 0, few(bad));
  }
  check('C no script errors while playing', errors.length === 0, few(errors));
  await ctx.close();

  /* ============ D. saved choices, hub rows, small screens ============ */
  { // choices saved before a tap meant "pick": the pick-many rows start again from All, once
    const { ctx, page, errors } = await open(browser, VP);
    await goto(page, '#/practice', 200);
    await page.evaluate(() => localStorage.setItem('pmref.v1', JSON.stringify({ theme: 'light', keypad: { haptic: 'off' }, dopts: {
      percent: { kinds: ['of', 'moreless', 'orig', 'whatpct', 'succ', 'interest'], round: 'q20', mode: 'choice' }, mult: { focus: [7], max: 12 }, powers: { bases: [2, 3], dir: 'exp' }, 'grid-mult': { k: 7 } } })));
    await page.reload(); await page.waitForTimeout(300);
    const st = await stored(page);
    check('D older saved choices | pick-many rows are cleared once, everything else is kept', st.optsRule === 2 && J(st.dopts.percent) === J({ round: 'q20', mode: 'choice' }) && J(st.dopts.mult) === J({ focus: [7], max: 12 }) && J(st.dopts.powers) === J({ dir: 'exp' }) && st.dopts['grid-mult'].k === 7 && st.keypad.haptic === 'off', st.dopts);
    const mm = await model(page, 'mult');
    check('D older saved choices | the tables picked for the times tables are kept: only the 7 table, up to 12', J(mm.s.focus) === '[7]' && mm.s.max === 12, mm.s);
    const defs = await defsOf(page), d = defs.filter(x => x.id === 'percent')[0], ko = d.opts.filter(o => o.key === 'kinds')[0];
    await goto(page, '#/practice/drill/percent', 80);
    let m = await model(page, 'percent'), rows = await readRows(page);
    check('D older saved choices | Percents opens on All types, 20 questions, multiple choice', m.s.kinds.length === 7 && m.s.round === 'q20' && m.s.mode === 'choice' && rows.filter(r => r.key === 'kinds')[0].chips[0].on && agree(d, rows, m).length === 0, m.s);
    await tapChip(page, 'kinds', place(ko, 'change'));
    await page.reload(); await page.waitForTimeout(300);
    m = await model(page, 'percent');
    check('D older saved choices | a choice made now survives the next visit', J(m.s.kinds) === '["change"]' && (await stored(page)).optsRule === 2, m.s.kinds);
    check('D older saved choices | no script errors', errors.length === 0, few(errors));
    await ctx.close();
  }
  { // damaged saved data must never break a set-up page
    const { ctx, page, errors } = await open(browser, VP);
    await goto(page, '#/practice', 200);
    await page.evaluate(() => localStorage.setItem('pmref.v1', JSON.stringify({ optsRule: 2, mustRound: 'q99', setopts: { fb: 7, timer: 'x' }, dopts: {
      percent: { kinds: 'x', round: 5, mode: null }, mult: 7, squares: { from: 99, max: '20', dir: ['sq'] }, powers: { bases: [99, 'a', null] }, divis: { divs: {}, kinds: [[]] }, 'grid-times': { size: '4', max: 13 } } })));
    await page.reload(); await page.waitForTimeout(300);
    const defs = await defsOf(page), bad = [];
    for (const id of ['percent', 'mult', 'squares', 'powers', 'divis', 'grid-times']) {
      const d = defs.filter(x => x.id === id)[0];
      await goto(page, setupHash(d), 80);
      const m = await model(page, id), rows = await readRows(page);
      agree(d, rows, m).forEach(x => bad.push(id + ' -> ' + x));
      d.opts.forEach((o, i) => { if (o.multi ? m.s[o.key].length !== m.opts[i].offered.length : m.s[o.key] !== o.def) bad.push(id + ' -> ' + o.key + ' is ' + J(m.s[o.key])); });
      const o = d.opts[d.opts.length - 1]; await tapChip(page, o.key, o.multi ? 1 : 0); // a tap still saves
      const m2 = await model(page, id); if (J(m2.s[o.key]) !== J(o.multi ? [o.values[0]] : o.values[0])) bad.push(id + ' -> a tap after damaged data gave ' + J(m2.s[o.key]));
      await start(page); if (!/\/play$/.test(await hash(page)) || !(await page.evaluate(() => !!document.querySelector('.stage')))) bad.push(id + ' -> the round did not start');
      await quit(page);
    }
    check('D damaged saved data | every set-up page opens on its defaults, takes a tap and starts a round', bad.length === 0, few(bad));
    await goto(page, '#/must', 100);
    const mustLit = await page.evaluate(() => Array.from(document.querySelectorAll('#view .optrow')).map(r => Array.from(r.querySelectorAll('.chip.on')).map(c => c.textContent).join('+')));
    check('D damaged saved data | the must-know rows fall back to their defaults', J(mustLit) === J(['Type them in', '12 questions']), mustLit);
    check('D damaged saved data | no script errors', errors.length === 0, few(errors));
    await ctx.close();
  }
  { // the rows on the two hubs change in place: the page does not jump back to the top
    const { ctx, page, errors } = await open(browser, VP);
    await goto(page, '#/practice', 250);
    const chip = t => page.locator('#view .optrow .chip', { hasText: t });
    const lit = () => page.evaluate(() => Array.from(document.querySelectorAll('#view .optrow')).map(r => Array.from(r.querySelectorAll('.chip.on')).map(c => c.textContent).join('+')));
    const tapKeep = async t => { const el = chip(t); await el.evaluate(e => e.scrollIntoView({ block: 'center' })); await page.waitForTimeout(60); const y0 = await page.evaluate(() => window.scrollY), a = await el.boundingBox(); await el.tap(); await page.waitForTimeout(120); const y1 = await page.evaluate(() => window.scrollY), b = await el.boundingBox(); return { y0, y1, still: Math.abs(y0 - y1) < 1 && !!b && Math.abs(a.y - b.y) < 1 }; };
    const a1 = await tapKeep('At the end (exam mode)'), a2 = await tapKeep('Strict');
    let st = await stored(page);
    check('D practice hub | Feedback and Timer chips change in place, far down the page', a1.still && a2.still && a1.y0 > 500, { a1, a2 });
    check('D practice hub | the choice is lit and saved', J(await lit()) === J(['At the end (exam mode)', 'Strict \u2014 moves on at 2:00']) && st.setopts.fb === 'end' && st.setopts.timer === 'strict', { lit: await lit(), saved: st.setopts });
    await page.locator('#view a.tile[href^="#/practice/set/"]').first().tap(); await page.waitForTimeout(350);
    const clock = await page.evaluate(() => (document.querySelector('.s-info .q') || {}).textContent);
    check('D practice hub | a question set then runs with the clock', /^\d:\d\d$/.test(clock || ''), clock);
    await quit(page); await page.waitForTimeout(150);
    await tapKeep('After each question'); await tapKeep('Off');
    st = await stored(page);
    check('D practice hub | and back again', J(await lit()) === J(['After each question', 'Off']) && st.setopts.fb === 'each' && st.setopts.timer === 'off', st.setopts);
    await goto(page, '#/must', 150);
    await page.evaluate(() => window.scrollTo(0, 140)); await page.waitForTimeout(80);
    const b1 = await tapKeep('3 lives'), b2 = await tapKeep('Multiple choice');
    st = await stored(page);
    check('D must-knows | Quiz round and answer chips change in place', b1.still && b2.still && J(await lit()) === J(['Multiple choice', '3 lives']) && st.mustRound === 'lives3' && st.mustTyped === false, { b1, b2, lit: await lit() });
    await page.locator('#view a.btn', { hasText: 'Random quiz' }).tap(); await page.waitForTimeout(350);
    const q = await page.evaluate(() => ({ lives: (document.querySelector('.s-info .m') || {}).textContent, types: (PM.ext.lastRound || []).map(i => i.type || 'mc') }));
    check('D must-knows | the quiz then runs on 3 lives with buttons', /\u2665/.test(q.lives || '') && q.types.length > 0 && q.types.every(t => t === 'mc'), q);
    check('D hub rows | no script errors', errors.length === 0, few(errors));
    await ctx.close();
  }
  { // must-know quizzes: the group, the answer mode, the round length and "weak" all take effect
    const { ctx, page, errors } = await open(browser, VP);
    await goto(page, '#/must', 250);
    const round = () => page.evaluate(() => (PM.ext.lastRound || []).map(i => { const it = MUSTKNOWS.items.filter(x => x.id === (i.mk || i.id))[0] || {}; return { id: it.id, g: it.g, type: i.type || 'mc', numeric: /^\$?[\d,]+(\.\d+)?%?$/.test(String(it.a)) }; }));
    const back = async () => { await page.evaluate(() => history.back()); await page.waitForTimeout(300); };
    const gid = await page.evaluate(() => { const n = {}; MUSTKNOWS.items.forEach(i => { if (/^\$?[\d,]+(\.\d+)?%?$/.test(String(i.a))) n[i.g] = (n[i.g] || 0) + 1; }); return Object.keys(n).sort((a, b) => n[b] - n[a])[0]; });
    await goto(page, '#/must/g/' + gid, 200);
    await page.locator('#view a.btn.primary', { hasText: 'Quiz' }).tap(); await page.waitForTimeout(350);
    let its = await round();
    check('D must-knows | a group quiz asks 12 items of that group, typed where the answer is a number', its.length === 12 && its.every(i => i.g === gid && (i.type === 'num') === i.numeric) && its.some(i => i.type === 'num'), few(its));
    await back();
    await goto(page, '#/must', 200);
    await page.locator('#view .optrow .chip', { hasText: '24 questions' }).tap();
    await page.locator('#view a.btn', { hasText: 'Random quiz' }).tap(); await page.waitForTimeout(350);
    its = await round();
    check('D must-knows | "24 questions" gives a round of 24 from several groups', its.length === 24 && new Set(its.map(i => i.g)).size > 1, its.length);
    await back();
    const weakIds = await page.evaluate(() => { // six items answered wrong once
      const s = JSON.parse(localStorage.getItem('pmref.v1')), ids = MUSTKNOWS.items.slice(40, 46).map(i => i.id);
      s.must = s.must || {}; ids.forEach(id => { s.must[id] = { box: 1, seen: 1, miss: 1, last: Date.now() }; }); s.mustRound = 'q12';
      localStorage.setItem('pmref.v1', JSON.stringify(s)); return ids;
    });
    await page.reload(); await page.waitForTimeout(300);
    await page.locator('#view a.btn', { hasText: 'weak' }).first().tap(); await page.waitForTimeout(350);
    its = await round();
    check('D must-knows | the weak-spots quiz asks the six weak items and nothing else', its.length === 6 && its.every(i => weakIds.indexOf(i.id) >= 0) && (await hash(page)) === '#/must/quiz/weak', few(its));
    check('D must-knows | no script errors', errors.length === 0, few(errors));
    await ctx.close();
  }
  { // a small phone: nothing spills sideways, chips are big enough to hit, nothing is covered
    const { ctx, page, errors } = await open(browser, { width: 320, height: 568 });
    const bad = [];
    for (const h of ['#/practice/drill/mult', '#/practice/drill/sequences', '#/practice/drill/units', '#/practice/drill/divis', '#/practice/grid/grid-mult']) {
      await goto(page, h, 100);
      const r = await page.evaluate(() => {
        const chips = Array.from(document.querySelectorAll('#view .optrow .chip')).filter(c => c.offsetParent !== null), out = { wide: document.documentElement.scrollWidth - window.innerWidth, small: 0, covered: 0, off: 0, n: chips.length };
        chips.forEach(c => {
          c.scrollIntoView({ block: 'center' });
          const b = c.getBoundingClientRect(), top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
          if (b.height < 32 || b.width < 40) out.small++;
          if (b.left < 0 || b.right > window.innerWidth) out.off++;
          if (top !== c) out.covered++;
        });
        return out;
      });
      if (r.wide > 0 || r.small || r.covered || r.off || !r.n) bad.push(h + ' ' + J(r));
    }
    check('D small phone | set-up pages fit 320 px: chips at least 32 px tall, none cut off or covered', bad.length === 0, bad);
    check('D small phone | no script errors', errors.length === 0, few(errors));
    await ctx.close();
  }

  await browser.close();
  process.exit(L.summary() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
