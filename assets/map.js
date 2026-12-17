/* Philomath Reference — formula map.
   One large sheet that holds every formula on the formula sheet, grouped into coloured areas
   (mapdata.js says which formula goes where and what it connects to). You move around it like a
   map: drag in any direction, pinch or use the buttons to zoom, tap an area name to open that
   area, tap a formula to open the lesson that teaches it.

   Moving is the browser's own two-way scrolling, so it has the phone's normal momentum. Zoom is a
   scale on the sheet: a wrapper is resized to match so the scroll range stays right, and the point
   under the fingers (or the pointer) is kept in place by adjusting the scroll position. The sheet
   is laid out at 100% and only scaled after that, which is what keeps zooming cheap.

   The areas form one chain (mapdata.js "order") in which neighbours are related. The chain is cut
   into columns, as many as suit the shape of the screen, and every other column runs upward, so
   the chain snakes and neighbours in it always touch. A place on the map is remembered as an area
   plus a position inside it, which stays true when the number of columns changes.
   Everything is plain ES5 so it runs in older phone browsers. */
(function () {
'use strict';
var P = window.PM, M = window.FMAP;
if (!P || !P.route || !M || !M.regions || !M.order) return;
var h = P.h, ext = P.ext;

var PADX = 12, PADT = 12;           // room around the sheet inside the scrolling area, in screen px (see .fm-size)
var GAP = 26;                        // space between areas, in sheet px (see .fm-region)
var FAR = 0.42;                      // below this scale the cards give way to the area names
var MAX = 1.9;
var VIEW_KEY = 'pmref.map';
var ICON = {
  plus: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14"/></svg>',
  whole: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="7" height="9" rx="1.5"/><rect x="13" y="4" width="7" height="5" rx="1.5"/><rect x="13" y="11" width="7" height="9" rx="1.5"/><rect x="4" y="15" width="7" height="5" rx="1.5"/></svg>'
};
var raf = window.requestAnimationFrame ? function (f) { return window.requestAnimationFrame(f); } : function (f) { return setTimeout(function () { f(Date.now()); }, 16); };
var caf = window.cancelAnimationFrame ? function (i) { window.cancelAnimationFrame(i); } : clearTimeout;
var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
function txt(e) { return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function closest(e, sel) { return e && e.closest ? e.closest(sel) : null; }

/* ---------- what goes where ---------- */
var R = {}, ORDER = [], F = null, PAGES = {}, LINKS = {}, TOTAL = 0;
M.regions.forEach(function (r) { R[r.id] = r; r.label = r.short.replace(/\u00AD/g, ''); }); // short carries soft hyphens for the narrow blocks of the whole map
M.order.forEach(function (id) { if (R[id]) ORDER.push(R[id]); });
function join(a, b) { var o = LINKS[a] || (LINKS[a] = {}); o[b] = (o[b] || 0) + 1; }
/* The formula sheet is the one source for names, formulas and lessons; the map only places them. */
function index() {
  if (F) return F;
  F = {};
  var t = document.getElementById('tpl-formulas'), rows = t && t.content ? t.content.querySelectorAll('.frow') : [], i, row, slug, a;
  for (i = 0; i < rows.length; i++) {
    row = rows[i]; slug = (row.id || '').replace(/^f-/, ''); if (!slug) continue;
    a = row.querySelector('.floc');
    F[slug] = { slug: slug, name: txt(row.querySelector('.fname')), formula: txt(row.querySelector('.fform')), page: a ? a.getAttribute('href') : '', r: null };
  }
  ORDER.forEach(function (r) {
    r.n = 0;
    r.groups.forEach(function (g) {
      g.f.forEach(function (s) {
        var f = F[s], m; if (!f || f.r) return;
        f.r = r; r.n++; TOTAL++;
        m = /^#\/((?:num|lin|log)\/[a-z0-9-]+)$/.exec(f.page);
        if (m) (PAGES[m[1]] || (PAGES[m[1]] = [])).push(s);
      });
    });
  });
  ORDER.forEach(function (r) { // every "see" link joins two areas, in both directions
    r.groups.forEach(function (g) { (g.see || []).forEach(function (l) { var t2 = F[l[0]]; if (!t2 || !t2.r || t2.r === r) return; join(r.id, t2.r.id); join(t2.r.id, r.id); }); });
  });
  return F;
}
function lessonHref(f) { return /^#\/(num|lin|log)\/[a-z0-9-]+$/.test(f.page) ? f.page + '/f/' + f.slug : '#/formulas/' + f.slug; }

/* ---------- the sheet ---------- */
var stage = null, scroller, sizer, world, bar, mini, miniIn, miniView, hintEl = null;
var chips = {}, regionEls = {}, cardEls = {}, bigEls = [], rects = null, rectList = [];
var W = 0, H = 0, cw = 0, ch = 0, regW = 464, N = 0, heights = null;
var s = 1, minS = 0.05, overS = 0.15, readS = 1, isFar = null, lastLab = '';
var live = false, view = null, nearView = null, lastSlug = null, curRegion = null;
var ringed = [], fly = null, syncQueued = false, pinch = null, pend = null, pinchQueued = false, drag = null, dragged = false, miniOn = false, moveT = 0, resizeT = 0;

function cardNode(f) {
  var a = h('a.fm-card' + (f.formula.length > 118 ? '.wide' : ''), { href: lessonHref(f), data: { f: f.slug }, draggable: 'false' }, [h('b', f.name), h('span', f.formula)]);
  cardEls[f.slug] = a;
  return a;
}
function regionNode(r) {
  var sec = h('section.fm-region', { style: '--h:' + r.hue, data: { r: r.id }, 'aria-label': r.title });
  var head = h('div.fm-rhead', [h('h2', r.title), h('p', r.blurb)]);
  var near = Object.keys(LINKS[r.id] || {}).sort(function (a, b) { return LINKS[r.id][b] - LINKS[r.id][a]; }).slice(0, 7);
  if (near.length) {
    var row = h('div.fm-near', [h('span', 'Connects to')]);
    near.forEach(function (id) { row.appendChild(h('button.fm-rc', { type: 'button', style: '--h:' + R[id].hue, data: { r: id } }, [h('i'), R[id].label])); });
    head.appendChild(row);
  }
  sec.appendChild(head);
  r.groups.forEach(function (g) {
    var cards = h('div.fm-cards');
    g.f.forEach(function (sl) { if (F[sl] && F[sl].r === r) cards.appendChild(cardNode(F[sl])); });
    var grp = h('div.fm-group', [h('h3', g.t), h('p.fm-note', g.n), cards]);
    var see = h('div.fm-see'), any = false;
    (g.see || []).forEach(function (l) {
      var t = F[l[0]]; if (!t || !t.r) return;
      any = true;
      see.appendChild(h('a.fm-jump', { href: '#/map/f/' + t.slug, style: '--h:' + t.r.hue, data: { f: t.slug }, draggable: 'false' }, [h('i'), h('span', [h('b', t.name), ' ' + l[1]])]));
    });
    if (any) grp.appendChild(see);
    sec.appendChild(grp);
  });
  var big = h('div.fm-big', { 'aria-hidden': 'true' }, [h('div', [h('b', r.short), h('small', r.n + ' formulas')])]);
  bigEls.push(big); sec.appendChild(big);
  regionEls[r.id] = sec;
  return sec;
}
function ctlButton(label, icon, fn) { return h('button', { type: 'button', 'aria-label': label, title: label, html: icon, on: { click: fn } }); }
function build() {
  index();
  world = h('div.fm-world');
  ORDER.forEach(function (r) { regionNode(r); });
  sizer = h('div.fm-size', [world]);
  scroller = h('div.fm-scroll', { tabindex: '0', 'aria-label': 'The map. Drag, scroll or use the arrow keys to move around it.' }, [sizer]);
  bar = h('nav.fm-bar', { 'aria-label': 'Areas of the map' });
  ORDER.forEach(function (r) { var b = h('button.fm-chip', { type: 'button', style: '--h:' + r.hue, data: { r: r.id } }, [h('i'), r.label]); chips[r.id] = b; bar.appendChild(b); });
  miniView = h('div.fm-mini-v');
  miniIn = h('div.fm-mini-in', [miniView]);
  mini = h('div.fm-mini', { 'aria-hidden': 'true' }, [miniIn]);
  var ctl = h('div.fm-ctl', [
    ctlButton('Zoom in', ICON.plus, function () { zoomBy(1.35); }),
    ctlButton('Zoom out', ICON.minus, function () { zoomBy(1 / 1.35); }),
    ctlButton('Whole map', ICON.whole, toggleOverview)
  ]);
  stage = h('div.fm-stage', { role: 'region', 'aria-label': 'Formula map' }, [scroller, bar, mini, ctl]);
  wire();
}

/* ---------- geometry ---------- */
/* Where an element sits on the sheet at 100%, whatever the zoom and scroll are right now. */
function rectOf(el) {
  var x = 0, y = 0, n = el;
  while (n && n !== world) { x += n.offsetLeft; y += n.offsetTop; n = n.offsetParent; }
  return { x: x, y: y, w: el.offsetWidth, h: el.offsetHeight };
}
function place() { // the stage fills the space the header, the side menu and the tab bar leave free
  var head = document.querySelector('header'), tab = document.getElementById('tabbar'), side = document.getElementById('side'), cs;
  var top = head ? Math.round(head.getBoundingClientRect().bottom) : 0, bottom = 0, left = 0;
  if (tab) { cs = window.getComputedStyle(tab); if (cs.display !== 'none') bottom = tab.offsetHeight; }
  if (side) { cs = window.getComputedStyle(side); if (cs.position !== 'fixed' && cs.display !== 'none') left = Math.round(side.getBoundingClientRect().right); }
  stage.style.top = Math.max(0, top) + 'px'; stage.style.bottom = bottom + 'px'; stage.style.left = Math.max(0, left) + 'px';
}
/* ---------- layout: the chain of areas cut into columns ---------- */
function measureRegions() { // every area is the same width, so its height does not depend on where it ends up
  var col = h('div.fm-col'), i;
  while (world.firstChild) world.removeChild(world.firstChild);
  world.appendChild(col);
  for (i = 0; i < ORDER.length; i++) col.appendChild(regionEls[ORDER[i].id]);
  heights = [];
  for (i = 0; i < ORDER.length; i++) heights.push(regionEls[ORDER[i].id].offsetHeight + GAP);
  regW = regionEls[ORDER[0].id].offsetWidth || regW;
}
function split(n) { // cut the chain into n runs whose heights are as even as they can be
  var m = heights.length, pre = [0], best = [], cut = [], k, i, j, v, runs = [], end = m;
  for (i = 0; i < m; i++) pre.push(pre[i] + heights[i]);
  for (k = 0; k <= n; k++) { best.push([]); cut.push([]); }
  for (i = 0; i <= m; i++) best[1][i] = pre[i] * pre[i];
  for (k = 2; k <= n; k++) for (i = k; i <= m; i++) {
    best[k][i] = Infinity;
    for (j = k - 1; j < i; j++) { v = best[k - 1][j] + (pre[i] - pre[j]) * (pre[i] - pre[j]); if (v < best[k][i]) { best[k][i] = v; cut[k][i] = j; } }
  }
  for (k = n; k >= 1; k--) { j = k === 1 ? 0 : cut[k][end]; runs.unshift([j, end]); end = j; }
  return runs;
}
function arrange(n) {
  if (!heights) measureRegions();
  var runs = split(clamp(n, 1, ORDER.length)), c, i, col, ids;
  while (world.firstChild) world.removeChild(world.firstChild);
  for (c = 0; c < runs.length; c++) {
    col = h('div.fm-col'); ids = [];
    for (i = runs[c][0]; i < runs[c][1]; i++) ids.push(ORDER[i].id);
    if (c % 2) ids.reverse(); // every other column runs upward: the chain snakes, so its neighbours touch
    for (i = 0; i < ids.length; i++) col.appendChild(regionEls[ids[i]]);
    world.appendChild(col);
  }
  N = runs.length; rects = null;
}
function stageSize() { cw = scroller.clientWidth; ch = scroller.clientHeight; }
/* How many columns: the number that lets the whole map show largest on this screen, but never so
   many that an area's name no longer fits its block when the map is zoomed all the way out. */
function chooseN() {
  if (!heights) measureRegions();
  var hi = Math.max(3, Math.min(12, Math.floor(cw / 58))), best = 3, bestS = -1, n, runs, i, j, sum, tall, sc;
  for (n = 3; n <= hi; n++) {
    runs = split(n); tall = 0;
    for (i = 0; i < runs.length; i++) { sum = 0; for (j = runs[i][0]; j < runs[i][1]; j++) sum += heights[j]; if (sum > tall) tall = sum; }
    sc = Math.min((cw - 2 * PADX) / (n * regW + (n - 1) * GAP), (ch - PADT - 14) / Math.max(1, tall - GAP));
    if (sc > bestS + 1e-6) { bestS = sc; best = n; }
  }
  return best;
}
function fit() {
  W = world.offsetWidth; H = world.offsetHeight;
  if (!W || !H || !cw || !ch) return;
  var fitW = (cw - 2 * PADX) / W, fitAll = Math.min(fitW, (ch - PADT - 14) / H);
  overS = Math.min(1, regW * fitAll >= 56 ? fitAll : Math.min(fitW, 0.22)); // the "whole map" zoom; on a phone it fills the width
  minS = Math.min(overS, fitAll);
  stage.classList.toggle('whole', overS <= fitAll + 1e-9);                  // the whole map fits: nothing left to scroll to
  readS = cw < 720 ? clamp((cw - 8) / regW, 0.6, 1) : 1;                    // one area fills a phone screen from side to side
}
function layoutInfo() {
  var i, r, e;
  rects = {}; rectList = [];
  for (i = 0; i < ORDER.length; i++) { r = rectOf(regionEls[ORDER[i].id]); r.id = ORDER[i].id; rects[r.id] = r; rectList.push(r); }
  while (miniIn.firstChild !== miniView) miniIn.removeChild(miniIn.firstChild);
  for (i = 0; i < rectList.length; i++) {
    r = rectList[i];
    e = h('i', { style: '--h:' + R[r.id].hue + ';left:' + (r.x / W * 100) + '%;top:' + (r.y / H * 100) + '%;width:' + (r.w / W * 100) + '%;height:' + ((r.h) / H * 100) + '%' });
    miniIn.insertBefore(e, miniView);
  }
  var mw = cw < 560 ? 52 : 92, mh = mw * H / W;
  if (mh > 150) { mw = mw * 150 / mh; mh = 150; }
  miniIn.style.width = Math.round(mw) + 'px'; miniIn.style.height = Math.round(mh) + 'px';
}
function nearest(c) { // the area under a sheet point, or the closest one
  var best = null, bd = Infinity, i, r, dx, dy, d;
  for (i = 0; i < rectList.length; i++) {
    r = rectList[i];
    dx = c.x < r.x ? r.x - c.x : c.x > r.x + r.w ? c.x - r.x - r.w : 0;
    dy = c.y < r.y ? r.y - c.y : c.y > r.y + r.h ? c.y - r.y - r.h : 0;
    d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = r; }
  }
  return best;
}
function labels() { // area names keep a readable size on screen however far out the map is
  var px = clamp(regW * s / 6.9, 10.5, 16), v = (Math.round(px / s * 10) / 10) + 'px', i;
  if (v === lastLab) return; lastLab = v;
  for (i = 0; i < bigEls.length; i++) bigEls[i].style.fontSize = v;
}
function setScale(v) {
  v = clamp(v, minS, MAX);
  if (v === s && isFar !== null && sizer.style.width) return;
  s = v;
  world.style.transform = 'scale(' + (Math.round(s * 100000) / 100000) + ')';
  sizer.style.width = Math.ceil(W * s) + 'px';
  sizer.style.height = Math.ceil(H * s) + 'px';
  var far = s < FAR;
  if (far !== isFar) { isFar = far; stage.classList.toggle('far', far); }
  if (far) labels();
}
/* origin(): where the sheet's top-left corner is, measured from the scrolling area's top-left. */
function origin() { return { x: sizer.offsetLeft + PADX - scroller.scrollLeft, y: sizer.offsetTop + PADT - scroller.scrollTop }; }
function worldAt(px, py) { var o = origin(); return { x: (px - o.x) / s, y: (py - o.y) / s }; }
function put(wx, wy, px, py) { // scroll until sheet point (wx, wy) sits at screen point (px, py); the browser clamps at the edges
  var o = origin();
  scroller.scrollLeft = scroller.scrollLeft + (o.x + wx * s) - px;
  scroller.scrollTop = scroller.scrollTop + (o.y + wy * s) - py;
}
function zoomAt(v, px, py) { var w = worldAt(px, py); setScale(v); put(w.x, w.y, px, py); changed(); }
function zoomBy(f) { var w = worldAt(cw / 2, ch / 2); glide(s * f, w.x, w.y, cw / 2, ch / 2, true, null, 180); }

/* ---------- keeping the surroundings in step ---------- */
function changed() {
  if (live && !stage.classList.contains('moving')) stage.classList.add('moving'); // the small map shows while you move
  clearTimeout(moveT); moveT = setTimeout(function () { if (stage) stage.classList.remove('moving'); }, 1600);
  if (syncQueued) return; syncQueued = true; raf(sync);
}
/* A place on the map: the zoom, an area, and where in that area the middle of the screen is. */
function anchorNow() {
  var c = worldAt(cw / 2, ch / 2), r = nearest(c);
  return r ? { s: s, r: r.id, fx: (c.x - r.x) / r.w, fy: (c.y - r.y) / r.h } : null;
}
function anchorPoint(a) { var r = a && rects ? rects[a.r] : null; return r ? { x: r.x + a.fx * r.w, y: r.y + a.fy * r.h } : null; }
function show(a) { var p = anchorPoint(a); if (!p) return false; setScale(a.s); put(p.x, p.y, cw / 2, ch / 2); return true; }
function sync() {
  syncQueued = false;
  if (!live || !W || !rects) return;
  var a = anchorNow(), best, b, o;
  if (!a) return;
  view = a;
  if (!isFar && !fly) nearView = a; // where you were reading; a glide passing through is not a place
  best = isFar ? null : a.r;
  if (best !== curRegion) {
    if (curRegion && chips[curRegion]) chips[curRegion].classList.remove('on');
    curRegion = best;
    b = best ? chips[best] : null;
    if (b) {
      b.classList.add('on');
      if (b.offsetLeft < bar.scrollLeft + 8) bar.scrollLeft = b.offsetLeft - 8;
      else if (b.offsetLeft + b.offsetWidth > bar.scrollLeft + bar.clientWidth - 8) bar.scrollLeft = b.offsetLeft + b.offsetWidth - bar.clientWidth + 8;
    }
  }
  o = origin();
  var x0 = clamp(-o.x / s, 0, W), y0 = clamp(-o.y / s, 0, H), x1 = clamp((cw - o.x) / s, 0, W), y1 = clamp((ch - o.y) / s, 0, H);
  miniView.style.left = (x0 / W * 100) + '%'; miniView.style.top = (y0 / H * 100) + '%';
  miniView.style.width = ((x1 - x0) / W * 100) + '%'; miniView.style.height = ((y1 - y0) / H * 100) + '%';
}
/* Places are remembered per history entry (the router numbers the entries), so Back, Forward and a
   reload return to exactly what that entry was showing, and separately as "the last place", which
   is where a new visit to #/map starts. Both survive a reload in sessionStorage. */
var views = {}, lastView = null, entry = null;
function okView(v) { return !!(v && R[v.r] && isFinite(v.s) && v.s > 0 && isFinite(v.fx) && isFinite(v.fy)); }
function plain(v) { return { s: +v.s, r: v.r, fx: +v.fx, fy: +v.fy }; }
(function () {
  try {
    var o = JSON.parse(sessionStorage.getItem(VIEW_KEY)), k;
    if (!o) return;
    if (okView(o.last)) lastView = plain(o.last);
    if (o.e) for (k in o.e) if (o.e.hasOwnProperty(k) && okView(o.e[k])) views[k] = plain(o.e[k]);
  } catch (e) {}
})();
function entryId() { try { var st = history.state; return st && typeof st.pmi === 'number' ? st.pmi : null; } catch (e) { return null; } }
function remember() {
  if (!live || !W || !rects || !scroller.clientWidth) return;
  var a = anchorNow(); if (!a) return;
  view = a; if (entry != null) views[entry] = a;
}
function persist() {
  try {
    var keys = Object.keys(views).map(Number).sort(function (a, b) { return a - b; }).slice(-24), e = {};
    keys.forEach(function (k) { e[k] = views[k]; });
    sessionStorage.setItem(VIEW_KEY, JSON.stringify({ last: view || lastView, e: e }));
  } catch (x) {}
}

/* ---------- moving to a place ---------- */
function stopFly() { if (fly) { caf(fly.id); fly = null; } }
/* glide(): end with sheet point (wx, wy) at screen point (px, py) at scale ts. */
function glide(ts, wx, wy, px, py, animate, done, ms) {
  stopFly();
  ts = clamp(ts, minS, MAX);
  if (!animate || (motionQuery && motionQuery.matches)) { setScale(ts); put(wx, wy, px, py); changed(); if (done) done(); return; }
  var from = worldAt(px, py), s0 = s, t0 = null, dur = ms || 340;
  fly = { id: 0 };
  function step(t) {
    if (!fly) return;
    if (t0 == null) t0 = t;
    var k = clamp((t - t0) / dur, 0, 1), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    setScale(s0 * Math.pow(ts / s0, e));
    put(from.x + (wx - from.x) * e, from.y + (wy - from.y) * e, px, py);
    changed();
    if (k < 1) fly.id = raf(step); else { fly = null; if (done) done(); }
  }
  fly.id = raf(step);
}
function unpulse(el) { clearTimeout(el._fmT); el.classList.remove('fm-pulse'); el.classList.remove('fm-pulse-soft'); }
function pulse(els, soft) {
  els.forEach(function (el) {
    unpulse(el);
    void el.offsetWidth; // restart the animation if it was already running
    el.classList.add(soft ? 'fm-pulse-soft' : 'fm-pulse');
    if (ringed.indexOf(el) < 0) ringed.push(el);
    el._fmT = setTimeout(function () { unpulse(el); var i = ringed.indexOf(el); if (i >= 0) ringed.splice(i, 1); }, 2100);
  });
}
function toRegion(id, animate) {
  var r = rects && rects[id]; if (!r) return false;
  closeHint();
  glide(readS, r.x + r.w / 2, r.y, cw / 2, 8, animate);
  return true;
}
function toCard(slug, animate) {
  var el = cardEls[slug]; if (!el) return false;
  var r = rectOf(el);
  glide(s < 0.6 ? readS : s, r.x + r.w / 2, r.y + r.h / 2, cw / 2, ch * 0.42, animate, function () { pulse([el]); });
  return true;
}
function toPage(key, animate) {
  var list = PAGES[key], els = [], r; if (!list || !list.length) return false;
  list.forEach(function (sl) { if (cardEls[sl]) els.push(cardEls[sl]); });
  if (!els.length) return false;
  r = rectOf(els[0]);
  glide(s < 0.6 ? readS : s, r.x + r.w / 2, r.y + r.h / 2, cw / 2, ch * 0.3, animate, function () { pulse(els); });
  return true;
}
function overview(animate) { glide(overS, W / 2, 0, cw / 2, PADT, animate); }
function toggleOverview() { // out to the whole map; pressed again there, back to where you were reading
  var p = isFar && Math.abs(s - overS) < 0.003 ? anchorPoint(nearView) : null;
  if (p) { glide(Math.max(nearView.s, readS * 0.7), p.x, p.y, cw / 2, ch / 2, true); return; }
  if (!isFar) { stopFly(); nearView = anchorNow(); }
  overview(true);
}

/* ---------- first-visit hint ---------- */
function hintMaybe() {
  if (hintEl || P.bucket('map').hint) return;
  hintEl = h('div.fm-hint', [
    h('span', 'Drag to move around. Pinch or use + and \u2212 to zoom. Tap an area to open it, then tap a formula to read its lesson.'),
    h('button', { type: 'button', on: { click: closeHint } }, 'Got it')
  ]);
  stage.appendChild(hintEl);
}
function closeHint() {
  if (!hintEl) return;
  if (hintEl.parentNode) hintEl.parentNode.removeChild(hintEl);
  hintEl = null;
  P.bucket('map').hint = 1; P.save();
}

/* ---------- input ---------- */
function dist(a, b) { var dx = a.clientX - b.clientX, dy = a.clientY - b.clientY; return Math.sqrt(dx * dx + dy * dy); }
function applyPinch() {
  pinchQueued = false;
  if (!pinch || !pend) return;
  setScale(pinch.s * pend.d / pinch.d);
  put(pinch.wx, pinch.wy, pend.x, pend.y);
  changed();
}
function dragMove(e) {
  if (!drag) return;
  var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.on) { if (dx * dx + dy * dy < 25) return; drag.on = true; stage.classList.add('drag'); }
  scroller.scrollLeft = drag.l - dx; scroller.scrollTop = drag.t - dy;
  if (e.cancelable) e.preventDefault();
}
function dragEnd() {
  if (drag && drag.on) { dragged = true; setTimeout(function () { dragged = false; }, 0); } // the click that ends a drag is not a tap
  drag = null; stage.classList.remove('drag');
  window.removeEventListener('pointermove', dragMove); window.removeEventListener('pointerup', dragEnd); window.removeEventListener('pointercancel', dragEnd);
}
function miniGo(e) {
  var r = miniIn.getBoundingClientRect(); if (!r.width || !r.height) return;
  stopFly();
  put((e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H, cw / 2, ch / 2);
  changed();
}
function wire() {
  scroller.addEventListener('scroll', changed, { passive: true });
  /* Two fingers zoom the map, wherever on the map screen they land (the chips and the buttons
     included). One finger is left to the browser, which scrolls with its usual momentum. */
  stage.addEventListener('touchstart', function (e) {
    if (scroller.contains(e.target)) stopFly(); // a finger on the sheet stops a glide where it is
    if (e.touches.length === 2 && !miniOn) {
      stopFly();
      var a = e.touches[0], b = e.touches[1], r = scroller.getBoundingClientRect();
      var w = worldAt((a.clientX + b.clientX) / 2 - r.left, (a.clientY + b.clientY) / 2 - r.top);
      pinch = { d: dist(a, b) || 1, s: s, wx: w.x, wy: w.y, l: r.left, t: r.top };
      pend = null;
      if (e.cancelable) e.preventDefault();
    } else { pinch = null; pend = null; } // one finger, or more than two: not a pinch
  }, { passive: false });
  stage.addEventListener('touchmove', function (e) {
    if (!pinch || e.touches.length !== 2) return;
    if (e.cancelable) e.preventDefault();
    var a = e.touches[0], b = e.touches[1];
    pend = { d: dist(a, b) || 1, x: (a.clientX + b.clientX) / 2 - pinch.l, y: (a.clientY + b.clientY) / 2 - pinch.t };
    if (!pinchQueued) { pinchQueued = true; raf(applyPinch); }
  }, { passive: false });
  function touchDone(e) { if (pinch && e.touches.length < 2) { applyPinch(); pinch = null; pend = null; } }
  stage.addEventListener('touchend', touchDone);
  stage.addEventListener('touchcancel', touchDone);
  /* A pinch must never zoom the whole page from here, wherever on the map screen the fingers land:
     the stage's touch-action says so, and Safari's own pinch events are cancelled as well. */
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (n) { stage.addEventListener(n, function (e) { e.preventDefault(); }); });
  /* Mouse: drag to move, Ctrl or Cmd with the wheel (a trackpad pinch) to zoom. */
  scroller.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    stopFly();
    drag = { x: e.clientX, y: e.clientY, l: scroller.scrollLeft, t: scroller.scrollTop, on: false };
    window.addEventListener('pointermove', dragMove); window.addEventListener('pointerup', dragEnd); window.addEventListener('pointercancel', dragEnd);
  });
  scroller.addEventListener('wheel', function (e) {
    stopFly();
    if (!(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    var r = scroller.getBoundingClientRect(), d = clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1), -40, 40);
    zoomAt(s * Math.exp(-d * 0.012), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  world.addEventListener('dragstart', function (e) { e.preventDefault(); });
  stage.addEventListener('click', function (e) { if (dragged) { dragged = false; e.preventDefault(); e.stopPropagation(); } }, true);
  stage.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var k = e.key;
    if (k === '+' || k === '=') { e.preventDefault(); zoomBy(1.35); }
    else if (k === '-' || k === '_') { e.preventDefault(); zoomBy(1 / 1.35); }
    else if (k === '0') { e.preventDefault(); toggleOverview(); }
    else stopFly();
  });
  world.addEventListener('click', function (e) {
    var a;
    if (isFar) { a = closest(e.target, '.fm-region'); if (a) { e.preventDefault(); toRegion(a.getAttribute('data-r'), true); } return; }
    a = closest(e.target, '.fm-jump'); if (a) { e.preventDefault(); toCard(a.getAttribute('data-f'), true); return; }
    a = closest(e.target, '.fm-rc'); if (a) { e.preventDefault(); toRegion(a.getAttribute('data-r'), true); return; }
    a = closest(e.target, '.fm-card'); if (a) lastSlug = a.getAttribute('data-f');
  });
  bar.addEventListener('click', function (e) { var b = closest(e.target, '.fm-chip'); if (b) toRegion(b.getAttribute('data-r'), true); });
  mini.addEventListener('pointerdown', function (e) { if (pinch) return; miniOn = true; try { mini.setPointerCapture(e.pointerId); } catch (x) {} miniGo(e); e.preventDefault(); });
  mini.addEventListener('pointermove', function (e) { if (miniOn) miniGo(e); });
  mini.addEventListener('pointerup', function () { miniOn = false; });
  mini.addEventListener('pointercancel', function () { miniOn = false; });
}
function refit() { // the screen changed shape: re-cut the columns if needed and stay on the same spot
  if (!live) return;
  var keepView = view, whole = isFar && Math.abs(s - overS) < 0.003, n; // whole: the whole map was showing, so show the whole map again
  stopFly(); place(); stageSize();
  n = chooseN();
  if (n !== N) arrange(n);
  fit();
  if (!rects) layoutInfo();
  isFar = null;
  if (whole || !keepView || !show(keepView)) overview(false);
  changed();
}
function onResize() { if (!live) return; place(); clearTimeout(resizeT); resizeT = setTimeout(refit, 80); }
function leave() {
  remember(); persist();
  live = false; stopFly(); pinch = null; pend = null;
  clearTimeout(resizeT); clearTimeout(moveT); stage.classList.remove('moving');
  ringed.forEach(unpulse); ringed = [];
  if (drag) dragEnd();
  document.documentElement.classList.remove('mapping'); document.body.classList.remove('mapping');
  window.removeEventListener('resize', onResize); window.removeEventListener('orientationchange', onResize);
}
window.addEventListener('pagehide', function () { if (live) { remember(); persist(); } });
document.addEventListener('visibilitychange', function () { if (live && document.visibilityState === 'hidden') { remember(); persist(); } });

/* ---------- the screen ----------
   #/map               the map, where you last left it (the whole map the first time)
   #/map/r/<area>      opened on one area
   #/map/f/<formula>   opened on one formula, which is ringed for a moment
   #/map/p/<page>      opened on the formulas of one lesson page, all ringed
   Coming back to a screen of the map (Back, Forward, a reload, closing the search) shows the place
   it was left at, whatever its address names. */
P.route(/^#\/map(?:\/(f|r|p)\/([a-z0-9-]+))?$/, function (kind, id) {
  if (!stage) build();
  P.mount(stage, 'Formula map');
  live = true;
  document.documentElement.classList.add('mapping'); document.body.classList.add('mapping');
  window.addEventListener('resize', onResize); window.addEventListener('orientationchange', onResize);
  P.onLeave(leave);
  place(); stageSize();
  var n = chooseN();
  if (n !== N) arrange(n);
  fit();
  if (!rects) layoutInfo();
  entry = entryId();
  var t = P.nav.type, own = entry != null ? views[entry] : null, last = view || lastView, done = false;
  isFar = null; curRegion = null; // the stage was put back on the page: apply the zoom state from scratch
  for (var c in chips) if (chips.hasOwnProperty(c)) chips[c].classList.remove('on');
  if (t !== 'same') { // 'same' is a tap on a link to the screen already showing: start it afresh
    if (own) { // this history entry has shown the map before
      done = show(own);
      if (done && lastSlug && cardEls[lastSlug] && !isFar) pulse([cardEls[lastSlug]], true); // the formula you went to read
    } else if (last && (t === 'tab' || !kind)) done = show(last); // back by the tab bar, or a plain visit: where the map last was
  }
  if (!done && kind === 'f') { setScale(readS); done = toCard(id, false); }
  if (!done && kind === 'r') { setScale(readS); done = toRegion(id, false); }
  if (!done && kind === 'p') { setScale(readS); done = toPage('num/' + id, false) || toPage('lin/' + id, false) || toPage('log/' + id, false); }
  if (!done) { overview(false); nearView = null; }
  lastSlug = null;
  sync();
  hintMaybe();
});

/* ---------- ways in from the rest of the site ---------- */
ext.homeMap = function () { index(); return 'All ' + TOTAL + ' formulas on one sheet, in ' + ORDER.length + ' linked areas'; };
/* Formula sheet: a "Map" link on every row, and a button at the top. */
ext.sheetMap = function (pg) {
  index();
  var rows = pg.querySelectorAll('.frow'), i, slug, head, loc, to;
  for (i = 0; i < rows.length; i++) {
    slug = (rows[i].id || '').replace(/^f-/, '');
    if (!F[slug] || !F[slug].r) continue;
    head = rows[i].querySelector('.fhead'); if (!head) continue;
    loc = head.querySelector('.floc');
    to = h('span.fto');
    head.insertBefore(to, loc ? loc.nextSibling : null);
    if (loc) to.appendChild(loc);
    to.appendChild(h('a.fmapl', { href: '#/map/f/' + slug, style: '--h:' + F[slug].r.hue, title: 'Show on the formula map: ' + F[slug].r.title }, [h('i'), 'Map']));
  }
  return h('a.btn.sm.fmapb', { href: '#/map' }, '\u25C8 Open the formula map');
};
/* Lesson pages: a link to the page's formulas on the map. */
ext.pageMap = function (realm, id) {
  index();
  var list = PAGES[realm + '/' + id]; if (!list || !list.length) return null;
  var seen = {}, names = [];
  list.forEach(function (sl) { var r = F[sl].r; if (r && !seen[r.id]) { seen[r.id] = 1; names.push(r.label); } });
  return h('div.chips.fmapc', [h('a.chip', { href: '#/map/p/' + id }, '\u25C8 On the formula map: ' + names.join(', '))]);
};
/* Search: an area of the map shows up for its name, one of its headings, or its description. */
P.searchers.push(function (q) {
  index();
  var out = [];
  ORDER.forEach(function (r) {
    var rank = (r.title + ' ' + r.label).toLowerCase().indexOf(q) >= 0 ? 0 : r.groups.some(function (g) { return g.t.toLowerCase().indexOf(q) >= 0; }) ? 1 : r.blurb.toLowerCase().indexOf(q) >= 0 ? 2 : -1;
    if (rank >= 0) out.push({ rank: rank, href: '#/map/r/' + r.id, title: '\u25C8 ' + r.title, sub: 'Formula map \u00b7 ' + r.n + ' formulas' });
  });
  out.sort(function (a, b) { return a.rank - b.rank; });
  return out.slice(0, 4);
});
(function () { // side menu
  var side = document.getElementById('side'), ref = side ? side.querySelector('a.top[href="#/formulas"]') : null;
  if (!ref || side.querySelector('a.top[href="#/map"]')) return;
  ref.parentNode.insertBefore(h('a.top', { href: '#/map' }, '\u25C8 Formula map'), ref.nextSibling);
})();
ext.mapInfo = function () { index(); return { formulas: TOTAL, areas: ORDER.length, columns: N, scale: s, far: !!isFar, view: view, min: minS, over: overS, read: readS, w: W, h: H, live: live }; };
})();
