/* Philomath Reference — core app.
   Router (history-aware, with its own scroll restoration), side navigation, home / section / page /
   formula views, search, theme and the shared progress store. The game screen lives in play.js, the
   must-knows and practice areas in practice.js and the formula map in map.js; all register through
   window.PM.
   Everything is plain ES5 so it runs in older phone browsers. */
(function () {
'use strict';

var APP_VERSION = '2026-12-17.2'; // tools/bump.js keeps this, sw.js and the ?v= stamps in index.html in step

var INDEX = JSON.parse(document.getElementById('search-index').textContent);
var SECTIONS = JSON.parse(document.getElementById('sections-index').textContent);
var REALMS = {
  num: { label: 'Math', cls: 'pg-num' },
  lin: { label: 'Verbal \u00b7 Reading', cls: 'pg-lin' },
  log: { label: 'Verbal \u00b7 Reasoning', cls: 'pg-log' }
};
var view = document.getElementById('view');
var qbox = document.getElementById('q');
var hback = document.getElementById('hback');
if (!hback) { // a page saved by an older release has no back button yet
  var bg0 = document.getElementById('burger');
  if (bg0 && bg0.parentNode) {
    hback = document.createElement('button');
    hback.id = 'hback'; hback.className = 'hbtn hidden'; hback.type = 'button';
    hback.setAttribute('aria-label', 'Back'); hback.textContent = '\u2039';
    bg0.parentNode.insertBefore(hback, bg0.nextSibling);
  }
}

/* ---------- tiny DOM helper: h('a.card', {href:'#/x'}, ['text', node]) ---------- */
function h(sel, attrs, kids) {
  if (attrs != null && (Array.isArray(attrs) || typeof attrs === 'string' || typeof attrs === 'number' || attrs.nodeType)) { kids = attrs; attrs = null; }
  var parts = sel.split('.');
  var e = document.createElement(parts[0] || 'div');
  if (parts.length > 1) e.className = parts.slice(1).join(' ');
  if (attrs) {
    for (var k in attrs) {
      if (!attrs.hasOwnProperty(k) || attrs[k] == null) continue;
      if (k === 'html') e.innerHTML = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k === 'on') { for (var ev in attrs.on) if (attrs.on.hasOwnProperty(ev)) e.addEventListener(ev, attrs.on[ev]); }
      else if (k === 'style') e.style.cssText = attrs[k];
      else if (k === 'data') { for (var d in attrs.data) if (attrs.data.hasOwnProperty(d)) e.setAttribute('data-' + d, attrs.data[d]); }
      else e.setAttribute(k, attrs[k]);
    }
  }
  return append(e, kids);
}
function append(e, kids) {
  if (kids == null) return e;
  if (!Array.isArray(kids)) kids = [kids];
  for (var i = 0; i < kids.length; i++) {
    var c = kids[i];
    if (c == null || c === false) continue;
    e.appendChild((typeof c === 'string' || typeof c === 'number') ? document.createTextNode(String(c)) : c);
  }
  return e;
}
function clear(e) { while (e.firstChild) e.removeChild(e.firstChild); return e; }

/* ---------- progress store (one JSON blob in localStorage) ---------- */
var STORE_KEY = 'pmref.v1';
var store = (function () {
  try { var s = JSON.parse(localStorage.getItem(STORE_KEY)); if (s && typeof s === 'object') return s; } catch (e) {}
  return {};
})();
function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) {} }
function bucket(name) { if (!store[name] || typeof store[name] !== 'object') store[name] = {}; return store[name]; }

/* ---------- theme ---------- */
var darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
function applyTheme() {
  var t = store.theme || 'auto';
  var dark = t === 'dark' || (t === 'auto' && darkQuery && darkQuery.matches);
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#0E1726' : '#F4F6FA');
}
function setTheme(t) { store.theme = t; save(); applyTheme(); refreshThemeSeg(); }
if (darkQuery && darkQuery.addEventListener) darkQuery.addEventListener('change', applyTheme);
else if (darkQuery && darkQuery.addListener) darkQuery.addListener(applyTheme);
function themeSeg() {
  var seg = h('div.seg', { data: { theme: '1' } });
  ['auto', 'light', 'dark'].forEach(function (t) {
    seg.appendChild(h('button', { type: 'button', data: { t: t }, on: { click: function () { setTheme(t); } } }, t.charAt(0).toUpperCase() + t.slice(1)));
  });
  return seg;
}
function refreshThemeSeg() {
  var cur = store.theme || 'auto';
  var btns = document.querySelectorAll('.seg[data-theme] button');
  for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', btns[i].getAttribute('data-t') === cur);
}

/* ---------- utilities ---------- */
function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function rint(lo, hi) { return lo + Math.floor(Math.random() * (hi - lo + 1)); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function setTitle(t) { document.title = t ? t + ' \u00b7 Philomath Reference' : 'Philomath Reference'; }
var toastTimer = null;
function toast(msg) {
  var t = document.getElementById('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 1800);
}
function stars(n, max) { // "★★☆"
  var s = h('span.stars-sm'); max = max || 3;
  for (var i = 0; i < max; i++) s.appendChild(h(i < n ? 'span' : 'span.off', '\u2605'));
  return s;
}

/* ---------- lookups ---------- */
var pageSection = {};
var sectionById = {};
SECTIONS.forEach(function (s) {
  sectionById[s.realm + '/' + s.id] = s;
  s.pages.forEach(function (p) { pageSection[s.realm + '/' + p.id] = s; });
});
function sectionOf(realm, pageId) { return pageSection[realm + '/' + pageId] || null; }
function titleOf(realm, id) {
  for (var i = 0; i < INDEX.length; i++) { var e = INDEX[i]; if (e.t === 'p' && e.realm === realm && e.id === id) return e.title; }
  return 'Reference';
}
var formulaCount = 0;
for (var fi = 0; fi < INDEX.length; fi++) if (INDEX[fi].t !== 'p') formulaCount++;
var pageCount = INDEX.length - formulaCount;

/* ---------- router ----------
   route(re, fn, opts) registers a view. opts.parent(args...) marks a play route: one that starts a
   round the moment it renders. Reaching such a route by Back, Forward or a reload never starts a
   new round. If the round (or its result page) that was left on that history entry is still in
   memory it is shown again exactly as it was; otherwise the router steps past the entry or shows
   its parent, the set-up page.
   nav.type says how the current view was reached: load | push | replace | pop | tab | same | restore.
   Every history entry is stamped with an index so Back/Forward can be told from a new visit and the
   scroll position of each entry can be put back (browsers disagree on doing that themselves). */
var routes = [];
function route(re, fn, opts) { routes.push({ re: re, fn: fn, parent: opts && opts.parent ? opts.parent : null }); }
var nav = { type: 'load', restoring: false };
var NAV_KEY = 'pmref.nav';
var navMem = (function () { try { var s = JSON.parse(sessionStorage.getItem(NAV_KEY)); if (s && typeof s === 'object') return s; } catch (e) {} return {}; })();
var seq = +navMem.seq || 0, positions = (navMem.pos && typeof navMem.pos === 'object') ? navMem.pos : {}, hashScroll = {};
var stack = [], sp = -1, curIdx = null, curHash = null;
var pendingReplace = false, pendingTab = false, searching = false, leaveFns = [];
var kept = null; // { idx, node, title, resume, drop }: the round or result page that belongs to one history entry
var TAB_ROOT = { ref: '#/', must: '#/must', prac: '#/practice' };
var tabLast = { ref: '#/', must: '#/must', prac: '#/practice' };

function manualScroll() { try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {} }
function normHash() { var x = location.hash || '#/'; return x === '#' ? '#/' : x; }
function pageY() { return Math.round(window.pageYOffset || document.documentElement.scrollTop || 0); }
function isPlaying() { return document.body.classList.contains('playing'); }
function tabOf(hash) { return hash.indexOf('#/must') === 0 ? 'must' : hash.indexOf('#/practice') === 0 ? 'prac' : 'ref'; }
function stamp() {
  var st = null; try { st = history.state; } catch (e) {}
  if (st && typeof st.pmi === 'number') { if (st.pmi > seq) seq = st.pmi; return { idx: st.pmi, fresh: false }; }
  seq++;
  try { history.replaceState({ pmi: seq }, ''); } catch (e2) {}
  manualScroll();
  return { idx: seq, fresh: true };
}
function saveScroll() {
  if (curIdx == null || searching || isPlaying()) return;
  var y = pageY(); positions[curIdx] = y; hashScroll[curHash] = y;
}
var scrollQueued = false;
window.addEventListener('scroll', function () {
  if (scrollQueued) return; scrollQueued = true;
  (window.requestAnimationFrame || window.setTimeout)(function () { scrollQueued = false; saveScroll(); });
}, { passive: true });
function persistNav() {
  try {
    var keys = Object.keys(positions).map(Number).sort(function (a, b) { return a - b; }).slice(-80), pos = {};
    keys.forEach(function (k) { pos[k] = positions[k]; });
    sessionStorage.setItem(NAV_KEY, JSON.stringify({ seq: seq, pos: pos }));
  } catch (e) {}
}
window.addEventListener('pagehide', function () { saveScroll(); persistNav(); });
document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') { saveScroll(); persistNav(); } });

function onLeave(fn) { leaveFns.push(fn); }
function runLeave(type) { var fns = leaveFns; leaveFns = []; for (var i = 0; i < fns.length; i++) { try { fns[i](type); } catch (e) {} } }
/* keep(o) ties a paused round or a result page to the history entry now showing, so that coming
   back to that entry shows it again. Only one is kept; the previous one is dropped for good. */
function keep(o) {
  if (kept && kept !== o && kept.drop) { try { kept.drop(); } catch (e) {} }
  kept = o || null;
  if (kept) kept.idx = curIdx;
}
function findRoute(hash) {
  for (var i = 0; i < routes.length; i++) { var m = hash.match(routes[i].re); if (m) return { r: routes[i], args: m.slice(1) }; }
  return null;
}
function replaceTo(hash) {
  if (hash === normHash()) { rerender(); return; }
  pendingReplace = true;
  try { location.replace(hash); } catch (e) { pendingReplace = false; location.hash = hash; }
}
/* Leave a finished or abandoned round: go back to the entry that shows `hash` if there is one,
   otherwise put `hash` in place of the round, so the round never lingers in the history. */
function backTo(hash) {
  if (hash === curHash && hash === normHash()) { rerender(); return; }
  for (var i = sp - 1; i >= 0; i--) if (stack[i].h === hash) { history.go(i - sp); return; }
  replaceTo(hash);
}
/* Quit a round: return to the screen you came from; with no history behind it, show `fallback`. */
function leave(fallback) { if (sp > 0) history.back(); else replaceTo(fallback || '#/'); }
function onHashChange() {
  var hash = normHash(), e = stamp(), type = e.fresh ? 'push' : 'pop', prev = sp, dir = 0, at = -1, i;
  if (pendingReplace) type = 'replace';
  else if (pendingTab && e.fresh) type = 'tab';
  pendingReplace = false; pendingTab = false;
  if (type === 'pop') {
    for (i = 0; i < stack.length; i++) if (stack[i].i === e.idx) { at = i; break; }
    if (at >= 0) { sp = at; dir = at < prev ? -1 : 1; } else { stack = [{ i: e.idx, h: hash }]; sp = 0; dir = -1; }
  } else if (type === 'replace') {
    if (sp < 0) sp = 0;
    stack[sp] = { i: e.idx, h: hash };
  } else { stack = stack.slice(0, sp + 1); stack.push({ i: e.idx, h: hash }); sp = stack.length - 1; }
  go(type, e.idx, dir);
}
function errorPage(err) {
  return h('div.pg', [h('h1', 'Something went wrong'), h('p', 'This screen hit an error while loading. Going home and trying again usually fixes it.'), h('p.small.muted', String(err && err.message || err)), h('a.btn.primary', { href: '#/' }, 'Home')]);
}
function go(type, idx, dir, keepSearch) {
  var hash = normHash(), f = findRoute(hash), saved, res, again = null;
  if (!f) { replaceTo('#/'); return; }
  if (f.r.parent && (type === 'pop' || type === 'load' || type === 'restore')) {
    if (kept && kept.idx === idx && type !== 'load') again = kept;
    else {
      if (type === 'pop' && dir < 0 && sp > 0) { history.back(); return; }
      if (type === 'pop' && dir > 0) { if (sp < stack.length - 1) history.forward(); else history.back(); return; }
      replaceTo(f.r.parent.apply(null, f.args) || '#/'); return;
    }
  }
  if (type !== 'same' && type !== 'restore') saveScroll();
  runLeave(type);
  saved = (type === 'pop' || type === 'load' || type === 'restore') ? positions[idx] : (type === 'tab' ? hashScroll[hash] : 0);
  curIdx = idx; curHash = hash; searching = false;
  nav.type = type; nav.restoring = !!(saved && saved > 0);
  document.body.classList.remove('nav-open');
  if (!keepSearch) closeSearch();
  if (again) {
    mount(again.node, again.title);
    if (again.resume) { kept = null; again.resume(); } // a paused round is live again; a result page stays kept
  } else {
    if (f.r.parent) keep(null); // a fresh round replaces whatever was kept
    try { res = f.r.fn.apply(null, f.args); }
    catch (err) {
      if (window.console) console.error(err);
      runLeave(); nav.restoring = false;
      mount(errorPage(err), 'Error');
    }
  }
  if (res === false) { replaceTo('#/'); return; }
  markActive(hash);
  if (!f.r.parent) tabLast[tabOf(hash)] = hash;
  updateBack();
  if (nav.restoring) window.scrollTo(0, saved); else if (res !== 'noscroll') window.scrollTo(0, 0);
}
function rerender() { go('same', curIdx, 0); }
function mount(node, title) { clear(view); view.appendChild(node); setTitle(title); }
function boot() {
  if (!location.hash) { try { history.replaceState(history.state, '', '#/'); } catch (e) {} }
  manualScroll();
  var e = stamp();
  stack = [{ i: e.idx, h: normHash() }]; sp = 0;
  go('load', e.idx, 0);
}

/* Where "up" leads from a screen (used by the header back button when there is nothing to go back to). */
function parentOf(hash) {
  var m;
  if ((m = hash.match(/^#\/(num|lin|log)\/([a-z0-9-]+)(?:\/f\/[a-z0-9-]+)?$/))) { var s = sectionOf(m[1], m[2]); return s ? '#/sec/' + m[1] + '/' + s.id : '#/'; }
  if (/^#\/sec\//.test(hash) || /^#\/formulas/.test(hash) || /^#\/map(\/|$)/.test(hash) || hash === '#/about') return '#/';
  if ((m = hash.match(/^#\/must\/(quiz|cards)\/([A-Z])$/))) return '#/must/g/' + m[2];
  if (/^#\/must\/.+/.test(hash)) return '#/must';
  if ((m = hash.match(/^#\/practice\/(drill|grid)\/([a-z0-9-]+)\/play$/))) return '#/practice/' + m[1] + '/' + m[2];
  if (/^#\/practice\/.+/.test(hash)) return '#/practice';
  return null;
}
function updateBack() { if (hback) hback.classList.toggle('hidden', !parentOf(curHash || '#/')); }
if (hback) hback.addEventListener('click', function () {
  if (searching) { endSearch(); return; }
  if (sp > 0) history.back(); else { var p = parentOf(curHash || '#/'); if (p) location.hash = p; }
});

/* ---------- side navigation (built from the sections index) ---------- */
function buildNav() {
  var navEl = clear(document.getElementById('side'));
  navEl.appendChild(h('div.side-top', [h('b', 'Philomath'), h('button.hbtn', { type: 'button', 'aria-label': 'Close menu', on: { click: closeNav } }, '\u2715')]));
  navEl.appendChild(h('a.top', { href: '#/' }, 'Home'));
  navEl.appendChild(h('a.top', { href: '#/must' }, '\u2713 Must-knows'));
  navEl.appendChild(h('a.top', { href: '#/practice' }, '\u25B6 Practice'));
  navEl.appendChild(h('a.top', { href: '#/formulas' }, '\u2605 Formula sheet'));
  var realm = '';
  SECTIONS.forEach(function (s) {
    if (s.realm !== realm) { realm = s.realm; navEl.appendChild(h('div.realm-h', REALMS[realm].label)); }
    var d = h('details', [h('summary', s.id + ' \u00b7 ' + s.title), h('a.sec-all', { href: '#/sec/' + s.realm + '/' + s.id }, 'Section overview \u2192')]);
    s.pages.forEach(function (p) { d.appendChild(h('a', { href: '#/' + s.realm + '/' + p.id }, p.title)); });
    navEl.appendChild(d);
  });
  navEl.appendChild(h('div.side-foot', [h('div', 'Theme'), themeSeg(), h('div', { style: 'margin-top:8px' }, [h('a', { href: '#/about', style: 'padding:0;display:inline' }, 'About, install & settings')])]));
  refreshThemeSeg();
}
function closeNav() { document.body.classList.remove('nav-open'); }
function markActive(hash) {
  var links = document.querySelectorAll('nav#side a'), openDetails = null, any = false, i, a, on;
  var here = hash.replace(/^(#\/(?:num|lin|log)\/[a-z0-9-]+)\/f\/[a-z0-9-]+$/, '$1'); // a lesson opened from the map is still that lesson
  for (i = 0; i < links.length; i++) {
    a = links[i]; on = a.getAttribute('href') === here;
    a.classList.toggle('active', on);
    if (on) { any = true; openDetails = a.parentNode.tagName === 'DETAILS' ? a.parentNode : null; }
  }
  if (!any) { // deeper screens light up the area they belong to
    var area = hash.indexOf('#/formulas') === 0 ? '#/formulas' : hash.indexOf('#/map') === 0 ? '#/map' : hash.indexOf('#/must') === 0 ? '#/must' : hash.indexOf('#/practice') === 0 ? '#/practice' : null;
    if (area) for (i = 0; i < links.length; i++) if (links[i].getAttribute('href') === area) links[i].classList.add('active');
  }
  var ds = document.querySelectorAll('nav#side details');
  for (i = 0; i < ds.length; i++) ds[i].open = ds[i] === openDetails;
  var tab = tabOf(hash), tabs = document.querySelectorAll('#tabbar a');
  for (i = 0; i < tabs.length; i++) tabs[i].classList.toggle('active', tabs[i].getAttribute('data-tab') === tab);
}

/* ---------- search ---------- */
var searchers = [];
function openSearch() { document.body.classList.add('search-open'); try { qbox.focus(); } catch (e) {} }
function closeSearch() {
  document.body.classList.remove('search-open');
  if (qbox.value) qbox.value = '';
  if (document.activeElement === qbox) qbox.blur();
}
function endSearch() { var was = searching; closeSearch(); if (was) go('restore', curIdx, 0); }
function hit(href, title, sub) { return h('a.rhit', { href: href }, [h('b', title), h('small', sub)]); }
function runSearch() {
  var q = qbox.value.trim().toLowerCase();
  if (!q) { if (searching) go('restore', curIdx, 0, true); return; } // box emptied: show the page again, keep the box open
  if (!searching) { saveScroll(); runLeave(); searching = true; }
  var pg = h('div.pg', [h('h1', 'Search')]);
  var n = 0, i, e;
  for (i = 0; i < INDEX.length && n < 40; i++) {
    e = INDEX[i];
    if (e.t === 'p') {
      if ((e.title + ' ' + e.kw + ' ' + e.section).toLowerCase().indexOf(q) >= 0) { pg.appendChild(hit('#/' + e.realm + '/' + e.id, e.title, e.rlabel + ' \u00b7 ' + e.section)); n++; }
    } else if ((e.name + ' ' + e.formula + ' ' + e.use).toLowerCase().indexOf(q) >= 0) { pg.appendChild(hit('#/formulas/' + e.slug, e.name, e.formula)); n++; }
  }
  for (i = 0; i < searchers.length && n < 60; i++) {
    var extra = searchers[i](q) || [];
    for (var j = 0; j < extra.length && n < 60; j++) { pg.appendChild(hit(extra[j].href, extra[j].title, extra[j].sub)); n++; }
  }
  if (!n) pg.appendChild(h('div.none', 'Nothing matches \u201c' + qbox.value.trim() + '\u201d.'));
  mount(pg, 'Search');
  window.scrollTo(0, 0);
}
qbox.addEventListener('input', runSearch);
qbox.addEventListener('keydown', function (ev) {
  if (ev.key === 'Escape') { endSearch(); }
  else if (ev.key === 'Enter') { var first = view.querySelector('.rhit'); if (searching && first) { ev.preventDefault(); first.click(); } }
});
document.getElementById('sbtn').addEventListener('click', openSearch);
document.getElementById('qclear').addEventListener('click', endSearch);
document.getElementById('burger').addEventListener('click', function () { document.body.classList.toggle('nav-open'); });
var backdrop = document.getElementById('backdrop');
backdrop.addEventListener('click', closeNav);
backdrop.addEventListener('touchmove', function (ev) { if (ev.cancelable) ev.preventDefault(); }, { passive: false });
document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && document.body.classList.contains('nav-open')) closeNav(); });
document.addEventListener('touchstart', function () {}, { passive: true }); // lets :active pressed styles show on iOS

/* Bottom tabs behave like an app's: a tab returns to where you last were in it; tapping the tab you
   are already in goes to its first screen. */
var tabbar = document.getElementById('tabbar');
if (tabbar) tabbar.addEventListener('click', function (ev) {
  var a = ev.target.closest ? ev.target.closest('a[data-tab]') : null; if (!a) return;
  ev.preventDefault();
  var tab = a.getAttribute('data-tab'), here = tabOf(curHash || '#/');
  var target = (here === tab && !searching) ? TAB_ROOT[tab] : (tabLast[tab] || TAB_ROOT[tab]);
  if (target === normHash()) { if (searching) endSearch(); else rerender(); return; }
  pendingTab = here !== tab;
  location.hash = target;
});
/* Links: data-back links leave a round without stacking history; a link to the screen already
   showing (for example from search results) still has to re-render. */
document.addEventListener('click', function (ev) {
  if (ev.defaultPrevented || ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey) return;
  var a = ev.target.closest ? ev.target.closest('a[href^="#/"]') : null; if (!a) return;
  var href = a.getAttribute('href');
  if (a.hasAttribute('data-back')) { ev.preventDefault(); backTo(href); return; }
  if (href === normHash()) { ev.preventDefault(); rerender(); }
});

/* ---------- views: home ---------- */
var ext = {}; // hooks filled in by practice.js, play.js and map.js: homeMust(), homePractice(), homeMap(), related(), counts(), aboutPrefs(), sheetMap(), pageMap()
function featCard(href, icon, title, sub) {
  return h('a.card.feat', { href: href }, [h('span.big', icon), h('b', title), h('span', sub)]);
}
route(/^#\/$/, function () {
  var c = ext.counts ? ext.counts() : {};
  var pg = h('div.pg', [
    h('h1', 'Philomath Reference'),
    h('div.muted', pageCount + ' pages \u00b7 ' + formulaCount + ' formulas' + (c.must ? ' \u00b7 ' + c.must + ' must-knows' : '') + (c.questions ? ' \u00b7 ' + c.questions + ' practice questions' : '')),
    h('button.hsearch', { type: 'button', on: { click: openSearch } }, ['\uD83D\uDD0D', h('span', 'Search pages, formulas & must-knows')])
  ]);
  var feats = h('div.cards.feats');
  feats.appendChild(featCard('#/must', '\u2713', 'Must-knows', ext.homeMust ? ext.homeMust() : 'The facts and rules to have cold on test day'));
  feats.appendChild(featCard('#/practice', '\u25B6', 'Practice', ext.homePractice ? ext.homePractice() : 'Speed drills and GMAT-style question sets'));
  feats.appendChild(featCard('#/formulas', '\u2605', 'Formula sheet', 'Every formula, what it is for, and where it lives'));
  if (ext.homeMap) feats.appendChild(featCard('#/map', '\u25C8', 'Formula map', ext.homeMap()));
  pg.appendChild(feats);
  var recent = (Array.isArray(store.recent) ? store.recent : []).filter(function (k) { var m = k.match(/^(num|lin|log)\/([a-z0-9-]+)$/); return m && document.getElementById('tpl-' + m[1] + '-' + m[2]); });
  if (recent.length || store.lastPlay) {
    pg.appendChild(h('div.fsec', 'Jump back in'));
    var chips = h('div.chips');
    if (store.lastPlay && store.lastPlay.href) chips.appendChild(h('a.chip.on', { href: store.lastPlay.href }, '\u25B6 ' + store.lastPlay.title));
    recent.forEach(function (k) { var m = k.split('/'); chips.appendChild(h('a.chip', { href: '#/' + k }, titleOf(m[0], m[1]))); });
    pg.appendChild(chips);
  }
  var realm = '', cards = null;
  SECTIONS.forEach(function (s) {
    if (s.realm !== realm) { realm = s.realm; pg.appendChild(h('div.fsec', REALMS[realm].label)); cards = h('div.cards'); pg.appendChild(cards); }
    cards.appendChild(h('a.card', { href: '#/sec/' + s.realm + '/' + s.id }, [h('b', s.id + ' \u00b7 ' + s.title), h('span', s.pages.length + ' pages')]));
  });
  mount(pg, '');
});

/* ---------- views: section overview ---------- */
route(/^#\/sec\/(num|lin|log)\/([^/]+)$/, function (realm, id) {
  var s = sectionById[realm + '/' + decodeURIComponent(id)];
  if (!s) return false;
  var pg = h('div.pg.' + REALMS[realm].cls, [h('div.crumb', [h('a', { href: '#/' }, 'Home'), ' \u00b7 ' + s.rlabel]), h('h1', s.id + ' \u00b7 ' + s.title)]);
  if (s.intro) pg.appendChild(h('p.intro', s.intro));
  pg.appendChild(h('div.fsec', s.pages.length + ' page' + (s.pages.length === 1 ? '' : 's') + ' in this section'));
  var cards = h('div.cards');
  s.pages.forEach(function (p, j) {
    cards.appendChild(h('a.card', { href: '#/' + realm + '/' + p.id }, [h('b', (j + 1) + '. ' + p.title), p.kw ? h('small', p.kw) : null]));
  });
  pg.appendChild(cards);
  if (ext.related) { var r = ext.related(realm, s, null); if (r) pg.appendChild(r); }
  mount(pg, s.id + ' \u00b7 ' + s.title);
});

/* ---------- views: content page (templates exported from the app) ---------- */
/* A lesson opened from the formula map carries the formula in its address (#/num/<page>/f/<formula>)
   and shows that formula in a box at the top, with the way back to the map. */
function pinned(realm, id, slug) {
  var t = document.getElementById('tpl-formulas'), row = t && t.content ? t.content.querySelector('#f-' + slug) : null;
  var loc = row ? row.querySelector('.floc') : null;
  if (!loc || loc.getAttribute('href') !== '#/' + realm + '/' + id) return null;
  function part(sel) { var e = row.querySelector(sel); return e ? e.textContent : ''; }
  return h('div.fpin', [
    h('div.fpin-h', 'From the formula map'),
    h('b', part('.fname')), h('div.fform', part('.fform')), h('div.fuse', part('.fuse')),
    h('button.btn.sm', { type: 'button', on: { click: function () {
      for (var i = sp - 1; i >= 0; i--) if (/^#\/map(\/|$)/.test(stack[i].h)) { history.go(i - sp); return; }
      location.hash = '#/map/f/' + slug;
    } } }, '\u2039 Back to the map')
  ]);
}
route(/^#\/(num|lin|log)\/([a-z0-9-]+)(?:\/f\/([a-z0-9-]+))?$/, function (realm, id, slug) {
  var t = document.getElementById('tpl-' + realm + '-' + id);
  if (!t) return false;
  clear(view);
  view.appendChild(t.content.cloneNode(true));
  var pg = view.firstElementChild;
  var s = sectionOf(realm, id);
  if (pg) {
    var h1 = pg.querySelector('h1'), at = h1 ? h1.nextSibling : pg.firstChild;
    var top = slug ? pinned(realm, id, slug) : null;
    if (!top && ext.pageMap) top = ext.pageMap(realm, id);
    if (top) pg.insertBefore(top, at);
  }
  if (pg && s) {
    var idx = -1;
    for (var i = 0; i < s.pages.length; i++) if (s.pages[i].id === id) idx = i;
    var pager = h('div.pager');
    if (idx > 0) pager.appendChild(h('a.pbtn.prev', { href: '#/' + realm + '/' + s.pages[idx - 1].id }, [h('small', '\u2190 Previous'), h('b', s.pages[idx - 1].title)]));
    else pager.appendChild(h('a.pbtn.prev', { href: '#/sec/' + realm + '/' + s.id }, [h('small', '\u2190 Section'), h('b', s.id + ' \u00b7 ' + s.title)]));
    if (idx >= 0 && idx < s.pages.length - 1) pager.appendChild(h('a.pbtn.next', { href: '#/' + realm + '/' + s.pages[idx + 1].id }, [h('small', 'Next \u2192'), h('b', s.pages[idx + 1].title)]));
    else pager.appendChild(h('a.pbtn.next', { href: '#/sec/' + realm + '/' + s.id }, [h('small', 'Done \u2192'), h('b', 'Back to ' + s.id + ' \u00b7 ' + s.title)]));
    pg.appendChild(pager);
  }
  if (ext.related && pg) { var r = ext.related(realm, s, id); if (r) pg.appendChild(r); }
  setTitle(titleOf(realm, id));
  remember(realm + '/' + id);
});
function remember(key) {
  var list = Array.isArray(store.recent) ? store.recent.filter(function (k) { return k !== key; }) : [];
  list.unshift(key); store.recent = list.slice(0, 6); save();
}

/* ---------- views: formula sheet ---------- */
route(/^#\/formulas(?:\/([a-z0-9-]+))?$/, function (slug) {
  var t = document.getElementById('tpl-formulas');
  clear(view);
  view.appendChild(t.content.cloneNode(true));
  var pg = view.firstElementChild;
  var secs = pg.querySelectorAll('.fsec');
  var chips = h('div.chips');
  for (var i = 0; i < secs.length; i++) {
    (function (sec) {
      var letter = sec.textContent.trim().charAt(0);
      sec.id = 'fs-' + letter;
      chips.appendChild(h('button.chip', { type: 'button', title: sec.textContent, on: { click: function () { sec.scrollIntoView({ block: 'start', behavior: 'smooth' }); } } }, letter));
    })(secs[i]);
  }
  var intro = pg.querySelector('h1').nextElementSibling;
  if (intro && intro.nextSibling) pg.insertBefore(chips, intro.nextSibling); else pg.appendChild(chips);
  if (ext.sheetMap) { var mapBtn = ext.sheetMap(pg); if (mapBtn) pg.insertBefore(mapBtn, chips); }
  setTitle('Formula sheet');
  if (slug) {
    var row = document.getElementById('f-' + slug);
    if (row) {
      if (!nav.restoring) setTimeout(function () { row.scrollIntoView({ block: 'center' }); }, 0);
      row.classList.add('flash');
      setTimeout(function () { row.classList.remove('flash'); }, 1700);
      return 'noscroll';
    }
  }
});

/* ---------- views: about / settings / progress ---------- */
route(/^#\/about$/, function () {
  var pg = h('div.pg', [h('div.crumb', [h('a', { href: '#/' }, 'Home')]), h('h1', 'About & settings')]);
  pg.appendChild(h('p', 'Philomath Reference is a single-page study site for the GMAT: ' + pageCount + ' reference pages exported from the Philomath app, a formula sheet, a must-know list you can test yourself on, and practice drills and question sets.'));
  pg.appendChild(h('div.fsec', 'Install on your phone'));
  var ib = ext.installButton ? ext.installButton() : null; if (ib) pg.appendChild(ib);
  pg.appendChild(h('p', 'iPhone: open this site in Safari, tap Share, then \u201cAdd to Home Screen\u201d. Android: open in Chrome, tap the menu, then \u201cAdd to Home screen\u201d or \u201cInstall app\u201d. Once it has loaded one time it keeps working without a connection.'));
  pg.appendChild(h('div.fsec', 'Theme'));
  pg.appendChild(themeSeg());
  var kp = ext.aboutPrefs ? ext.aboutPrefs() : null;
  if (kp) { pg.appendChild(h('div.fsec', 'Keypad')); pg.appendChild(kp); }
  pg.appendChild(h('div.fsec', 'Progress'));
  var info = ext.progressSummary ? ext.progressSummary() : 'Progress is saved on this device only.';
  pg.appendChild(h('p', info));
  pg.appendChild(h('button.btn', { type: 'button', on: { click: function () {
    if (!window.confirm('Reset all practice and must-know progress on this device?')) return;
    var theme = store.theme, keypad = store.keypad; for (var k in store) if (store.hasOwnProperty(k)) delete store[k];
    if (theme) store.theme = theme; if (keypad) store.keypad = keypad; save(); toast('Progress reset'); rerender();
  } } }, 'Reset progress'));
  pg.appendChild(h('p.small.muted', { style: 'margin-top:22px' }, 'Version ' + APP_VERSION));
  mount(pg, 'About');
  refreshThemeSeg();
});

/* ---------- boot ---------- */
window.PM = {
  h: h, append: append, clear: clear, route: route, render: rerender, view: view, mount: mount,
  store: store, save: save, bucket: bucket, SECTIONS: SECTIONS, INDEX: INDEX, REALMS: REALMS,
  sectionOf: sectionOf, sectionById: sectionById, titleOf: titleOf, setTitle: setTitle, toast: toast,
  shuffle: shuffle, rint: rint, pick: pick, stars: stars, searchers: searchers, ext: ext,
  nav: nav, onLeave: onLeave, keep: keep, backTo: backTo, replaceTo: replaceTo, leave: leave, version: APP_VERSION,
  counts: { pages: pageCount, formulas: formulaCount }
};
applyTheme();
buildNav();
window.addEventListener('hashchange', onHashChange);
/* A page saved by an older release does not list play.js. Fetch what is missing before the first
   screen is drawn, so everything works until the current page arrives. */
function addScript(name, done) {
  var s = document.createElement('script');
  s.src = 'assets/' + name + '?v=' + APP_VERSION;
  s.onload = s.onerror = function () { s.onload = s.onerror = null; done(); };
  document.head.appendChild(s);
}
function start() {
  if (window.PM.play) boot();
  else addScript('play.js', function () { addScript('practice.js', boot); });
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

/* ---------- updates, offline, install ---------- */
function verNum(v) { var m = /^(\d+)-(\d+)-(\d+)\.(\d+)$/.exec(v || ''); return m ? ((+m[1] * 10000 + +m[2] * 100 + +m[3]) * 1000 + +m[4]) : 0; }
function showUpdateBar() {
  if (document.getElementById('updbar')) return;
  var bar = h('div.updbar', { id: 'updbar' }, ['A new version is ready.', h('button', { type: 'button', on: { click: function () { location.reload(); } } }, 'Reload')]);
  document.body.appendChild(bar);
}
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  // The worker says which version it serves; the bar appears only when this page is older than that.
  navigator.serviceWorker.addEventListener('message', function (ev) {
    var d = ev.data || {};
    if (d.type === 'pm-version' && verNum(d.v) > verNum(APP_VERSION)) showUpdateBar();
  });
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').then(function (reg) {
      function ask(w) { try { if (w) w.postMessage({ type: 'pm-version?' }); } catch (e) {} }
      ask(reg.active);
      var lastCheck = Date.now();
      document.addEventListener('visibilitychange', function () { // a home-screen app can stay open for days
        if (document.visibilityState !== 'visible' || Date.now() - lastCheck < 10 * 60 * 1000) return;
        lastCheck = Date.now();
        try { reg.update(); } catch (e) {}
        ask(reg.active);
      });
    }).catch(function () {});
  });
}
function netState() { document.body.classList.toggle('offline', navigator.onLine === false); }
window.addEventListener('online', netState); window.addEventListener('offline', netState); netState();
var installEvent = null;
window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); installEvent = e; });
ext.installButton = function () {
  if (!installEvent) return null;
  return h('button.btn.primary', { type: 'button', on: { click: function () { var ev = installEvent; installEvent = null; ev.prompt(); } } }, 'Install app');
};
})();
