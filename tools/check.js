#!/usr/bin/env node
/* Validates the site before a release. Run: node tools/check.js
   Data: unique ids, choice counts, answer indexes, explanations, links that resolve to real pages
   or formula rows, must-know groups and distractor pools, drill and grid generators and their
   option rows (every chip is followed by the questions), and the formula map (every formula on
   the sheet placed exactly once, every link real).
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
/* drills and grids: the option rows, then questions generated with nothing picked and with random picks */
var DW = load('drills.js'), D = DW.DRILLS, G = DW.GRIDS, U = DW.DRILL_UTIL, dids = {};
var spec = require('../tests/drillspec.js'); // reads a question back: its type and its numbers
/* The settings a round would get: nothing picked on the set-up page, or a random pick on every row. */
function resolve(def, random) {
  var saved = {};
  if (random) def.opts.forEach(function (o) {
    saved[o.key] = o.type === 'multi' ? o.values.filter(function () { return Math.random() < 0.5; }) : o.values[Math.floor(Math.random() * o.values.length)];
  });
  return U.settings(def, saved);
}
function optsOk(def, name) {
  var keys = {};
  if (!Array.isArray(def.opts)) return;
  def.opts.forEach(function (o, i) {
    var at = name + ', option ' + (o.key || i);
    if (!o.key || !o.label) err(at + ': needs a key and a label');
    if (keys[o.key]) err(at + ': the key is used twice'); keys[o.key] = true;
    if (!Array.isArray(o.values) || o.values.length < 2 || new Set(o.values).size !== o.values.length) { err(at + ': needs at least two different values'); return; }
    if (o.labels && (o.labels.length !== o.values.length || new Set(o.labels).size !== o.labels.length)) err(at + ': needs one label per value, all different');
    if (o.type === 'multi') { if ('def' in o || 'any' in o) err(at + ': a pick-many row has no default; nothing picked means all'); }
    else if (o.values.indexOf(o.def) < 0) err(at + ': the default is not one of its values');
    ['allow', 'when', 'hint'].forEach(function (f) { if (o[f] != null && typeof o[f] !== 'function') err(at + ': ' + f + ' must be a function'); });
  });
  var mi = def.opts.map(function (o) { return o.key; }).indexOf('mode');
  if (mi >= 0 && mi !== def.opts.length - 1) err(name + ': the "Answers" row has to come last, so that it never moves the row being tapped');
  for (var t = 0; t < 60; t++) { // whatever was saved, the settings are complete and on offer
    var s = resolve(def, t > 0), part = {};
    for (var i = 0; i < def.opts.length; i++) {
      var o = def.opts[i], off = U.offered(o, part), v = s[o.key];
      if (!off.length || off.some(function (x) { return o.values.indexOf(x) < 0; })) { err(name + ', option ' + o.key + ': offers ' + JSON.stringify(off) + ' with ' + JSON.stringify(part)); return; }
      if (o.type === 'multi' ? !Array.isArray(v) || !v.length || v.some(function (x) { return off.indexOf(x) < 0; }) : off.indexOf(v) < 0) { err(name + ', option ' + o.key + ': settings came out as ' + JSON.stringify(v)); return; }
      part[o.key] = v;
    }
  }
}
function badText(t) { return /NaN|undefined|Infinity/.test(t); }
D.forEach(function (d) {
  if (dids[d.id]) err('duplicate drill id ' + d.id); dids[d.id] = true;
  if (!d.title || !d.sec || !Array.isArray(d.opts)) err('drill ' + d.id + ': missing title/sec/opts');
  if (!spec.known(d.id)) err('drill ' + d.id + ': tests/drillspec.js cannot read its questions back yet, so its options are unchecked');
  optsOk(d, 'drill ' + d.id);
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
  optsOk(g, 'grid ' + g.id);
  for (var i = 0; i < 100; i++) {
    var s = resolve(g, i > 0), q = g.gen(s);
    var ok = q.cells.length > 0 && q.cols > 0 && (q.mode === 'select' ? q.targets > 0 && q.cells.filter(function (c) { return c.target; }).length === q.targets : q.cells.filter(function (c) { return 'ans' in c; }).length === q.targets);
    if (!ok) { err('grid ' + g.id + ' produced a bad grid with ' + JSON.stringify(s)); break; }
    var off = spec.judgeGrid(g.id, s, { q: q.q, cols: q.cols, targets: q.targets, heads: q.cells.filter(function (c) { return c.head && /^\d+$/.test(c.show); }).map(function (c) { return +c.show; }) });
    if (off.length) { err('grid ' + g.id + ' does not follow its options with ' + JSON.stringify(s) + ': ' + off[0]); break; }
  }
});
/* The filters: with nothing picked, with each chip on its own and with random mixes, every question
   follows the settings and everything that was chosen gets asked. (tests/filters.js does the same
   through the set-up pages in a browser.) */
var filterRuns = 0;
D.forEach(function (d) {
  if (!Array.isArray(d.opts)) return;
  var saves = [{}], rows = d.opts.filter(function (o) { return o.key !== 'round' && o.key !== 'mode'; });
  rows.forEach(function (o) { o.values.forEach(function (v) { var sv = {}; sv[o.key] = o.type === 'multi' ? [v] : v; saves.push(sv); }); });
  for (var t = 0; t < 8; t++) { var mix = {}; rows.forEach(function (o) { mix[o.key] = o.type === 'multi' ? o.values.filter(function () { return Math.random() < 0.4; }) : o.values[Math.floor(Math.random() * o.values.length)]; }); saves.push(mix); }
  saves.some(function (sv) {
    var s = U.settings(d, sv), was = JSON.stringify(s), qs = [];
    try { for (var i = 0; i < 300; i++) qs.push(d.gen(s).q); } catch (e) { return true; } // reported above
    filterRuns++;
    var bad = spec.judge(d.id, s, qs, true);
    if (JSON.stringify(s) !== was) bad.unshift('the generator changed its settings');
    if (bad.length) err('drill ' + d.id + ' does not follow its options with ' + JSON.stringify(sv) + ': ' + bad[0] + (bad.length > 1 ? ' (and ' + (bad.length - 1) + ' more)' : ''));
    return bad.length > 0;
  });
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

/* formula map: the sheet is the source of the formulas, the map only places and links them */
var FM = load('mapdata.js').FMAP, mapStats = { placed: 0, groups: 0, links: 0 };
(function () {
  if (!FM || !Array.isArray(FM.regions) || !Array.isArray(FM.order)) { err('mapdata.js: FMAP needs regions and order'); return; }
  var rowPage = {}; // formula slug -> the lesson its sheet row opens
  html.split('<div class="frow" id="f-').slice(1).forEach(function (chunk) {
    var slug = chunk.slice(0, chunk.indexOf('"')), m = /class="floc" href="([^"]+)"/.exec(chunk);
    rowPage[slug] = m ? m[1] : '';
  });
  var rid = {}, hue = {}, at = {}, inOrder = {};
  FM.regions.forEach(function (r) {
    var name = 'map area ' + r.id;
    if (!/^[a-z]+$/.test(r.id || '')) err(name + ': id must be lower-case letters');
    if (rid[r.id]) err(name + ': duplicate id'); rid[r.id] = true;
    if (!r.title || !r.short || !r.blurb) err(name + ': needs title, short and blurb');
    if (!(r.hue >= 0 && r.hue < 360) || r.hue !== Math.round(r.hue)) err(name + ': hue must be a whole number from 0 to 359');
    else { if (hue[r.hue]) err(name + ': shares hue ' + r.hue + ' with ' + hue[r.hue]); hue[r.hue] = r.id; }
    if (!Array.isArray(r.groups) || !r.groups.length) { err(name + ': needs at least one group'); return; }
    r.groups.forEach(function (g) {
      mapStats.groups++;
      if (!g.t || !g.n) err(name + ': a group needs a heading (t) and a note (n)');
      if (!Array.isArray(g.f) || !g.f.length) err(name + ' / ' + g.t + ': needs at least one formula');
      (g.f || []).forEach(function (sl) {
        if (!frow[sl]) { err(name + ' / ' + g.t + ': no formula "' + sl + '" on the sheet'); return; }
        if (at[sl]) err('formula "' + sl + '" is placed twice: ' + at[sl] + ' and ' + r.id); else { at[sl] = r.id; mapStats.placed++; }
        var m = /^#\/(num|lin|log)\/([a-z0-9-]+)$/.exec(rowPage[sl] || '');
        if (!m || !tpl[m[1] + '-' + m[2]]) err('formula "' + sl + '": its sheet row has no lesson to open (' + (rowPage[sl] || 'no link') + ')');
      });
    });
  });
  FM.regions.forEach(function (r) { // links, once every formula has its area
    r.groups.forEach(function (g) {
      var seen = {};
      (g.see || []).forEach(function (l) {
        var name = 'map area ' + r.id + ' / ' + g.t + ': link to "' + (l && l[0]) + '"';
        mapStats.links++;
        if (!Array.isArray(l) || l.length !== 2 || !l[1]) { err(name + ' needs [formula, reason]'); return; }
        if (!frow[l[0]] || !at[l[0]]) err(name + ' does not lead to a formula on the map');
        else if (at[l[0]] === r.id) err(name + ' stays inside its own area; links are for other areas');
        if (seen[l[0]]) err(name + ' is listed twice'); seen[l[0]] = true;
        if (l[1].length > 64) err(name + ': the reason is longer than 64 characters');
      });
    });
  });
  Object.keys(frow).forEach(function (sl) { if (!at[sl]) err('formula "' + sl + '" is on the sheet but not on the map (add it to a group in assets/mapdata.js)'); });
  FM.order.forEach(function (id) { if (!rid[id]) err('map order: unknown area ' + id); if (inOrder[id]) err('map order: ' + id + ' appears twice'); inOrder[id] = true; });
  FM.regions.forEach(function (r) { if (!inOrder[r.id]) err('map order: area ' + r.id + ' is missing'); });
})();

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
before('mapdata.js', 'map.js');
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
console.log('drills: ' + D.length + ' \u00b7 grids: ' + G.length + ' \u00b7 filters: ' + filterRuns + ' settings followed by 300 questions each');
console.log('formula map: ' + mapStats.placed + ' of ' + Object.keys(frow).length + ' formulas in ' + (FM && FM.regions ? FM.regions.length : 0) + ' areas \u00b7 ' + mapStats.groups + ' groups \u00b7 ' + mapStats.links + ' links');
if (thin.length) console.log('drills with fewer than 10 different questions on default settings (rounds repeat some): ' + thin.join(', '));
console.log('release: version ' + swVer + ' \u00b7 ' + refs.length + ' versioned files \u00b7 ' + swStatic.length + ' static files');
if (errors.length) { console.log('\nERRORS (' + errors.length + '):'); errors.forEach(function (e) { console.log(' - ' + e); }); process.exit(1); }
console.log('All checks passed.');
