/* Philomath Reference — the play screen.
   While a round is running the page becomes a fixed, full-screen "stage": a top bar (quit,
   progress, clock), a question area that scrolls on its own if it has to, and a bottom block
   (answer display, keypad or big choices, action key) whose size is set in pixels from the screen
   height and stays put for the whole round. Nothing on the stage can scroll, zoom or shift the
   layout, so the keys are always exactly where your thumb expects them.
   Keys act the moment a finger lands (not on release), show a pressed state, and can vibrate and
   click. Rounds, grid games and flashcards all run on the stage. */
(function () {
'use strict';
var P = window.PM, h = P.h, store = P.store, save = P.save;
var LETTERS = 'ABCDE';
var hooks = { answered: null };

/* ---------- small shared helpers ---------- */
function mmss(s) { s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60), r = s % 60; return m + ':' + (r < 10 ? '0' : '') + r; }
function starsFor(c, t) { var p = t ? c / t : 0; return p >= 0.9 ? 3 : p >= 0.7 ? 2 : p >= 0.5 ? 1 : 0; }
function starsBig(n) { var s = h('div.stars'); for (var i = 0; i < 3; i++) s.appendChild(h(i < n ? 'span' : 'span.off', '\u2605')); return s; }
function parseNumber(str) {
  var s = String(str).replace(/[,\s$%]/g, '').replace(/[\u2212\u2013]/g, '-');
  if (!s) return null;
  var m = s.match(/^(-?)(\d+(?:\.\d+)?)\/(\d+(?:\.\d+)?)$/), v;
  if (m) v = (m[1] ? -1 : 1) * parseFloat(m[2]) / parseFloat(m[3]); else { if (!/^-?\d*\.?\d+$/.test(s)) return null; v = parseFloat(s); }
  return isFinite(v) ? v : null;
}
function typedOk(v, it) { var tol = Math.max(it.tol || 0, 1e-9 * Math.max(1, Math.abs(it.ans))); return Math.abs(v - it.ans) <= tol + 1e-12; }
function linkTitle(l) {
  var m = l && l.match(/^#\/(num|lin|log)\/([a-z0-9-]+)$/);
  if (m) return P.titleOf(m[1], m[2]);
  if (l && l.indexOf('#/formulas') === 0) return 'Formula sheet';
  return 'reference';
}
function learnLink(l, small) { return h('a.learn' + (small ? '.small' : ''), { href: l }, 'Learn \u2192 ' + linkTitle(l)); }
function typingTarget(ev) { var t = ev.target; return !!(t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)); }

/* ---------- keypad preferences: vibration, click sound, instant check ---------- */
function prefs() { var k = store.keypad || {}; return { haptic: k.haptic === 'off' || k.haptic === 'strong' ? k.haptic : 'light', sound: !!k.sound, instant: !!k.instant }; }
function setPref(name, val) { var k = store.keypad || {}; k[name] = val; store.keypad = k; save(); }

/* Vibration. Android browsers have navigator.vibrate, which is fired the moment a key is touched.
   iPhones do not have it, but Safari on iOS 18 and later gives a light system tick whenever a switch
   control is toggled, so a hidden switch is toggled instead. That is only certain to work inside a
   finished tap, so the tick comes as the finger lifts; "Strong" also tries one as the finger lands. */
var canVibrate = !!(window.navigator && typeof navigator.vibrate === 'function');
var coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
var owed = 0; // extra ticks owed after a wrong answer (iPhone)
function switchTick() {
  try {
    var label = document.createElement('label'); label.setAttribute('aria-hidden', 'true'); label.style.display = 'none';
    var input = document.createElement('input'); input.type = 'checkbox'; input.setAttribute('switch', '');
    label.appendChild(input); document.head.appendChild(label); label.click(); document.head.removeChild(label);
  } catch (e) {}
}
function buzz(p) { try { navigator.vibrate(p); } catch (e) {} }
function level() { var p = prefs().haptic; return p === 'off' ? 0 : p === 'strong' ? 2 : 1; }
var haptic = {
  down: function () { var l = level(); if (!l) return; if (canVibrate) buzz(l === 2 ? 26 : 12); else if (l === 2 && coarse) switchTick(); },
  up: function () { // must run inside a touchend or click handler
    if (!level() || canVibrate || !coarse) { owed = 0; return; }
    switchTick();
    if (owed) { owed = 0; setTimeout(switchTick, 110); }
  },
  tap: function () { var l = level(); if (!l) return; if (canVibrate) buzz(l === 2 ? 26 : 12); else if (coarse) switchTick(); }, // from inside a click handler
  result: function (ok) { var l = level(); if (!l) return; if (canVibrate) buzz(ok ? (l === 2 ? 34 : 16) : (l === 2 ? [40, 60, 40] : [22, 50, 22])); else owed = ok ? 0 : 1; },
  test: function () { if (canVibrate) buzz(prefs().haptic === 'strong' ? 26 : 12); else switchTick(); }
};
var actx = null;
function audioCtx() { if (actx) return actx; var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null; try { actx = new AC(); } catch (e) { actx = null; } return actx; }
function unlockAudio() { if (!prefs().sound) return; var c = audioCtx(); if (c && c.state === 'suspended' && c.resume) { try { c.resume(); } catch (e) {} } }
function clickSound(force) {
  if (!force && !prefs().sound) return;
  var c = audioCtx(); if (!c) return;
  try {
    if (c.state === 'suspended' && c.resume) c.resume();
    var t = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(1900, t); o.frequency.exponentialRampToValueAtTime(700, t + 0.018);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.045);
  } catch (e) {}
}

/* ---------- press handling ----------
   bindPress(el, fn) runs fn the instant a finger (or mouse button) goes down on el. The default
   action of the touch is cancelled, so the browser never turns it into a scroll, a zoom, a text
   selection or a late "click", and a second finger landing before the first lifts still counts.
   With {release:true} fn runs on lift instead, and only if the finger is still on the element. */
function inside(el, ev) {
  var r = el.getBoundingClientRect(), x = ev.clientX, y = ev.clientY;
  if (x == null && ev.changedTouches && ev.changedTouches[0]) { x = ev.changedTouches[0].clientX; y = ev.changedTouches[0].clientY; }
  if (x == null) return true;
  return x >= r.left - 14 && x <= r.right + 14 && y >= r.top - 14 && y <= r.bottom + 14;
}
function bindPress(el, fn, opt) {
  opt = opt || {};
  var downAt = 0, upAt = 0, held = false, upT = null, viaTouch = false, ticked = true;
  function blocked() { return el.disabled || el.classList.contains('dim'); }
  function onRelease() { return typeof opt.release === 'function' ? opt.release() : !!opt.release; }
  function down(ev) {
    if (blocked()) return;
    held = true; ticked = false; downAt = Date.now();
    clearTimeout(upT); el.classList.add('down');
    haptic.down(); clickSound();
    if (!onRelease()) fn(ev);
  }
  function up(ev, cancel) {
    if (!held) return; held = false; upAt = Date.now();
    upT = setTimeout(function () { el.classList.remove('down'); }, Math.max(0, 90 - (Date.now() - downAt)));
    if (!cancel && onRelease() && inside(el, ev)) fn(ev);
  }
  function lift() { if (ticked) return; ticked = true; haptic.up(); unlockAudio(); } // the finger has left the glass
  if (window.PointerEvent) {
    el.addEventListener('pointerdown', function (ev) { if (ev.pointerType === 'mouse' && ev.button !== 0) return; down(ev); });
    el.addEventListener('pointerup', function (ev) { up(ev, false); });
    el.addEventListener('pointercancel', function (ev) { up(ev, true); });
    el.addEventListener('pointerleave', function (ev) { if (ev.pointerType === 'mouse') up(ev, true); });
  } else {
    el.addEventListener('mousedown', function (ev) { if (ev.button === 0) down(ev); });
    el.addEventListener('mouseup', function (ev) { up(ev, false); });
    el.addEventListener('mouseleave', function (ev) { up(ev, true); });
  }
  el.addEventListener('touchstart', function (ev) {
    if (ev.cancelable) ev.preventDefault();
    if (Date.now() - downAt > 120) { viaTouch = true; down(ev); } // browsers that send no pointer event for a touch
  }, { passive: false });
  el.addEventListener('touchend', function (ev) { lift(); if (viaTouch) { viaTouch = false; up(ev, false); } });
  el.addEventListener('touchcancel', function (ev) { ticked = true; if (viaTouch) { viaTouch = false; up(ev, true); } });
  el.addEventListener('mousedown', function (ev) { ev.preventDefault(); }); // keep focus and text selection away
  el.addEventListener('click', function (ev) { // keyboard or assistive-technology activation only
    if (held || Date.now() - upAt < 700 || Date.now() - downAt < 700) { ev.preventDefault(); return; }
    if (!blocked()) fn(ev);
  });
  el.setAttribute('tabindex', '-1');
  el._press = { down: down, up: up, lift: lift, onRelease: onRelease };
  return el._press;
}

/* ---------- the stage ---------- */
function stage(o) {
  var quit = h('button.s-x', { type: 'button', 'aria-label': 'Quit' }, '\u2715');
  var progI = h('i'), prog = h('div.s-prog', progI);
  var iq = h('span.q'), im = h('span.m'), isc = h('span.sc'), ik = h('span.streak');
  var bar = h('div.s-bar', [quit, prog, h('div.s-info', [iq, im, isc, ik])]);
  var inner = h('div.s-inner'), area = h('div.s-area', inner);
  var bot = h('div.s-bot');
  var root = h('div.pg.stage.' + (o.cls || 'pg-prac'), h('div.s-col', [h('div.s-left', [bar, area]), bot]));
  var live = true, suspended = false, exits = [], pauses = [], resumes = [], layoutFns = [], armed = 0, armT = null;
  function setPlaying(on) { document.documentElement.classList.toggle('playing', on); document.body.classList.toggle('playing', on); }
  function listen(on) { var f = on ? 'addEventListener' : 'removeEventListener'; window[f]('resize', layout); window[f]('orientationchange', later); }
  P.mount(root, o.title);
  setPlaying(true);
  var lastW = -1, lastH = -1;
  function layout() {
    if (!live) return;
    var H = root.clientHeight, W = root.clientWidth;
    if (W === lastW && H === lastH) return; // nothing real changed; the keys stay exactly where they are
    lastW = W; lastH = H;
    root.style.paddingTop = ''; root.style.paddingBottom = '';
    var cs = window.getComputedStyle(root), pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0;
    root.style.paddingTop = pt + 'px'; root.style.paddingBottom = pb + 'px'; // frozen until the screen itself changes
    var avail = H - pt - pb;
    if (!(avail > 0)) { lastW = lastH = -1; return; }
    var land = W > H * 1.15 && avail < 520;
    var gap = avail < 600 ? 6 : 8;
    var padH = land ? avail : Math.max(270, Math.min(Math.round(avail * 0.5), 396));
    var row = Math.max(34, Math.floor((padH - 5 * gap) / 6.1));
    var disp = Math.max(row, padH - 5 * row - 5 * gap);
    root.style.setProperty('--gap', gap + 'px'); root.style.setProperty('--row', row + 'px'); root.style.setProperty('--disp', disp + 'px');
    root.classList.toggle('land', land);
    for (var i = 0; i < layoutFns.length; i++) layoutFns[i]();
  }
  function later() { setTimeout(layout, 60); setTimeout(layout, 350); }
  layout();
  listen(true);
  function txt(el, s) { s = s == null ? '' : String(s); if (el.textContent !== s) el.textContent = s; }
  function setInfo(d) {
    txt(iq, d.q || ''); iq.className = 'q' + (d.qOver ? ' over' : '');
    txt(im, d.main || ''); im.className = 'm' + (d.mainCls ? ' ' + d.mainCls : '');
    txt(isc, d.score || ''); txt(ik, d.streak ? '\uD83D\uDD25' + d.streak : '');
  }
  function setProgress(frac, drain) { prog.classList.toggle('drain', !!drain); progI.style.width = Math.round(Math.max(0, Math.min(1, frac)) * 100) + '%'; }
  function disarm() { armed = 0; clearTimeout(armT); quit.textContent = '\u2715'; quit.classList.remove('armed'); }
  function askQuit() {
    if (!o.confirmQuit || !o.confirmQuit() || (armed && Date.now() - armed < 2600)) { P.leave(o.back || '#/practice'); return; }
    armed = Date.now(); quit.textContent = 'Quit?'; quit.classList.add('armed');
    clearTimeout(armT); armT = setTimeout(disarm, 2600);
  }
  quit.addEventListener('click', askQuit);
  // A finger dragged anywhere on the stage must not move the page; only the question area and the
  // feedback sheet may scroll, and only when they really have more to show.
  root.addEventListener('touchmove', function (ev) {
    var sc = ev.target.closest ? ev.target.closest('.s-area, .s-sheet') : null;
    if ((!sc || sc.scrollHeight <= sc.clientHeight + 1) && ev.cancelable) ev.preventDefault();
  }, { passive: false });
  root.addEventListener('gesturestart', function (ev) { ev.preventDefault(); });
  // A touch that lands in the narrow gap between two keys still counts: it goes to the nearest key.
  var routed = {}, routedTouch = null;
  function isGap(t) { return !(t && t.closest && t.closest('button, a, .s-sheet, .s-tinwrap')); }
  function nearestKey(x, y) {
    var els = bot.querySelectorAll('.k, .s-act'), best = null, bd = 15, i, el, r, dx, dy, d, top;
    for (i = 0; i < els.length; i++) {
      el = els[i];
      if (!el._press || el.disabled || el.classList.contains('dim') || el.classList.contains('ghost') || el.classList.contains('hidden') || el._press.onRelease()) continue;
      r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      dx = Math.max(r.left - x, 0, x - r.right); dy = Math.max(r.top - y, 0, y - r.bottom); d = Math.sqrt(dx * dx + dy * dy);
      if (d >= bd) continue;
      top = document.elementFromPoint(Math.min(Math.max(x, r.left + 3), r.right - 3), Math.min(Math.max(y, r.top + 3), r.bottom - 3));
      if (top !== el && !(top && el.contains(top))) continue; // something lies over it (the feedback sheet)
      bd = d; best = el;
    }
    return best;
  }
  function endRouted(ev, cancel) { var el = routed[ev.pointerId]; if (!el) return; delete routed[ev.pointerId]; el._press.up(ev, cancel); }
  if (window.PointerEvent) {
    bot.addEventListener('pointerdown', function (ev) {
      if (!isGap(ev.target) || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
      var el = nearestKey(ev.clientX, ev.clientY); if (!el) return;
      routed[ev.pointerId] = el; routedTouch = el; el._press.down(ev);
    });
    root.addEventListener('pointerup', function (ev) { endRouted(ev, false); });
    root.addEventListener('pointercancel', function (ev) { endRouted(ev, true); });
  }
  bot.addEventListener('touchstart', function (ev) { if (isGap(ev.target) && ev.cancelable) ev.preventDefault(); }, { passive: false });
  bot.addEventListener('touchend', function (ev) { if (isGap(ev.target) && routedTouch) { var el = routedTouch; routedTouch = null; el._press.lift(); } });
  function each(fns) { for (var i = 0; i < fns.length; i++) { try { fns[i](); } catch (e) {} } }
  function exit() { // the round is over or thrown away
    if (!live) return; live = false;
    if (!suspended) { setPlaying(false); listen(false); }
    clearTimeout(armT);
    each(exits);
  }
  /* Leaving a round that is still running (a "Learn" link, Back, the quit key) only pauses it: it
     stays tied to its history entry, so Back or Forward onto that entry carries on where it stopped.
     It is dropped for good when another round starts. */
  function suspend() {
    suspended = true; setPlaying(false); listen(false); disarm();
    each(pauses);
    P.keep({ node: root, title: o.title, resume: resume, drop: exit });
  }
  function resume() {
    if (!live) return;
    suspended = false; setPlaying(true); listen(true); lastW = -1; layout();
    P.onLeave(left);
    each(resumes);
  }
  function left(type) { if (!live) return; if (type === 'push' || type === 'tab' || type === 'pop') suspend(); else exit(); }
  P.onLeave(left);
  return { root: root, area: area, inner: inner, bot: bot, setInfo: setInfo, setProgress: setProgress, askQuit: askQuit, exit: exit,
    onExit: function (fn) { exits.push(fn); }, onPause: function (fn) { pauses.push(fn); }, onResume: function (fn) { resumes.push(fn); },
    onLayout: function (fn) { layoutFns.push(fn); fn(); }, layout: layout, alive: function () { return live; }, active: function () { return live && !suspended; } };
}

/* ---------- keypad: phone order, 1-2-3 on top ---------- */
function keypad(fn) {
  var el = h('div.s-keys'), keys = {};
  function key(name, label, cls, aria, act) { var b = h('button.k' + (cls ? '.' + cls : ''), { type: 'button', 'aria-label': aria || label }, label); bindPress(b, act); el.appendChild(b); keys[name] = b; }
  [['1', '2', '3', 'back'], ['4', '5', '6', 'pm'], ['7', '8', '9', '.'], ['0', '/']].forEach(function (row) {
    row.forEach(function (k) {
      if (k === 'back') key('back', '\u232b', 'fn', 'Delete', function () { fn.back(); });
      else if (k === 'pm') key('pm', '\u00b1', 'fn', 'Plus or minus', function () { fn.pm(); });
      else if (k === '0') key('0', '0', 'wide', null, function () { fn.digit('0'); });
      else if (k === '.' || k === '/') key(k, k, 'fn', k === '.' ? 'Decimal point' : 'Fraction bar', function () { fn.digit(k); });
      else key(k, k, null, null, function () { fn.digit(k); });
    });
  });
  return { el: el, keys: keys };
}
function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); setTimeout(function () { el.classList.remove('shake'); }, 260); }
function padChoices(it) { // short answers go on big buttons in the pad; long ones in a list
  if (!it.c || it.c.length > 4) return false;
  for (var i = 0; i < it.c.length; i++) if (String(it.c[i]).length > 18) return false;
  return true;
}
function backLink(label, href, cls) { return h('a.btn' + (cls || ''), { href: href, 'data-back': '1' }, label); }
function resultHead(o) { return h('div.rhead', [h('a', { href: o.back, 'data-back': '1' }, '\u2190 ' + (o.backLabel || 'Back')), h('span.spacer'), h('span', o.title)]); }

/* ---------- rounds ----------
   o: { title, back, backLabel, settings, items, more (fn for open-ended modes), limit ({time} | {lives} | null),
        letters, auto (correct answers move on by themselves), deferred (exam mode: feedback at the end),
        pace (seconds per question, 0 = off), strict, cls, onItem, onDone(correct, total, stars, extra), again, againLabel } */
function playRound(o) {
  var items = (o.items || []).slice(), more = o.more || null, limit = o.limit || null, fixedN = limit ? 0 : items.length;
  P.ext.lastRound = items;
  if (!limit && !fixedN) {
    P.mount(h('div.pg.' + (o.cls || 'pg-prac'), [h('h1', o.title), h('p.none', 'Nothing to practice here yet.'), h('a.btn', { href: o.back }, o.backLabel || 'Back')]), o.title);
    return;
  }
  var idx = 0, correct = 0, wrongs = 0, streak = 0, best = 0, answers = [], t0 = Date.now(), qStart = t0, pausedAt = 0, lastPassage = null;
  var cur = null, kind = null, answered = false, advanced = false, ended = false, entry = '', negOn = false, autoT = null, owedNext = false, fbAt = 0, fbOk = true, role = 'check', choiceBtns = [], timerId = null;
  var st = stage({ title: o.title, cls: o.cls, back: o.back, confirmQuit: function () { return answers.length >= 2 && !ended; } });
  var tin = h('div.s-tin'), pre = h('span.s-unit'), suf = h('span.s-unit'), tinwrap = h('div.s-tinwrap', [pre, tin, suf]);
  var skipBtn = h('button.s-skip', { type: 'button' }, 'Skip');
  var disp = h('div.s-disp', [tinwrap, skipBtn]);
  var pad = keypad({ digit: digit, back: back, pm: pm });
  var bigc = h('div.s-bigc'), sheet = h('div.s-sheet.hidden'), act = h('button.s-act', { type: 'button' }, 'Check');
  var fbBox = h('div.s-fb');
  P.append(st.bot, [disp, pad.el, bigc, sheet, act]);
  bindPress(act, onAct, { release: function () { return role === 'skip'; } });
  bindPress(skipBtn, skip, { release: true });

  function hasNext() { return limit ? !(limit.lives && wrongs >= limit.lives) : idx + 1 < fixedN; }
  function remaining() { return limit && limit.time ? Math.max(0, limit.time - (Date.now() - t0) / 1000) : 0; }
  function qElapsed() { return (Date.now() - qStart) / 1000; }
  function setAct(r) {
    role = r;
    act.textContent = r === 'check' ? 'Check' : r === 'skip' ? 'Skip' : r === 'next' ? 'Next' : 'See results';
    act.className = 's-act' + (r === 'skip' ? ' ghost' : '');
  }
  function paintBar() {
    var main, cls = '';
    if (limit && limit.time) { var r = Math.ceil(remaining()); main = mmss(r); cls = r <= 10 ? 'over' : ''; st.setProgress(remaining() / limit.time, true); }
    else if (limit && limit.lives) { main = ''; for (var i = 0; i < limit.lives; i++) main += i < limit.lives - wrongs ? '\u2665' : '\u2661'; cls = 'lives'; st.setProgress(0); }
    else { main = Math.min(idx + 1, fixedN) + ' / ' + fixedN; st.setProgress(idx / fixedN); }
    st.setInfo({ q: o.pace ? mmss(Math.floor(qElapsed())) : '', qOver: !!o.pace && qElapsed() > o.pace, main: main, mainCls: cls, score: '\u2713 ' + correct, streak: streak >= 3 ? streak : 0 });
  }
  function paintEntry() {
    tin.textContent = (negOn ? '\u2212' : '') + (entry || (negOn ? '' : '?'));
    tin.classList.toggle('ph', !entry && !negOn);
    pad.keys.pm.classList.toggle('on', negOn);
  }
  /* --- typed answers --- */
  function digit(d) {
    if (ended) return;
    if (autoT) advanceNow(); // type-ahead: the next question is already up, so the key counts for it
    if (answered || kind !== 'num') return;
    if ((d === '.' || d === '/') && entry.indexOf(d) >= 0) return;
    if (entry.length >= 12) return;
    entry += d; paintEntry(); instant();
  }
  function back() { if (ended || answered || kind !== 'num') return; entry = entry.slice(0, -1); paintEntry(); }
  function pm() { if (ended || answered || kind !== 'num' || !cur.neg) return; negOn = !negOn; paintEntry(); instant(); }
  function instant() {
    if (!prefs().instant || answered) return;
    var v = parseNumber(entry); if (v == null) return;
    if (negOn) v = -Math.abs(v);
    if (typedOk(v, cur)) submitTyped();
  }
  function submitTyped() {
    if (answered || kind !== 'num') return;
    var v = parseNumber(entry);
    if (v == null) { shake(tinwrap); return; } // nothing to check yet
    if (negOn) v = -Math.abs(v);
    finishAnswer(typedOk(v, cur), null, { typed: (negOn ? '\u2212' : '') + entry });
  }
  function skip() { if (!answered && !ended && cur) finishAnswer(false, 'skip', {}); }
  function choose(i) { if (!answered && !ended && cur) finishAnswer(i === cur.a, null, { picked: i }); }
  function onAct() {
    if (ended) return;
    if (autoT) { advanceNow(); return; }
    if (!answered) { if (role === 'check') submitTyped(); else if (role === 'skip') skip(); return; }
    if (!fbOk && Date.now() - fbAt < 350) return; // a reflex double tap must not dismiss the correction unseen
    advance();
  }
  function timeUp() { if (!answered && !ended && cur) finishAnswer(false, 'time', {}); }

  function answerText(it) { return it.type === 'num' ? it.ansText : ((o.letters && kind === 'list') ? LETTERS[it.a] + ' \u2014 ' : '') + it.c[it.a]; }
  function finishAnswer(ok, why, extra) {
    answered = true;
    var it = cur, secs = qElapsed();
    answers.push({ it: it, ok: ok, why: why, picked: extra.picked, typed: extra.typed, secs: secs, list: kind === 'list' });
    if (ok) { correct++; streak++; if (streak > best) best = streak; } else { streak = 0; wrongs++; }
    if (o.onItem) o.onItem(it, ok);
    if (hooks.answered) hooks.answered();
    haptic.result(ok);
    paintBar();
    var livesOut = !!(limit && limit.lives && wrongs >= limit.lives), deferred = !!o.deferred && !livesOut;
    if (kind === 'num') {
      skipBtn.classList.add('dim');
      if (!deferred) {
        st.bot.classList.add(ok ? 'is-ok' : 'is-bad');
        if (!ok) { P.clear(tin); tin.classList.remove('ph'); if (extra.typed) tin.appendChild(h('span.was', extra.typed)); tin.appendChild(h('span.now', it.ansNum != null ? it.ansNum : it.ansText)); }
      }
    } else {
      for (var j = 0; j < choiceBtns.length; j++) {
        var b = choiceBtns[j]; b.disabled = true;
        if (deferred) { if (j === extra.picked) b.classList.add('picked'); continue; }
        if (j === it.a) b.classList.add('correct');
        if (j === extra.picked) b.classList.add(ok ? 'picked' : 'wrong');
      }
    }
    if (deferred) { autoT = setTimeout(advanceNow, 200); return; }
    if (ok && o.auto) { autoT = setTimeout(advanceNow, 260); return; }
    // feedback: over the keys for pad questions (the keys are not needed now), inline for list questions
    fbAt = Date.now(); fbOk = ok;
    var head = ok ? 'Correct' + (streak >= 3 ? ' \u2014 ' + streak + ' in a row' : '') : (why === 'time' ? 'Time\u2019s up' : why === 'skip' ? 'Skipped' : 'Not quite') + ' \u2014 the answer is ' + answerText(it);
    var parts = [h('b.v', head)];
    if (!ok && kind === 'mc' && extra.picked != null) parts.push(h('div.you', 'You picked ' + it.c[extra.picked]));
    if (it.e) parts.push(h('div.exp', it.e));
    if (it.l) parts.push(learnLink(it.l));
    var box = h('div.feedback.' + (ok ? 'ok' : 'bad'), parts);
    if (kind === 'list') { fbBox.appendChild(box); setTimeout(function () { if (st.alive()) st.area.scrollTop = Math.max(0, box.offsetTop - 12); }, 30); }
    else { P.clear(sheet); sheet.appendChild(box); sheet.className = 's-sheet'; sheet.scrollTop = 0; }
    setAct(hasNext() ? 'next' : 'done');
  }
  function advance() {
    if (!answered || advanced || ended) return; advanced = true; idx++;
    if (limit && limit.lives && wrongs >= limit.lives) { finish(); return; }
    if (limit && limit.time && remaining() <= 0) { finish(); return; }
    show();
  }
  function advanceNow() { if (autoT) { clearTimeout(autoT); autoT = null; } advance(); }
  function nextItem() {
    if (idx < items.length) return items[idx];
    if (more) { var it = more(); if (it) { items.push(it); return it; } }
    return null;
  }
  function show() {
    cur = nextItem(); if (!cur) { finish(); return; }
    var it = cur;
    answered = false; advanced = false; qStart = Date.now(); choiceBtns = []; entry = ''; negOn = false; autoT = null;
    kind = it.type === 'num' ? 'num' : (padChoices(it) ? 'mc' : 'list');
    st.bot.className = 's-bot t-' + kind;
    sheet.className = 's-sheet hidden'; P.clear(sheet); P.clear(fbBox);
    P.clear(st.inner); st.area.classList.toggle('s-end', kind !== 'list');
    if (it.p) {
      var pass = h('div.passage', it.p);
      if (it.kind === 'rc' && it.p === lastPassage) {
        pass.classList.add('hidden');
        var tog = h('a.ptoggle', { href: '#' }, 'Show passage');
        tog.addEventListener('click', function (ev) { ev.preventDefault(); pass.classList.toggle('hidden'); tog.textContent = pass.classList.contains('hidden') ? 'Show passage' : 'Hide passage'; });
        st.inner.appendChild(tog);
      }
      st.inner.appendChild(pass); lastPassage = it.p;
    }
    if (it.kind === 'ds') st.inner.appendChild(h('div.ds-note', 'Data sufficiency: decide whether the statements give enough information to answer the question.'));
    st.inner.appendChild(h('div.s-stem' + (it.big ? '.big' : ''), it.q));
    if (kind === 'num') {
      pre.textContent = it.unit === '$' ? '$' : ''; suf.textContent = it.unit && it.unit !== '$' ? it.unit : '';
      pad.keys.pm.classList.toggle('dim', !it.neg); skipBtn.classList.remove('dim');
      paintEntry(); setAct('check');
    } else if (kind === 'mc') {
      P.clear(bigc); bigc.className = 's-bigc' + (it.c.length <= 2 ? ' two' : '');
      it.c.forEach(function (c, i) { var b = h('button.bc', { type: 'button' }, String(c)); bindPress(b, function () { choose(i); }, { release: true }); choiceBtns.push(b); bigc.appendChild(b); });
      setAct('skip');
    } else {
      var list = h('div.choices');
      it.c.forEach(function (c, i) {
        var b = h('button.choice', { type: 'button' }, [o.letters ? h('span.lt', LETTERS[i]) : null, h('span', String(c))]);
        b.addEventListener('click', function () { if (answered || ended) return; haptic.tap(); clickSound(); choose(i); });
        choiceBtns.push(b); list.appendChild(b);
      });
      st.inner.appendChild(list); st.inner.appendChild(fbBox);
      setAct('skip');
    }
    st.area.scrollTop = 0;
    paintBar();
  }
  function tick() {
    if (ended || pausedAt) return;
    if (limit && limit.time && remaining() <= 0) { finish(); return; }
    paintBar();
    if (o.pace && o.strict && !answered && qElapsed() >= o.pace) timeUp();
  }
  if ((limit && limit.time) || o.pace) timerId = setInterval(tick, 250);
  function onKey(ev) {
    if (ended || !st.active() || typingTarget(ev) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var k = ev.key;
    if (k === 'Escape') { st.askQuit(); return; }
    if (k === 'Enter' || k === ' ') { ev.preventDefault(); if (!answered && role === 'skip') return; onAct(); return; }
    if (kind === 'num') {
      if (/^[0-9.\/]$/.test(k)) { digit(k); ev.preventDefault(); }
      else if (k === 'Backspace') { back(); ev.preventDefault(); }
      else if (k === '-' && cur && cur.neg) { pm(); ev.preventDefault(); }
      return;
    }
    if (answered || !cur) return;
    var lower = k.toLowerCase(), i = -1;
    if (cur.yn) { if (lower === 'y') i = 0; else if (lower === 'n') i = 1; }
    if (i < 0 && /^[a-e]$/.test(lower)) i = lower.charCodeAt(0) - 97;
    if (i < 0 && /^[1-5]$/.test(lower)) i = parseInt(lower, 10) - 1;
    if (i >= 0 && i < choiceBtns.length) { choose(i); ev.preventDefault(); }
  }
  // the clock stops while the app is in the background and while the round is paused
  function stopClock() { if (!pausedAt) pausedAt = Date.now(); }
  function startClock() {
    if (!pausedAt || !st.active() || document.visibilityState === 'hidden') return;
    var d = Date.now() - pausedAt; t0 += d; qStart += d; pausedAt = 0;
  }
  function onVis() { if (document.visibilityState === 'hidden') stopClock(); else startClock(); }
  document.addEventListener('keydown', onKey); document.addEventListener('visibilitychange', onVis);
  st.onExit(function () { clearInterval(timerId); clearTimeout(autoT); document.removeEventListener('keydown', onKey); document.removeEventListener('visibilitychange', onVis); });
  st.onPause(function () { stopClock(); if (autoT) { clearTimeout(autoT); autoT = null; owedNext = true; } });
  st.onResume(function () { startClock(); if (owedNext) { owedNext = false; advance(); } else paintBar(); });

  function finish() {
    if (ended) return; ended = true;
    st.exit();
    var answeredN = answers.length, secs = Math.round((Date.now() - t0) / 1000), total = limit ? answeredN : fixedN;
    var stn = total ? starsFor(correct, total) : 0;
    if (limit && limit.time && answeredN < 5) stn = 0;
    var avg = answeredN ? answers.reduce(function (a, x) { return a + x.secs; }, 0) / answeredN : 0;
    var rec = o.onDone ? o.onDone(correct, total, stn, { answered: answeredN, secs: secs }) : null;
    var res = h('div.result', [starsBig(stn), h('div.score', correct + ' / ' + total)]);
    if (limit && limit.time) res.appendChild(h('div.modeline', answeredN + ' answered in ' + mmss(limit.time) + ' \u00b7 ' + (Math.round(correct / limit.time * 600) / 10) + ' correct per minute'));
    else if (limit && limit.lives) res.appendChild(h('div.modeline', 'Survived ' + answeredN + ' question' + (answeredN === 1 ? '' : 's')));
    else if (o.pace) res.appendChild(h('div.modeline', 'Average ' + mmss(Math.round(avg)) + ' per question \u00b7 target ' + mmss(o.pace) + ' \u00b7 ' + answers.filter(function (x) { return x.secs > o.pace; }).length + ' over time'));
    res.appendChild(h('div.muted', stn === 3 ? 'Excellent.' : stn === 2 ? 'Solid \u2014 one more round for three stars.' : stn === 1 ? 'Getting there.' : 'Keep at it \u2014 review below.'));
    res.appendChild(h('div.statrow', [h('div', [h('b', (total ? Math.round(correct / total * 100) : 0) + '%'), 'accuracy']), h('div', [h('b', String(best)), 'best streak']), h('div', [h('b', mmss(secs)), 'time'])]));
    if (rec && rec.best != null) res.appendChild(h('div.muted.small', 'Best so far: ' + rec.best + ' / ' + rec.total + ' \u00b7 ' + rec.plays + ' play' + (rec.plays === 1 ? '' : 's')));
    var row = h('div.btnrow', { style: 'justify-content:center' });
    if (o.again) row.appendChild(h('button.btn.primary', { type: 'button', on: { click: o.again } }, o.againLabel || 'Play again'));
    if (o.settings) row.appendChild(backLink('Settings', o.settings));
    var list = h('div.review.hidden'), reviewAll = !!o.deferred, pool = reviewAll ? answers : answers.filter(function (x) { return !x.ok; });
    if (pool.length) {
      var mb = h('button.btn', { type: 'button' }, reviewAll ? 'Review all (' + pool.length + ')' : 'Review misses (' + pool.length + ')');
      mb.addEventListener('click', function () { list.classList.toggle('hidden'); });
      pool.forEach(function (x) {
        var m = x.it, lt = !!(o.letters && x.list && m.type !== 'num');
        var your = x.why === 'time' ? 'ran out of time' : x.why === 'skip' ? 'skipped' : m.type === 'num' ? (x.typed || '') : (lt ? LETTERS[x.picked] + ' \u2014 ' : '') + m.c[x.picked];
        var ansT = m.type === 'num' ? m.ansText : (lt ? LETTERS[m.a] + ' \u2014 ' : '') + m.c[m.a];
        list.appendChild(h('div.miss', [o.pace || (limit && limit.time) ? h('span.t', mmss(Math.round(x.secs))) : null, h('div.q', m.q), h('div.your.' + (x.ok ? 'ok' : 'bad'), (x.ok ? '\u2713 ' : '\u2717 ') + 'Your answer: ' + your), x.ok ? null : h('div.a', 'Answer: ' + ansT), m.e ? h('div.small.muted', m.e) : null, m.l ? learnLink(m.l, true) : null]));
      });
      row.appendChild(mb);
    }
    row.appendChild(backLink(o.backLabel || 'Back', o.back));
    res.appendChild(row); res.appendChild(list);
    var page = h('div.pg.' + (o.cls || 'pg-prac'), h('div.round', [resultHead(o), res]));
    P.mount(page, o.title); P.keep({ node: page, title: o.title });
    window.scrollTo(0, 0);
  }
  show();
}

/* ---------- flashcards ----------
   o: { title, cls, back, backLabel, items [{q, a, n, l}], onGrade(it, ok), quizHref, again } */
function playCards(o) {
  var items = o.items || [], idx = 0, got = 0, missed = [], revealed = false, revealAt = 0, ended = false;
  if (!items.length) { P.mount(h('div.pg.' + (o.cls || 'pg-must'), [h('h1', o.title), h('p.none', 'Nothing to review here yet.'), h('a.btn', { href: o.back }, o.backLabel || 'Back')]), o.title); return; }
  var st = stage({ title: o.title, cls: o.cls || 'pg-must', back: o.back, confirmQuit: function () { return idx >= 3 && !ended; } });
  var showBtn = h('button.s-act', { type: 'button' }, 'Show answer');
  var missBtn = h('button.s-act.ghost', { type: 'button' }, '\u2717 Missed it'), gotBtn = h('button.s-act', { type: 'button' }, '\u2713 Got it');
  var two = h('div.s-two.hidden', [missBtn, gotBtn]), ansBox = h('div.s-fb');
  st.bot.className = 's-bot t-cards'; P.append(st.bot, [showBtn, two]);
  bindPress(showBtn, reveal);
  bindPress(missBtn, function () { grade(false); }, { release: true });
  bindPress(gotBtn, function () { grade(true); }, { release: true });
  function paint() { st.setProgress(idx / items.length); st.setInfo({ main: Math.min(idx + 1, items.length) + ' / ' + items.length, score: '\u2713 ' + got }); }
  function show() {
    var it = items[idx]; revealed = false;
    P.clear(st.inner); P.clear(ansBox);
    st.area.classList.remove('s-end');
    st.inner.appendChild(h('div.s-stem.card' + (it.q.length <= 30 ? '.big' : ''), it.q));
    st.inner.appendChild(ansBox);
    showBtn.classList.remove('hidden'); two.classList.add('hidden');
    st.area.scrollTop = 0; paint();
  }
  function reveal() {
    if (revealed || ended) return; revealed = true; revealAt = Date.now();
    var it = items[idx];
    ansBox.appendChild(h('div.feedback.card', [h('b.v', it.a), it.n ? h('div.exp', it.n) : null, it.l ? learnLink(it.l) : null]));
    ansBox.appendChild(h('div.swipehint', 'Swipe right for got it, left for missed.'));
    showBtn.classList.add('hidden'); two.classList.remove('hidden');
  }
  function grade(ok) {
    if (!revealed || ended || Date.now() - revealAt < 250) return; // not the same tap that revealed the answer
    var it = items[idx];
    if (o.onGrade) o.onGrade(it, ok);
    if (hooks.answered) hooks.answered();
    if (ok) got++; else missed.push(it);
    idx++; if (idx < items.length) show(); else finish();
  }
  var sx = null, sy = null;
  st.area.addEventListener('touchstart', function (ev) { sx = ev.touches[0].clientX; sy = ev.touches[0].clientY; }, { passive: true });
  st.area.addEventListener('touchend', function (ev) {
    if (sx === null) return;
    var dx = ev.changedTouches[0].clientX - sx, dy = ev.changedTouches[0].clientY - sy; sx = null;
    if (!revealed || Math.abs(dx) < 70 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
    haptic.up(); grade(dx > 0);
  });
  function onKey(ev) {
    if (ended || !st.active() || typingTarget(ev) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var k = ev.key;
    if (k === 'Escape') { st.askQuit(); return; }
    if (!revealed) { if (k === ' ' || k === 'Enter') { ev.preventDefault(); reveal(); } return; }
    if (k === 'ArrowRight' || k === 'g' || k === 'G' || k === '2') { ev.preventDefault(); revealAt = 0; grade(true); }
    else if (k === 'ArrowLeft' || k === 'm' || k === 'M' || k === '1') { ev.preventDefault(); revealAt = 0; grade(false); }
  }
  document.addEventListener('keydown', onKey);
  st.onExit(function () { document.removeEventListener('keydown', onKey); });
  function finish() {
    if (ended) return; ended = true; st.exit();
    var stn = starsFor(got, items.length);
    var res = h('div.result', [starsBig(stn), h('div.score', got + ' / ' + items.length), h('div.muted', 'Items you missed come back first next time.')]);
    var row = h('div.btnrow', { style: 'justify-content:center' });
    if (o.again) row.appendChild(h('button.btn.primary', { type: 'button', on: { click: o.again } }, 'Again'));
    if (o.quizHref) row.appendChild(h('a.btn', { href: o.quizHref }, 'Quiz these'));
    row.appendChild(backLink(o.backLabel || 'Back', o.back));
    res.appendChild(row);
    if (missed.length) { var list = h('div.review'); missed.forEach(function (m) { list.appendChild(h('div.miss', [h('div.q', m.q), h('div.a', m.a), m.l ? learnLink(m.l, true) : null])); }); res.appendChild(list); }
    var page = h('div.pg.' + (o.cls || 'pg-must'), h('div.round', [resultHead(o), res]));
    P.mount(page, o.title); P.keep({ node: page, title: o.title });
    window.scrollTo(0, 0);
  }
  show();
}

/* ---------- grid games ----------
   o: { title, back (set-up page), grid {q, cols, mode: 'select'|'fill', cells, targets, exp}, record(score, total) -> best record, again } */
function playGrid(o) {
  var g = o.grid, checked = false, fills = [], cellEls = [], curCell = null, rows = Math.ceil(g.cells.length / g.cols);
  var st = stage({ title: o.title, back: o.back, confirmQuit: function () { return !checked && touched > 3; } }), touched = 0;
  var gridEl = h('div.ggrid.fit', { style: 'grid-template-columns:repeat(' + g.cols + ',1fr)' });
  var count = function () { var n = 0, i; if (g.mode === 'select') { for (i = 0; i < cellEls.length; i++) if (cellEls[i].classList.contains('sel')) n++; } else { for (i = 0; i < fills.length; i++) if (fills[i].firstChild.textContent) n++; } return n; };
  function paint() { var n = count(); st.setProgress(n / g.targets); st.setInfo({ main: g.mode === 'select' ? n + ' marked \u00b7 ' + g.targets + ' to find' : n + ' / ' + g.targets + ' filled' }); }
  function selectCell(el) { if (curCell) curCell.classList.remove('cur'); curCell = el; if (el) el.classList.add('cur'); }
  g.cells.forEach(function (c) {
    var el;
    if (c.head) el = h('div.gcell.head', c.show);
    else if (g.mode === 'select') {
      el = h('button.gcell', { type: 'button' }, c.show);
      el.addEventListener('click', function () { if (checked) return; el.classList.toggle('sel'); touched++; haptic.tap(); clickSound(); paint(); });
    } else {
      el = h('div.gcell.fill', h('span.val', ''));
      el.addEventListener('click', function () { if (!checked) selectCell(el); });
      fills.push(el);
    }
    cellEls.push(el); gridEl.appendChild(el);
  });
  st.area.classList.remove('s-end');
  P.append(st.inner, [h('div.s-stem', g.q), gridEl, h('div.glegend', g.mode === 'select' ? 'Tap a number to mark it; tap again to unmark. Then press Check.' : 'Key in each product. Next moves to the following cell; tap any cell to jump to it.')]);
  var checkBtn = h('button.s-act', { type: 'button' }, 'Check'), pad = null;
  bindPress(checkBtn, check, { release: true });
  function nextCell() { if (checked || !fills.length) return; var k = fills.indexOf(curCell); selectCell(fills[(k + 1) % fills.length]); }
  function cellDigit(d) {
    if (checked || !curCell || d === '.' || d === '/') return;
    var sp = curCell.firstChild; if (sp.textContent.length >= 6) return;
    sp.textContent += d; touched++; paint();
    if (prefs().instant) { var c = g.cells[cellEls.indexOf(curCell)]; if (c && String(c.ans) === sp.textContent) nextCell(); }
  }
  function cellBack() { if (checked || !curCell) return; var sp = curCell.firstChild; sp.textContent = sp.textContent.slice(0, -1); paint(); }
  if (g.mode === 'fill') {
    pad = keypad({ digit: cellDigit, back: cellBack, pm: function () {} });
    pad.keys.pm.classList.add('dim'); pad.keys['.'].classList.add('dim'); pad.keys['/'].classList.add('dim');
    var nextBtn = h('button.s-act.ghost', { type: 'button' }, 'Next \u203a');
    bindPress(nextBtn, nextCell);
    st.bot.className = 's-bot t-fill'; P.append(st.bot, [pad.el, h('div.s-two', [nextBtn, checkBtn])]);
    if (fills.length) selectCell(fills[0]);
  } else { st.bot.className = 's-bot t-list'; st.bot.appendChild(checkBtn); }
  // size the grid in pixels so it always fits above the bottom block
  st.onLayout(function () {
    var aw = st.area.clientWidth - 4, ah = st.area.clientHeight - (st.inner.offsetHeight - gridEl.offsetHeight) - 6, gap = 4;
    var cell = Math.floor(Math.min((aw - (g.cols - 1) * gap) / g.cols, (ah - (rows - 1) * gap) / rows));
    cell = Math.max(24, Math.min(cell, 64));
    gridEl.style.width = (cell * g.cols + (g.cols - 1) * gap) + 'px'; gridEl.style.gridAutoRows = cell + 'px';
  });
  function onKey(ev) {
    if (checked || !st.active() || typingTarget(ev) || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    var k = ev.key;
    if (k === 'Escape') { st.askQuit(); return; }
    if (!pad) { if (k === 'Enter') { ev.preventDefault(); check(); } return; }
    if (/^[0-9]$/.test(k)) { cellDigit(k); ev.preventDefault(); }
    else if (k === 'Backspace') { cellBack(); ev.preventDefault(); }
    else if (k === 'Enter' || k === 'Tab') { nextCell(); ev.preventDefault(); }
  }
  document.addEventListener('keydown', onKey);
  st.onExit(function () { document.removeEventListener('keydown', onKey); });
  paint();
  function check() {
    if (checked) return; checked = true;
    var hits = 0, wrong = 0, missedN = 0, total = g.targets;
    g.cells.forEach(function (c, i) {
      var el = cellEls[i]; if (c.head) return;
      if (g.mode === 'select') {
        var sel = el.classList.contains('sel'); el.classList.remove('sel'); el.disabled = true;
        if (c.target && sel) { hits++; el.classList.add('hit'); } else if (c.target) { missedN++; el.classList.add('miss'); } else if (sel) { wrong++; el.classList.add('wrong'); }
      } else {
        var v = parseNumber(el.firstChild.textContent); el.classList.remove('cur');
        if (v !== null && v === c.ans) { hits++; el.classList.add('ok'); } else { wrong++; el.classList.add('bad'); el.appendChild(h('div.want', String(c.ans))); }
      }
    });
    var score = Math.max(0, hits - (g.mode === 'select' ? wrong : 0)), stn = starsFor(score, total);
    var rec = o.record ? o.record(score, total) : null;
    haptic.result(stn >= 2);
    st.exit();
    var res = h('div.result', [starsBig(stn), h('div.score', hits + ' / ' + total), h('div.gscore', g.mode === 'select' ? (missedN + ' missed \u00b7 ' + wrong + ' wrong tap' + (wrong === 1 ? '' : 's')) : (wrong + ' wrong')), h('div.small.muted', { style: 'text-align:left;white-space:pre-line' }, g.exp)]);
    if (rec) res.appendChild(h('div.muted.small', 'Best so far: ' + rec.best + ' / ' + rec.total + ' \u00b7 ' + rec.plays + ' play' + (rec.plays === 1 ? '' : 's')));
    res.appendChild(h('div.btnrow', { style: 'justify-content:center' }, [h('button.btn.primary', { type: 'button', on: { click: o.again } }, 'New grid'), backLink('Settings', o.back), backLink('Practice', '#/practice')]));
    gridEl.style.margin = '14px auto';
    var page = h('div.pg.pg-prac', h('div.round', [resultHead({ back: '#/practice', backLabel: 'Practice', title: o.title }), h('div.stem', g.q), gridEl, res]));
    P.mount(page, o.title); P.keep({ node: page, title: o.title });
    window.scrollTo(0, 0);
  }
}

/* ---------- keypad settings block (drill set-up pages and About) ---------- */
function prefsBlock() {
  var box = h('div.kprefs');
  function row(label, key, opts) {
    var chips = h('div.chips'), btns = [];
    function paint() { var cur = prefs()[key]; btns.forEach(function (b) { b.el.classList.toggle('on', b.val === cur); }); }
    opts.forEach(function (op) {
      var el = h('button.chip', { type: 'button' }, op[1]);
      el.addEventListener('click', function () {
        setPref(key, op[0]); paint();
        if (key === 'haptic' && op[0] !== 'off') haptic.test();
        if (key === 'sound' && op[0]) clickSound(true);
      });
      btns.push({ el: el, val: op[0] }); chips.appendChild(el);
    });
    paint();
    box.appendChild(h('div.optrow', [h('div.lab', label), chips]));
  }
  row('Key vibration', 'haptic', [['off', 'Off'], ['light', 'Light'], ['strong', 'Strong']]);
  row('Key click sound', 'sound', [[false, 'Off'], [true, 'On']]);
  row('Checking typed answers', 'instant', [[false, 'When I press Check'], [true, 'Instantly when right']]);
  box.appendChild(h('div.settings-note', canVibrate ? 'These apply to every drill. Tap Light or Strong to feel it now. If you feel nothing, switch on touch vibration in your phone\u2019s sound settings.' : 'These apply to every drill. On an iPhone the vibration needs iOS 18 or later with System Haptics switched on (Settings \u203a Sounds & Haptics). Light ticks as your finger lifts; Strong also ticks as it lands.'));
  return box;
}
P.ext.aboutPrefs = prefsBlock;

P.play = {
  round: playRound, cards: playCards, grid: playGrid, stage: stage, keypad: keypad, bindPress: bindPress, prefsBlock: prefsBlock, prefs: prefs, haptic: haptic, hooks: hooks,
  mmss: mmss, starsFor: starsFor, starsBig: starsBig, parseNumber: parseNumber, typedOk: typedOk, linkTitle: linkTitle
};
})();
