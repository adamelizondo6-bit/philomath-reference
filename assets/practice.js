/* Philomath Reference — must-knows and practice.
   Registers the #/must and #/practice routes: the must-know hub, groups, cards and quizzes, the
   practice hub, the set-up page of every drill and grid game, and the question sets. The game
   screen itself (stage, keypad, rounds, grids, flashcards) lives in play.js. */
(function () {
'use strict';
var P = window.PM, h = P.h, store = P.store, save = P.save, shuffle = P.shuffle;
if (!P.play) {
  // The page was saved by an older release and does not list play.js. A current app.js loads it and
  // then runs this file again; an old app.js cannot, so ask for the current page instead, once.
  if (!P.version) { try { if (!sessionStorage.getItem('pmref.shell')) { sessionStorage.setItem('pmref.shell', '1'); location.reload(); } } catch (e) {} }
  return;
}
var X = P.play, mmss = X.mmss, starsFor = X.starsFor, parseNumber = X.parseNumber;
var MK = window.MUSTKNOWS || { groups: [], items: [] };
var DR = window.DRILLS || [], GR = window.GRIDS || [], U = window.DRILL_UTIL;
var SETS = (window.QBANK && window.QBANK.sets) || [];
var DS_CHOICES = [
  'Statement (1) ALONE is sufficient, but statement (2) alone is not.',
  'Statement (2) ALONE is sufficient, but statement (1) alone is not.',
  'BOTH statements TOGETHER are sufficient, but NEITHER statement alone is.',
  'EACH statement ALONE is sufficient.',
  'Statements (1) and (2) TOGETHER are NOT sufficient.'
];
var KIND = { ps: 'Problem solving', ds: 'Data sufficiency', cr: 'Critical reasoning', rc: 'Reading comprehension' };
var REALM_GROUP = { lin: 'R', log: 'V' };

/* ---------- progress helpers ---------- */
function recordRound(bucket, id, correct, total, byCount) {
  var b = P.bucket(bucket), r = b[id] || { best: 0, total: total, stars: 0, plays: 0 };
  r.plays++; r.last = Date.now();
  if (byCount) { if (correct >= (r.best || 0)) { r.best = correct; r.total = total; } }
  else if (correct / total >= (r.best || 0) / (r.total || total)) { r.best = correct; r.total = total; }
  r.stars = Math.max(r.stars || 0, starsFor(correct, total));
  b[id] = r; save(); return r;
}
function roundRec(bucket, id) { return P.bucket(bucket)[id] || null; }
function mustRec(id) { return P.bucket('must')[id] || null; }
function boxOf(id) { var r = mustRec(id); return r ? (r.box || 0) : 0; }
function markMust(id, ok) {
  var b = P.bucket('must'), r = b[id] || { box: 0, seen: 0, miss: 0 };
  r.seen++; r.last = Date.now();
  if (ok) r.box = Math.min(3, (r.box || 0) + 1); else { r.box = 1; r.miss++; }
  b[id] = r; save();
}
function groupItems(gid) { return MK.items.filter(function (i) { return i.g === gid; }); }
function groupOf(gid) { for (var i = 0; i < MK.groups.length; i++) if (MK.groups[i].id === gid) return MK.groups[i]; return null; }
function stats(items) {
  var s = { n: items.length, known: 0, learning: 0, weak: 0, fresh: 0 };
  items.forEach(function (i) { var r = mustRec(i.id); if (!r || !r.seen) s.fresh++; else if (r.box >= 3) s.known++; else if (r.box === 2) s.learning++; else s.weak++; });
  return s;
}
function isWeak(i) { var r = mustRec(i.id); return !!(r && r.seen && r.box <= 1); }
function weakFirst(items) { return shuffle(items.slice()).sort(function (a, b) { return boxOf(a.id) - boxOf(b.id); }); }
/* "weak" never comes back empty: weak items first, then unseen ones, then the ones still being
   learned, and when everything is known, the items that were reviewed longest ago. */
function scopeItems(scope) {
  if (scope === 'all') return MK.items.slice();
  if (scope !== 'weak') return groupItems(scope);
  var w = MK.items.filter(isWeak);
  if (w.length >= 4) return w;
  w = w.concat(MK.items.filter(function (i) { var r = mustRec(i.id); return !r || !r.seen; }));
  if (w.length >= 4) return w;
  w = w.concat(MK.items.filter(function (i) { var r = mustRec(i.id); return !!(r && r.seen && r.box === 2); }));
  if (w.length >= 4) return w;
  var known = MK.items.filter(function (i) { var r = mustRec(i.id); return !!(r && r.seen && r.box >= 3); });
  known.sort(function (a, b) { return (mustRec(a.id).last || 0) - (mustRec(b.id).last || 0); });
  return w.concat(known.slice(0, 24));
}
function scopeTitle(scope) { if (scope === 'all') return 'All must-knows'; if (scope === 'weak') return 'Weak spots'; var g = groupOf(scope); return g ? g.title : 'Must-knows'; }
function mustParent(scope) { return /^[A-Z]$/.test(scope) && groupOf(scope) ? '#/must/g/' + scope : '#/must'; }
function setById(id) { for (var i = 0; i < SETS.length; i++) if (SETS[i].id === id) return SETS[i]; return null; }
function drillById(id) { for (var i = 0; i < DR.length; i++) if (DR[i].id === id) return DR[i]; return null; }
function gridById(id) { for (var i = 0; i < GR.length; i++) if (GR[i].id === id) return GR[i]; return null; }
function allQuestions(filter) {
  var out = [];
  SETS.forEach(function (s) { s.questions.forEach(function (q) { if (!filter || filter(s, q)) out.push(toItem(s, q)); }); });
  return out;
}
function toItem(set, q) {
  return { id: q.id, set: set.id, kind: set.kind, q: q.q, p: q.p || null, c: q.c || (set.kind === 'ds' ? DS_CHOICES : []), a: q.a, e: q.e || '', l: q.l || null, big: false };
}
function bar(frac) { return h('div.bar', h('i', { style: 'width:' + Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%' })); }

/* ---------- drill settings ----------
   Only what the player picked is saved; DRILL_UTIL.settings turns that into complete settings (see
   drills.js). A multi-choice row reads like a filter: a chip is lit when it has been picked, and a
   tap picks it or drops it again. "All" is lit while nothing is picked (so the first tap means
   "only this one") and again when every chip is; tapping "All" clears the picks. */
function settingsFor(def) { return U.settings(def, P.bucket('dopts')[def.id]); }
function picked(def, o, s) { // the chips of a multi-choice row that were picked and are on offer
  var sv = P.bucket('dopts')[def.id], v = sv && typeof sv === 'object' ? sv[o.key] : null;
  return Array.isArray(v) ? U.offered(o, s).filter(function (x) { return v.indexOf(x) >= 0; }) : [];
}
function saveSetting(def, key, val) { var b = P.bucket('dopts'); if (!b[def.id] || typeof b[def.id] !== 'object') b[def.id] = {}; b[def.id][key] = val; save(); }
/* Multi-choice rows used to start with every chip lit, and a tap switched one off. Whatever was
   saved under that rule is dropped once, so that those rows start again from "All". The tables of
   the times-table drill were picked by tapping even then, so they are kept. */
if (store.optsRule !== 2) {
  (function () {
    var b = P.bucket('dopts');
    DR.concat(GR).forEach(function (d) {
      var sv = b[d.id];
      if (sv && typeof sv === 'object') d.opts.forEach(function (o) { if (o.type === 'multi' && !(d.id === 'mult' && o.key === 'focus')) delete sv[o.key]; });
    });
    store.optsRule = 2; save();
  })();
}
function press(el, on) { el.classList.toggle('on', !!on); el.setAttribute('aria-pressed', on ? 'true' : 'false'); }
/* A row of chips where exactly one is on. It repaints in place, so the page stays where it is. */
function choiceRow(label, opts, get, set) {
  var chips = h('div.chips'), btns = [];
  function paint() { var cur = get(); btns.forEach(function (b) { press(b.el, b.val === cur); }); }
  opts.forEach(function (op) {
    var el = h('button.chip', { type: 'button' }, op[1]);
    el.addEventListener('click', function () { set(op[0]); paint(); });
    btns.push({ el: el, val: op[0] }); chips.appendChild(el);
  });
  paint();
  return h('div.optrow', [h('div.lab', label), chips]);
}
function recLine(rec, id) {
  var parts = [];
  if (rec) parts.push(h('span', [P.stars(rec.stars), ' best ' + rec.best + '/' + rec.total + ' \u00b7 ' + rec.plays + ' play' + (rec.plays === 1 ? '' : 's')]));
  if (id) {
    var sprint = null;
    ['t60', 't120', 't180', 'lives3'].forEach(function (m) { var r = roundRec('drills', id + '@' + m); if (r && (!sprint || r.best > sprint.best)) sprint = { best: r.best, m: m }; });
    if (sprint) parts.push(h('span', (parts.length ? ' \u00b7 ' : '') + modeLabel(sprint.m) + ': ' + sprint.best));
  }
  return parts.length ? h('div.sub', parts) : h('div.sub', 'Not played yet');
}
function settingsPage(def, playHref, note) {
  var s = settingsFor(def), paints = [];
  function repaint() { s = settingsFor(def); for (var i = 0; i < paints.length; i++) paints[i](); } // one change can show, hide or narrow another row
  var pg = h('div.pg.pg-prac', [h('div.crumb', [h('a', { href: '#/practice' }, 'Practice')]), h('h1', def.title), h('p.intro', def.sub), recLine(roundRec('drills', def.id), def.id)]);
  if (note) pg.appendChild(h('div.settings-note', note));
  def.opts.forEach(function (o) {
    var multi = o.type === 'multi', chips = h('div.chips'), hint = h('div.opthint.hidden'), row = h('div.optrow', { data: { opt: o.key } }, [h('div.lab', o.label), chips, hint]), btns = [], allEl = null;
    function chip(label, cls, pick) {
      var el = h('button.chip' + cls, { type: 'button' }, label);
      el.addEventListener('click', function () { pick(); repaint(); });
      chips.appendChild(el); return el;
    }
    if (multi) allEl = chip('All', '.all', function () { saveSetting(def, o.key, []); });
    o.values.forEach(function (v, i) {
      var lab = o.labels ? o.labels[i] : String(v);
      var el = chip(lab, /^\d+$/.test(lab) ? '.num' : '', function () {
        if (!multi) { saveSetting(def, o.key, v); return; }
        var cur = picked(def, o, s), ix = cur.indexOf(v);
        if (ix >= 0) cur.splice(ix, 1); else cur.push(v);
        cur.sort(function (a, b) { return o.values.indexOf(a) - o.values.indexOf(b); });
        saveSetting(def, o.key, cur);
      });
      btns.push({ el: el, val: v });
    });
    paints.push(function () {
      var vals = U.offered(o, s), pk = multi ? picked(def, o, s) : null, t = o.hint ? o.hint(s) : null;
      row.classList.toggle('hidden', !!(o.when && !o.when(s)));
      if (allEl) press(allEl, !pk.length || pk.length === vals.length);
      btns.forEach(function (b) { b.el.classList.toggle('hidden', vals.indexOf(b.val) < 0); press(b.el, multi ? pk.indexOf(b.val) >= 0 : s[o.key] === b.val); });
      hint.textContent = t || ''; hint.classList.toggle('hidden', !t);
    });
    pg.appendChild(row);
  });
  repaint();
  pg.appendChild(h('div.fsec', 'Keypad & feel'));
  pg.appendChild(X.prefsBlock());
  pg.appendChild(h('div.startbar', h('a.btn.primary.block', { href: playHref }, 'Start')));
  P.mount(pg, def.title);
}

/* ---------- building rounds ---------- */
function fromRaw(raw, s) {
  if (raw.kind === 'num') {
    var bigN = !!raw.big && raw.q.length <= 30;
    if (s.mode === 'choice') { var m = U.toChoice(raw); return { q: m.q, c: m.choices, a: m.ans, e: m.exp, big: bigN, l: null }; }
    return { type: 'num', q: raw.q, ans: raw.ans, unit: raw.unit, neg: raw.neg, tol: raw.tol, e: raw.exp, big: bigN, l: null, ansText: U.display(raw, raw.ans), ansNum: raw.fmt ? raw.fmt(raw.ans) : U.fmt(raw.ans) };
  }
  return { q: raw.q, c: raw.choices, a: raw.ans, e: raw.exp, big: !!raw.big && raw.q.length <= 30, yn: !!raw.yn, l: null };
}
/* Two generated questions are the same only if stem and answer choices both match ("Which fraction
   is smallest?" is asked with different fractions every time). A round has no repeats while fresh
   questions keep coming; a narrow setting that runs out of them may repeat, but never back to back. */
function rawKey(raw) { return raw.q + (raw.choices ? '\u0001' + raw.choices.slice().sort().join('\u0001') : ''); }
function genRound(def, s, n) {
  var items = [], seen = {}, tries = 0, last = null;
  while (items.length < n && tries++ < n * 40) {
    var raw = def.gen(s);
    if (!raw) continue;
    var k = rawKey(raw);
    if (seen[k] && (tries < n * 12 || k === last)) continue;
    seen[k] = true; last = k;
    items.push(fromRaw(raw, s));
  }
  return items;
}
function genStream(def, s) {
  var seen = {}, last = null;
  return function () {
    for (var t = 0; t < 40; t++) {
      var raw = def.gen(s); if (!raw) continue;
      var k = rawKey(raw);
      if (seen[k] && (t < 20 || k === last)) continue;
      seen[k] = true; last = k; return fromRaw(raw, s);
    }
    return null;
  };
}
function parseMode(mode) {
  if (/^t\d+$/.test(mode)) return { limit: { time: parseInt(mode.slice(1), 10) }, n: 0 };
  if (/^lives\d+$/.test(mode)) return { limit: { lives: parseInt(mode.slice(5), 10) }, n: 0 };
  return { limit: null, n: parseInt(String(mode).replace(/^q/, ''), 10) || 10 };
}
function modeLabel(mode) {
  var m = parseMode(mode);
  if (m.limit && m.limit.time) return mmss(m.limit.time) + ' sprint';
  if (m.limit && m.limit.lives) return m.limit.lives + ' lives';
  return m.n + ' questions';
}
function mustQuizItem(it) {
  var typed = store.mustTyped !== false, a = String(it.a);
  if (typed && /^\$?[\d,]+(\.\d+)?%?$/.test(a)) {
    var unit = a.charAt(0) === '$' ? '$' : a.slice(-1) === '%' ? '%' : '', v = parseNumber(a), dec = /\.\d/.test(a);
    return { type: 'num', id: it.id, mk: it.id, q: it.q, ans: v, unit: unit, neg: false, tol: dec ? (unit === '%' ? 0.05 : 0.006) : 0, e: it.n || '', l: it.l, big: it.q.length <= 30, ansText: a, ansNum: a.replace(/[$%]/g, '') };
  }
  var ds = [];
  if (it.alts && it.alts.length >= 3) ds = shuffle(it.alts.slice()).slice(0, 3);
  else {
    var pool = MK.items.filter(function (x) { return x.id !== it.id && x.g === it.g && (!it.k || x.k === it.k); }).map(function (x) { return x.a; });
    if (pool.length < 3) pool = pool.concat(MK.items.filter(function (x) { return x.id !== it.id && x.g === it.g; }).map(function (x) { return x.a; }));
    if (pool.length < 3) pool = pool.concat(MK.items.filter(function (x) { return x.g !== it.g; }).map(function (x) { return x.a; }));
    var seen = {}; seen[it.a] = true;
    shuffle(pool).forEach(function (x) { if (ds.length < 3 && !seen[x]) { seen[x] = true; ds.push(x); } });
  }
  var choices = shuffle([it.a].concat(ds));
  return { id: it.id, mk: it.id, q: it.q, c: choices, a: choices.indexOf(it.a), e: it.n || '', l: it.l, big: false };
}

/* ---------- daily activity ---------- */
function todayKey() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
function bumpDaily() { var d = P.bucket('daily'), k = todayKey(); d[k] = (d[k] || 0) + 1; save(); }
function dailyStats() {
  var d = P.bucket('daily'), today = d[todayKey()] || 0, streak = 0, dt = new Date();
  for (var i = 0; i < 400; i++) {
    var k = dt.getFullYear() + '-' + (dt.getMonth() + 1) + '-' + dt.getDate();
    if (d[k]) streak++; else if (i > 0) break;
    dt.setDate(dt.getDate() - 1);
  }
  return { today: today, streak: streak };
}
function dailyLine() { var d = dailyStats(); return h('div.daily', 'Today: ' + d.today + ' answered' + (d.streak > 1 ? ' · ' + d.streak + '-day streak' : d.today ? ' · streak started' : '')); }
X.hooks.answered = bumpDaily;

/* ---------- must-knows: hub ---------- */
var MUST_ROUNDS = ['q12', 'q24', 't60', 't120', 'lives3'];
function mustRound() { return MUST_ROUNDS.indexOf(store.mustRound) >= 0 ? store.mustRound : 'q12'; }
P.route(/^#\/must$/, function () {
  var all = stats(MK.items), weak = MK.items.filter(isWeak).length;
  var pg = h('div.pg.pg-must', [
    h('h1', 'Must-knows'),
    h('p.intro', MK.items.length + ' facts, rules and tables to have cold on test day — pulled from the reference pages. Tap a group to browse, or test yourself with cards (self-graded) or a quiz. Weak items come back first.'),
    h('div.flex', [h('b', all.known + ' known'), h('span.muted', '· ' + all.learning + ' learning · ' + weak + ' weak · ' + all.fresh + ' not seen')]),
    bar(all.known / Math.max(1, all.n)),
    h('div.btnrow', [
      h('a.btn.primary', { href: '#/must/quiz/weak' }, weak >= 4 ? 'Quiz my weak spots (' + weak + ')' : all.fresh ? 'Quiz: weak spots & new' : 'Quiz: review what I know'),
      h('a.btn', { href: '#/must/quiz/all' }, 'Random quiz'),
      h('a.btn', { href: '#/must/cards/all' }, 'Random cards')
    ]),
    choiceRow('Number answers in quizzes', [[true, 'Type them in'], [false, 'Multiple choice']], function () { return store.mustTyped !== false; }, function (v) { store.mustTyped = v; save(); }),
    choiceRow('Quiz round', MUST_ROUNDS.map(function (m) { return [m, modeLabel(m)]; }), mustRound, function (v) { store.mustRound = v; save(); }),
    dailyLine()
  ]);
  var realm = '';
  MK.groups.forEach(function (g) {
    var label = g.realm === 'num' ? 'Math' : g.realm === 'lin' ? 'Verbal · Reading' : 'Verbal · Reasoning';
    if (label !== realm) { realm = label; pg.appendChild(h('div.fsec', label)); }
    var s = stats(groupItems(g.id));
    pg.appendChild(h('div.tile', { style: 'margin-top:10px' }, [
      h('a', { href: '#/must/g/' + g.id, style: 'text-decoration:none;color:inherit;display:block' }, [h('b', g.id + ' · ' + g.title), h('div.sub', s.n + ' items · ' + s.known + ' known' + (s.weak ? ' · ' + s.weak + ' weak' : ''))]),
      bar(s.known / Math.max(1, s.n)),
      h('div.flex', [h('a.btn.sm', { href: '#/must/g/' + g.id }, 'Browse'), h('a.btn.sm', { href: '#/must/cards/' + g.id }, 'Cards'), h('a.btn.sm.primary', { href: '#/must/quiz/' + g.id }, 'Quiz')])
    ]));
  });
  P.mount(pg, 'Must-knows');
});

/* ---------- must-knows: browse a group ---------- */
P.route(/^#\/must\/g\/([A-Z])(?:\/([A-Z0-9]+))?$/, function (gid, open) {
  var g = groupOf(gid); if (!g) return false;
  var items = groupItems(gid), s = stats(items);
  var pg = h('div.pg.pg-must', [
    h('div.crumb', [h('a', { href: '#/must' }, 'Must-knows')]),
    h('h1', g.id + ' · ' + g.title),
    h('div.muted.small', s.n + ' items · ' + s.known + ' known · ' + s.learning + ' learning · ' + s.weak + ' weak · ' + s.fresh + ' not seen'),
    bar(s.known / Math.max(1, s.n)),
    h('div.btnrow', [h('a.btn', { href: '#/must/cards/' + gid }, 'Cards'), h('a.btn.primary', { href: '#/must/quiz/' + gid }, 'Quiz'), h('button.btn.ghost', { type: 'button', on: { click: function () { var all = pg.querySelectorAll('.mk'), anyClosed = false, i; for (i = 0; i < all.length; i++) if (!all[i].classList.contains('open')) anyClosed = true; for (i = 0; i < all.length; i++) all[i].classList.toggle('open', anyClosed); } } }, 'Show / hide all')]),
    h('div.note', 'Tap an item to reveal the answer.')
  ]);
  var target = null;
  items.forEach(function (it) {
    var b = boxOf(it.id), r = mustRec(it.id);
    var card = h('div.mk' + (open === it.id ? '.open' : ''), { id: 'mk-' + it.id }, [
      h('div.front', it.q),
      h('div.back', [h('div', it.a), it.n ? h('div.note', { style: 'margin:6px 0 0' }, it.n) : null]),
      h('div.meta', [h('span.box' + (r && r.seen ? '.b' + b : '')), h('span', r && r.seen ? (b >= 3 ? 'known' : b === 2 ? 'learning' : 'weak') : 'not seen'), it.l ? h('a.learn', { href: it.l }, 'Learn →') : null])
    ]);
    card.addEventListener('click', function (ev) { if (ev.target.closest && ev.target.closest('a')) return; card.classList.toggle('open'); });
    pg.appendChild(card);
    if (open === it.id) target = card;
  });
  P.mount(pg, g.title);
  if (target) { if (!P.nav.restoring) setTimeout(function () { target.scrollIntoView({ block: 'center' }); }, 0); return 'noscroll'; }
});

/* ---------- must-knows: flashcards ---------- */
P.route(/^#\/must\/cards\/([A-Za-z]+)$/, function (scope) {
  var pool = scopeItems(scope); if (!pool.length) return false;
  X.cards({
    title: 'Cards \u00b7 ' + scopeTitle(scope), cls: 'pg-must', back: '#/must', backLabel: 'Must-knows',
    items: weakFirst(pool).slice(0, 20), onGrade: function (it, ok) { markMust(it.id, ok); },
    quizHref: '#/must/quiz/' + scope, again: P.render
  });
}, { parent: mustParent });

/* ---------- must-knows: quiz ---------- */
P.route(/^#\/must\/quiz\/([A-Za-z]+)$/, function (scope) {
  var pool = scopeItems(scope); if (!pool.length) return false;
  var mode = mustRound(), pm = parseMode(mode), items = [], more = null;
  if (!pm.limit) items = shuffle(weakFirst(pool).slice(0, pm.n).map(mustQuizItem));
  else { var queue = []; more = function () { if (!queue.length) queue = weakFirst(pool); return mustQuizItem(queue.shift()); }; }
  X.round({
    title: 'Quiz \u00b7 ' + scopeTitle(scope), back: '#/must', backLabel: 'Must-knows', items: items, more: more, limit: pm.limit, cls: 'pg-must', letters: true, auto: false,
    onItem: function (it, ok) { markMust(it.mk, ok); },
    onDone: function (c, n) { return recordRound('mustq', scope + (pm.limit ? '@' + mode : ''), c, n, !!pm.limit); },
    again: P.render, againLabel: 'Another round'
  });
}, { parent: mustParent });

/* ---------- practice: hub ---------- */
function totalStars() {
  var earned = 0, possible = 0;
  DR.concat(GR).forEach(function (d) { possible += 3; var r = roundRec('drills', d.id); if (r) earned += r.stars || 0; });
  SETS.forEach(function (s) { possible += 3; var r = roundRec('sets', s.id); if (r) earned += r.stars || 0; });
  return { earned: earned, possible: possible };
}
var AREA = { A: 'Numbers', B: 'Numbers', C: 'Numbers', D: 'Numbers', E: 'Numbers', F: 'Algebra & functions', G: 'Algebra & functions', L: 'Algebra & functions', M: 'Algebra & functions', H: 'Statistics, sets & counting', I: 'Statistics, sets & counting', J: 'Word problems & rates', K: 'Word problems & rates' };
var AREA_ORDER = ['Numbers', 'Algebra & functions', 'Statistics, sets & counting', 'Word problems & rates'];
function setLastPlay(href, title) { store.lastPlay = { href: href, title: title }; save(); }
function setOpts() { var o = store.setopts || {}; return { fb: o.fb === 'end' ? 'end' : 'each', timer: o.timer === 'pace' || o.timer === 'strict' ? o.timer : 'off' }; }
function saveSetOpt(k, v) { var o = store.setopts || {}; o[k] = v; store.setopts = o; save(); }
function setPlayOpts() { var o = setOpts(); return { deferred: o.fb === 'end', pace: o.timer === 'off' ? 0 : (P.ext.paceSeconds || 120), strict: o.timer === 'strict' }; }
P.route(/^#\/practice$/, function () {
  var ts = totalStars(), missedIds = Object.keys(P.bucket('missed'));
  var pg = h('div.pg.pg-prac', [
    h('h1', 'Practice'),
    h('p.intro', 'Drills are generated fresh every round and you type the answers (or switch any drill to multiple choice in its settings). Grid games test a whole block at once. Question sets are GMAT-style problems with full explanations. Three stars is 90% or better.'),
    h('div.flex', [h('b', '\u2605 ' + ts.earned + ' of ' + ts.possible + ' stars')]),
    bar(ts.earned / Math.max(1, ts.possible)),
    dailyLine(),
    h('div.btnrow', [
      store.lastPlay && store.lastPlay.href ? h('a.btn.primary', { href: store.lastPlay.href }, '▶ Continue: ' + store.lastPlay.title) : null,
      h('a.btn' + (store.lastPlay ? '' : '.primary'), { href: '#/practice/mixed' }, 'Mixed set · 10 random'),
      h('a.btn' + (missedIds.length ? '' : '.ghost'), { href: '#/practice/missed' }, 'Retry missed (' + missedIds.length + ')')
    ])
  ]);
  AREA_ORDER.forEach(function (area) {
    var list = DR.filter(function (d) { return (AREA[d.sec] || 'Numbers') === area; });
    if (!list.length) return;
    pg.appendChild(h('div.fsec', 'Drills · ' + area));
    var grid = h('div.tiles');
    list.forEach(function (d) { grid.appendChild(h('a.tile', { href: '#/practice/drill/' + d.id }, [h('b', d.title), h('div.sub', d.sub), recLine(roundRec('drills', d.id), d.id)])); });
    pg.appendChild(grid);
  });
  pg.appendChild(h('div.fsec', 'Grid games'));
  var g2 = h('div.tiles');
  GR.forEach(function (d) { g2.appendChild(h('a.tile', { href: '#/practice/grid/' + d.id }, [h('b', d.title), h('div.sub', d.sub), recLine(roundRec('drills', d.id))])); });
  pg.appendChild(g2);
  pg.appendChild(h('div.fsec', 'Question sets'));
  pg.appendChild(choiceRow('Feedback', [['each', 'After each question'], ['end', 'At the end (exam mode)']], function () { return setOpts().fb; }, function (v) { saveSetOpt('fb', v); }));
  pg.appendChild(choiceRow('Timer \u00b7 2:00 per question', [['off', 'Off'], ['pace', 'Show the clock'], ['strict', 'Strict \u2014 moves on at 2:00']], function () { return setOpts().timer; }, function (v) { saveSetOpt('timer', v); }));
  ['ps', 'ds', 'cr', 'rc'].forEach(function (kind) {
    var sets = SETS.filter(function (s) { return s.kind === kind; });
    if (!sets.length) return;
    pg.appendChild(h('div.fsec', KIND[kind]));
    var g3 = h('div.tiles');
    sets.forEach(function (s) { g3.appendChild(h('a.tile', { href: '#/practice/set/' + s.id }, [h('b', s.title), h('div.sub', s.questions.length + ' questions' + (s.blurb ? ' \u00b7 ' + s.blurb : '')), recLine(roundRec('sets', s.id))])); });
    pg.appendChild(g3);
  });
  P.mount(pg, 'Practice');
});

/* ---------- practice: drills and grid games ----------
   Each has a set-up page and a play route. Play routes are marked with a parent so that Back,
   Forward or a reload never starts a round by itself. */
function drillSetup(id) { return '#/practice/drill/' + id; }
function gridSetup(id) { return '#/practice/grid/' + id; }
function toHub() { return '#/practice'; }
P.route(/^#\/practice\/drill\/([a-z0-9-]+)$/, function (id) {
  var d = drillById(id); if (!d) return false;
  settingsPage(d, drillSetup(d.id) + '/play', 'Settings are remembered on this device.');
});
P.route(/^#\/practice\/drill\/([a-z0-9-]+)\/play$/, function (id) {
  var d = drillById(id); if (!d) return false;
  var s = settingsFor(d), mode = s.round || 'q10', pm = parseMode(mode);
  setLastPlay(drillSetup(d.id) + '/play', d.title);
  X.round({
    title: d.title + (pm.limit ? ' \u00b7 ' + modeLabel(mode) : ''), back: '#/practice', backLabel: 'Practice', settings: drillSetup(d.id),
    items: pm.limit ? [] : genRound(d, s, pm.n), more: pm.limit ? genStream(d, s) : null, limit: pm.limit, letters: false, auto: true,
    onDone: function (c, n) { return recordRound('drills', d.id + (pm.limit ? '@' + mode : ''), c, n, !!pm.limit); }, again: P.render
  });
}, { parent: drillSetup });
P.route(/^#\/practice\/grid\/([a-z0-9-]+)$/, function (id) {
  var g = gridById(id); if (!g) return false;
  settingsPage(g, gridSetup(g.id) + '/play', null);
});
P.route(/^#\/practice\/grid\/([a-z0-9-]+)\/play$/, function (id) {
  var g = gridById(id); if (!g) return false;
  setLastPlay(gridSetup(g.id) + '/play', g.title);
  X.grid({ title: g.title, back: gridSetup(g.id), grid: g.gen(settingsFor(g)), record: function (score, total) { return recordRound('drills', g.id, score, total); }, again: P.render });
}, { parent: gridSetup });

/* ---------- practice: question sets ---------- */
function markMissed(it, ok) {
  if (!it.id || !it.set) return;
  var m = P.bucket('missed');
  if (ok) delete m[it.id]; else m[it.id] = it.set;
  save();
}
P.route(/^#\/practice\/set\/([a-z0-9-]+)$/, function (id) {
  var s = setById(id); if (!s) return false;
  var items = s.questions.map(function (q) { return toItem(s, q); });
  if (s.kind !== 'rc') items = shuffle(items);
  setLastPlay('#/practice/set/' + s.id, s.title);
  var po = setPlayOpts();
  X.round({ title: s.title, back: '#/practice', backLabel: 'Practice', items: items, letters: true, auto: false, deferred: po.deferred, pace: po.pace, strict: po.strict, onItem: markMissed, onDone: function (c, n) { return recordRound('sets', s.id, c, n); }, again: P.render });
}, { parent: toHub });
P.route(/^#\/practice\/mixed$/, function () {
  var items = shuffle(allQuestions(function (s) { return s.kind !== 'rc'; })).slice(0, 10), po = setPlayOpts();
  X.round({ title: 'Mixed set', back: '#/practice', backLabel: 'Practice', items: items, letters: true, auto: false, deferred: po.deferred, pace: po.pace, strict: po.strict, onItem: markMissed, onDone: function (c, n) { return recordRound('sets', 'mixed', c, n); }, again: P.render, againLabel: 'New mixed set' });
}, { parent: toHub });
P.route(/^#\/practice\/missed$/, function () {
  var ids = P.bucket('missed');
  var items = shuffle(allQuestions(function (s, q) { return !!ids[q.id]; }));
  if (!items.length) {
    P.mount(h('div.pg.pg-prac', [h('div.crumb', [h('a', { href: '#/practice' }, 'Practice')]), h('h1', 'Retry missed'), h('p', 'No missed questions saved. Questions you get wrong in any set land here until you answer them correctly.'), h('a.btn.primary', { href: '#/practice' }, 'Back to practice')]), 'Retry missed');
    return;
  }
  var po = setPlayOpts();
  X.round({ title: 'Retry missed', back: '#/practice', backLabel: 'Practice', items: items, letters: true, auto: false, deferred: po.deferred, pace: po.pace, strict: po.strict, onItem: markMissed, again: P.render });
}, { parent: toHub });

/* ---------- hooks used by the core app ---------- */
P.ext.settingsFor = function (id) { var d = drillById(id) || gridById(id); return d ? settingsFor(d) : null; }; // what a round started now would be given (used by the checks)
var questionCount = 0; SETS.forEach(function (s) { questionCount += s.questions.length; });
P.ext.counts = function () { return { must: MK.items.length, questions: questionCount, drills: DR.length + GR.length }; };
P.ext.homeMust = function () { var s = stats(MK.items), w = MK.items.filter(isWeak).length; return s.known + ' of ' + s.n + ' known' + (w ? ' · ' + w + ' weak' : '') + ' · cards & quizzes'; };
P.ext.homePractice = function () { var t = totalStars(), d = dailyStats(); return '\u2605 ' + t.earned + '/' + t.possible + ' \u00b7 today ' + d.today + ' answered' + (d.streak > 1 ? ' \u00b7 ' + d.streak + '-day streak' : ''); };
P.ext.progressSummary = function () {
  var s = stats(MK.items), t = totalStars(), plays = 0, b, k;
  b = P.bucket('drills'); for (k in b) if (b.hasOwnProperty(k)) plays += b[k].plays || 0;
  b = P.bucket('sets'); for (k in b) if (b.hasOwnProperty(k)) plays += b[k].plays || 0;
  return 'Saved on this device only: ' + s.known + ' of ' + s.n + ' must-knows known, ' + t.earned + ' of ' + t.possible + ' practice stars, ' + plays + ' rounds played, ' + Object.keys(P.bucket('missed')).length + ' questions waiting in "retry missed".';
};
P.ext.related = function (realm, sec) {
  if (!sec) return null;
  var gid = realm === 'num' ? sec.id : REALM_GROUP[realm], g = groupOf(gid), links = [];
  if (g) { links.push(h('a.chip', { href: '#/must/g/' + g.id }, '✓ Must-knows: ' + g.title)); links.push(h('a.chip', { href: '#/must/quiz/' + g.id }, 'Quiz ' + g.id)); }
  if (realm === 'num') {
    DR.forEach(function (d) { if (d.sec === sec.id) links.push(h('a.chip', { href: '#/practice/drill/' + d.id }, '▶ Drill: ' + d.title)); });
    GR.forEach(function (d) { if (d.sec === sec.id) links.push(h('a.chip', { href: '#/practice/grid/' + d.id }, '▦ Grid: ' + d.title)); });
  }
  SETS.forEach(function (s) { if (s.realm === realm && (!s.sec || s.sec === sec.id || realm !== 'num')) links.push(h('a.chip', { href: '#/practice/set/' + s.id }, '▶ Set: ' + s.title)); });
  if (!links.length) return null;
  return h('div.related', [h('div.fsec', 'Practice this'), h('div.chips', links)]);
};
P.searchers.push(function (q) {
  var out = [];
  for (var i = 0; i < MK.items.length && out.length < 12; i++) {
    var it = MK.items[i];
    if ((it.q + ' ' + it.a).toLowerCase().indexOf(q) >= 0) out.push({ href: '#/must/g/' + it.g + '/' + it.id, title: it.q, sub: 'Must-know · ' + it.a });
  }
  for (var j = 0; j < DR.length && out.length < 16; j++) if ((DR[j].title + ' ' + DR[j].sub).toLowerCase().indexOf(q) >= 0) out.push({ href: '#/practice/drill/' + DR[j].id, title: DR[j].title, sub: 'Drill · ' + DR[j].sub });
  return out;
});
})();
