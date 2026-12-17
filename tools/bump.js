#!/usr/bin/env node
/* Gives the site a new release version. Run before every deploy: node tools/bump.js
   The version is today's date plus a counter (2026-12-17.2) and has to be the same in three places:
   VERSION in sw.js, APP_VERSION in assets/app.js and the ?v= stamps on the script and style links in
   index.html. Phones then fetch the new files instead of their saved copies, and a page and its
   scripts always come from the same release. Pass a version to set it by hand:
   node tools/bump.js 2026-12-18.1 */
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..');
function read(f) { return fs.readFileSync(path.join(root, f), 'utf8'); }
function write(f, s) { fs.writeFileSync(path.join(root, f), s); }
var sw = read('sw.js'), app = read('assets/app.js'), html = read('index.html');
var cur = (/var VERSION = '([^']+)'/.exec(sw) || [])[1];
if (!cur) { console.error('No VERSION found in sw.js'); process.exit(1); }
var next = process.argv[2];
if (!next) {
  var d = new Date(), p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  var today = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  var m = /^(\d{4}-\d{2}-\d{2})\.(\d+)$/.exec(cur);
  next = today + '.' + (m && m[1] === today ? parseInt(m[2], 10) + 1 : 1);
}
if (!/^\d{4}-\d{2}-\d{2}\.\d+$/.test(next)) { console.error('A version looks like 2026-12-17.1'); process.exit(1); }
var nSw = sw.replace(/var VERSION = '[^']+'/, "var VERSION = '" + next + "'");
var nApp = app.replace(/var APP_VERSION = '[^']+'/, "var APP_VERSION = '" + next + "'");
var stamps = 0;
var nHtml = html.replace(/((?:href|src)="assets\/[A-Za-z0-9._-]+\.(?:css|js))(?:\?v=[^"]*)?"/g, function (all, head) { stamps++; return head + '?v=' + next + '"'; });
if (nSw === sw && cur !== next) { console.error('Could not set VERSION in sw.js'); process.exit(1); }
if (!/var APP_VERSION = '/.test(app)) { console.error('No APP_VERSION found in assets/app.js'); process.exit(1); }
if (!stamps) { console.error('No script or style links found in index.html'); process.exit(1); }
write('sw.js', nSw); write('assets/app.js', nApp); write('index.html', nHtml);
console.log(cur + ' -> ' + next + ' (sw.js, assets/app.js, ' + stamps + ' links in index.html)');
