#!/usr/bin/env node
/* Validates the site before a release. Run: node tools/check.js
   Data: unique ids, choice counts, answer indexes, explanations, links that resolve to real pages
   or formula rows, must-know groups and distractor pools, drill and grid generators.
   Release: every script parses, the version is the same in sw.js, assets/app.js and index.html,
   the page and the service worker list the same files, the scripts load in a working order, and the
   version was raised if anything changed since the last push. Exits non-zero on error. */
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
var html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
var tpl = {}; (html.match(/<template id="tpl-[^"]+"/g) || []).forEach(function (m) { tpl[m.slice(14, -1).replace(/^tpl-/, '')] = true; });
var frow = {}; (html.match(/class="frow" id="f-[^"]+"/g) || []).forEach(function (m) { frow[m.slice(17, -1).replace(/^f-/, '')] = true; });
function load(file) { var w = { QBANK: null }; new Function('window', fs.readFileSync(path.join(root, 'assets', file), 'utf8'))(w); return w; }
var errors = [];
function err(s) { errors.push(s); }
function linkOk(l) {
  if (!l) return true;
  var m = l.match(/^#\/(num|lin|log)\/([a-z0-9-]+)$/); if (m) return !!tpl[m[1] + '-' + m[2]];
  m = l.match(/^#\/formulas\/([a-z0-9-]+)$/); if (m) return !!frow[m[1]];
  return /^#\/(formulas|must|practice)/.test(l);
}
/* must-knows */
var mk = load('mustknows.js').MUSTKNOWS, gids = {}, ids = {};
mk.groups.forEach(function (g) { gids[g.id] = true; });
mk.items.forEach(function (i) {
  if (ids[i.id]) err('must-know duplicate id ' + i.id); ids[i.id] = true;
  if (!gids[i.g]) err(i.id + ': unknown group ' + i.g);
  if (!i.q || !i.a) err(i.id + ': missing q or a');
  if (!linkOk(i.l)) err(i.id + ': bad link ' + i.l);
  if (i.alts) { if (i.alts.length < 3) err(i.id + ': fewer than 3 alts'); if (i.alts.indexOf(i.a) >= 0) err(i.id + ': alts contain the answer'); }
  else { var pool = mk.items.filter(function (x) { return x.id !== i.id && x.g === i.g && (!i.k || x.k === i.k) && x.a !== i.a; }); if (pool.length < 3) err(i.id + ': only ' + pool.length + ' same-kind distractors available'); }
});
/* questions */
var w = load('questions.js'); var w2 = load('questions-verbal.js');
var sets = w.QBANK.sets.concat(w2.QBANK.sets), qids = {}, sids = {}, total = 0;
sets.forEach(function (s) {
  if (sids[s.id]) err('duplicate set id ' + s.id); sids[s.id] = true;
  if (!/^(ps|ds|cr|rc)$/.test(s.kind)) err(s.id + ': bad kind');
  if (!s.title || !s.realm) err(s.id + ': missing title/realm');
  s.questions.forEach(function (q) {
    total++;
    if (qids[q.id]) err('duplicate question id ' + q.id); qids[q.id] = true;
    if (!q.q) err(q.id + ': missing stem');
    if (s.kind === 'ds') { if (q.c) err(q.id + ': DS questions must not carry choices'); if (!/\(1\)[\s\S]*\(2\)/.test(q.q)) err(q.id + ': DS stem lacks (1)/(2)'); if (!(q.a >= 0 && q.a <= 4)) err(q.id + ': bad answer index'); }
    else { if (!q.c || q.c.length !== 5) err(q.id + ': needs exactly 5 choices'); else { if (new Set(q.c).size !== 5) err(q.id + ': duplicate choices'); if (!(q.a >= 0 && q.a < 5)) err(q.id + ': bad answer index'); } }
    if ((s.kind === 'cr' || s.kind === 'rc') && !q.p) err(q.id + ': verbal question lacks a passage');
    if (!q.e || q.e.length < 20) err(q.id + ': explanation missing or too short');
    if (!linkOk(q.l)) err(q.id + ': bad link ' + q.l);
  });
});
/* drills and grids: generate with default settings and with random settings */
var DW = load('drills.js'), D = DW.DRILLS, G = DW.GRIDS, U = DW.DRILL_UTIL, dids = {};
function resolve(def, random) {
  var s = {};
  def.opts.forEach(function (o) {
    if (o.type === 'multi') { var v = o.def.slice(); if (random) { v = o.values.filter(function () { return Math.random() < 0.5; }); if (!v.length && !o.any) v = [o.values[Math.floor(Math.random() * o.values.length)]]; } s[o.key] = v; }
    else s[o.key] = random ? o.values[Math.floor(Math.random() * o.values.length)] : o.def;
  });
  return s;
}
function badText(t) { return /NaN|undefined|Infinity/.test(t); }
D.forEach(function (d) {
  if (dids[d.id]) err('duplicate drill id ' + d.id); dids[d.id] = true;
  if (!d.title || !d.sec || !Array.isArray(d.opts)) err('drill ' + d.id + ': missing title/sec/opts');
  for (var i = 0; i < 400; i++) {
    var s = resolve(d, i > 0), q;
    try { q = d.gen(s); } catch (e) { err('drill ' + d.id + ' threw with ' + JSON.stringify(s) + ': ' + e.message); break; }
    var ok;
    if (q && q.kind === 'num') {
      ok = typeof q.q === 'string' && typeof q.ans === 'number' && isFinite(q.ans) && typeof q.exp === 'string' && !badText(q.q + q.exp);
      if (ok) { var m = U.toChoice(q); ok = m.choices.length === 4 && new Set(m.choices).size === 4 && m.ans >= 0 && m.ans < 4 && !badText(m.choices.join()); }
    } else ok = q && q.kind === 'mc' && (q.choices.length === 4 || (q.yn && q.choices.length === 2)) && new Set(q.choices).size === q.choices.length && q.ans >= 0 && q.ans < q.choices.length && !badText(q.q + q.choices.join() + q.exp);
    if (!ok) { err('drill ' + d.id + ' produced a bad question with ' + JSON.stringify(s) + ': ' + JSON.stringify(q).slice(0, 200)); break; }
  }
});
G.forEach(function (g) {
  if (dids[g.id]) err('duplicate grid id ' + g.id); dids[g.id] = true;
  for (var i = 0; i < 100; i++) {
    var s = resolve(g, i > 0), q = g.gen(s);
    var ok = q.cells.length > 0 && q.cols > 0 && (q.mode === 'select' ? q.targets > 0 && q.cells.filter(function (c) { return c.target; }).length === q.targets : q.cells.filter(function (c) { return 'ans' in c; }).length === q.targets);
    if (!ok) { err('grid ' + g.id + ' produced a bad grid with ' + JSON.stringify(s)); break; }
  }
});
/* a round must be able to follow one question with a different one, whatever is switched on */
function rawKey(q) { return q.q + (q.choices ? '\u0001' + q.choices.slice().sort().join('\u0001') : ''); }
var thin = [];
D.forEach(function (d) {
  for (var t = 0; t < 25; t++) {
    var s = resolve(d, t > 0), seen = {}, n = 0;
    try { for (var i = 0; i < 300; i++) { var q = d.gen(s); if (!q) continue; var k = rawKey(q); if (!seen[k]) { seen[k] = true; n++; } } } catch (e) { break; }
    if (n < 2) { err('drill ' + d.id + ' has only ' + n + ' different question(s) with ' + JSON.stringify(s)); break; }
    if (t === 0 && n < 10) thin.push(d.id + ' (' + n + ')');
  }
});

/* ---------- release checks ---------- */
var vm = require('vm'), cp = require('child_process');
function read(f) { return fs.readFileSync(path.join(root, f), 'utf8'); }
function exists(f) { return fs.existsSync(path.join(root, f)); }
var swSrc = read('sw.js'), appSrc = read('assets/app.js');
var swVer = (/var VERSION = '([^']+)'/.exec(swSrc) || [])[1];
var appVer = (/var APP_VERSION = '([^']+)'/.exec(appSrc) || [])[1];
if (!swVer || !/^\d{4}-\d{2}-\d{2}\.\d+$/.test(swVer)) err('sw.js: VERSION is missing or not like 2026-12-17.1');
if (appVer !== swVer) err('version mismatch: sw.js has ' + swVer + ', assets/app.js has ' + appVer + ' (run node tools/bump.js)');
function listIn(src, name) {
  var m = new RegExp('var ' + name + " = \\[([^\\]]*)\\]").exec(src); if (!m) { err('sw.js: no ' + name + ' list'); return []; }
  return m[1].split(',').map(function (x) { return x.trim().replace(/^'|'$/g, ''); }).filter(Boolean);
}
var swAssets = listIn(swSrc, 'ASSETS'), swStatic = listIn(swSrc, 'STATIC');
var refs = [], refRe = /<(?:script|link)\b[^>]*?(?:src|href)="(assets\/[A-Za-z0-9._-]+\.(?:js|css))(?:\?v=([^"]*))?"/g, rm;
while ((rm = refRe.exec(html))) refs.push({ file: rm[1], v: rm[2] });
if (!refs.length) err('index.html: no script or style links found');
refs.forEach(function (r) {
  if (!exists(r.file)) err('index.html asks for ' + r.file + ', which does not exist');
  if (r.v !== swVer) err('index.html: ' + r.file + ' is stamped ' + (r.v ? '?v=' + r.v : 'without a version') + ', expected ?v=' + swVer + ' (run node tools/bump.js)');
  if (swAssets.indexOf(r.file) < 0) err('sw.js: ASSETS does not list ' + r.file + ', so it would be missing offline');
});
swAssets.forEach(function (a) {
  if (!exists(a)) err('sw.js: ASSETS lists ' + a + ', which does not exist');
  if (!refs.some(function (r) { return r.file === a; })) err('sw.js: ASSETS lists ' + a + ', which index.html does not load');
});
swStatic.forEach(function (a) { if (!exists(a)) err('sw.js: STATIC lists ' + a + ', which does not exist'); });
try {
  var man = JSON.parse(read('manifest.webmanifest'));
  (man.icons || []).forEach(function (i) { if (!exists(i.src)) err('manifest: icon ' + i.src + ' does not exist'); });
} catch (e) { err('manifest.webmanifest does not parse: ' + e.message); }
var scripts = refs.filter(function (r) { return /\.js$/.test(r.file); }).map(function (r) { return r.file.replace('assets/', ''); });
function before(a, b) { var i = scripts.indexOf(a), j = scripts.indexOf(b); if (i < 0 || j < 0 || i > j) err('index.html: ' + a + ' has to load before ' + b); }
if (scripts[0] !== 'app.js') err('index.html: app.js has to be the first script');
['mustknows.js', 'drills.js', 'questions.js', 'questions-verbal.js', 'play.js'].forEach(function (f) { before(f, 'practice.js'); });
['sw.js', 'tools/bump.js'].concat(fs.readdirSync(path.join(root, 'assets')).filter(function (f) { return /\.js$/.test(f); }).map(function (f) { return 'assets/' + f; })).forEach(function (f) {
  try { new vm.Script(read(f).replace(/^#!.*/, ''), { filename: f }); } catch (e) { err(f + ' does not parse: ' + e.message); }
});
fs.readdirSync(path.join(root, 'assets')).forEach(function (f) {
  if (/\.(js|css)$/.test(f) && swAssets.indexOf('assets/' + f) < 0) err('assets/' + f + ' is not loaded by index.html or listed in sw.js');
});
/* Phones keep the files of a version for good, so changed files need a new version. */
(function () {
  function git(args) { return cp.execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); }
  var base = null;
  try { git(['rev-parse', '--verify', '-q', 'origin/main']); base = 'origin/main'; } catch (e) { try { git(['rev-parse', '--verify', '-q', 'HEAD']); base = 'HEAD'; } catch (e2) {} }
  if (!base) return;
  try {
    var was = (/var VERSION = '([^']+)'/.exec(git(['show', base + ':sw.js'])) || [])[1];
    var files = ['index.html', 'sw.js', 'manifest.webmanifest', 'assets'];
    var changed = git(['diff', '--name-only', base, '--'].concat(files)).trim() || git(['ls-files', '--others', '--exclude-standard', '--'].concat(files)).trim();
    if (changed && was === swVer) err('files changed since ' + base + ' but the version is still ' + swVer + ' (run node tools/bump.js)');
  } catch (e) {}
})();

console.log('must-knows: ' + mk.items.length + ' items in ' + mk.groups.length + ' groups');
console.log('questions: ' + total + ' in ' + sets.length + ' sets');
console.log('drills: ' + D.length + ' \u00b7 grids: ' + G.length);
if (thin.length) console.log('drills with fewer than 10 different questions on default settings (rounds repeat some): ' + thin.join(', '));
console.log('release: version ' + swVer + ' \u00b7 ' + refs.length + ' versioned files \u00b7 ' + swStatic.length + ' static files');
if (errors.length) { console.log('\nERRORS (' + errors.length + '):'); errors.forEach(function (e) { console.log(' - ' + e); }); process.exit(1); }
console.log('All checks passed.');
