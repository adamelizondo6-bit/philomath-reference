// Shared helpers for the Playwright checks. The page is opened from the file system, or from
// PM_BASE when that is set (tests/run.js --http sets it to a local server).
const { chromium } = require('playwright');
const FILE = process.env.PM_BASE || require('url').pathToFileURL(require('path').resolve(__dirname, '..', 'index.html')).href;

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined && (!ok || process.env.VERBOSE) ? '  ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''));
}
function summary() {
  const bad = results.filter(r => !r.ok);
  console.log('\n' + (results.length - bad.length) + ' passed, ' + bad.length + ' failed');
  if (bad.length) { console.log('FAILED:'); bad.forEach(b => console.log(' - ' + b.name + '  ' + (typeof b.detail === 'string' ? b.detail : JSON.stringify(b.detail)))); }
  return bad.length;
}

async function open(browser, vp, opt) {
  opt = opt || {};
  const ctx = await browser.newContext({
    viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: opt.dsf || 2,
    isMobile: opt.mobile !== false, hasTouch: opt.touch !== false, colorScheme: opt.dark ? 'dark' : 'light'
  });
  if (opt.init) await ctx.addInitScript(opt.init);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, cdp, errors };
}
async function goto(page, hash, wait) { await page.goto(FILE + hash); await page.waitForTimeout(wait || 200); }
// set-up page first, then Start: the round then has real history behind it, as on a phone
async function startDrill(page, id, store) {
  await goto(page, '#/practice');
  if (store) { await page.evaluate(s => { const cur = JSON.parse(localStorage.getItem('pmref.v1') || '{}'); Object.assign(cur, s); localStorage.setItem('pmref.v1', JSON.stringify(cur)); }, store); await page.reload(); await page.waitForTimeout(200); }
  await page.evaluate(id => { location.hash = '#/practice/drill/' + id; }, id); await page.waitForTimeout(150);
  await page.locator('#view .startbar a').tap(); await page.waitForTimeout(250);
}
const geo = page => page.evaluate(() => {
  const R = e => { const b = e.getBoundingClientRect(); return [Math.round(b.left * 100) / 100, Math.round(b.top * 100) / 100, Math.round(b.width * 100) / 100, Math.round(b.height * 100) / 100]; };
  const out = {};
  document.querySelectorAll('.s-keys .k').forEach(k => { out['k' + (k.getAttribute('aria-label') || k.textContent)] = R(k); });
  ['.s-bot', '.s-disp', '.s-tinwrap', '.s-keys', '.s-act', '.s-bar', '.stage'].forEach(s => { const e = document.querySelector(s); if (e && e.offsetParent !== null || (e && s === '.stage')) out[s] = R(e); });
  out.scroll = [window.scrollX, window.scrollY, document.documentElement.scrollTop, document.body.scrollTop];
  out.doc = [document.documentElement.scrollHeight, window.innerHeight];
  return out;
});
function diffGeo(a, b) {
  const d = [];
  for (const k of Object.keys(a)) { if (!(k in b)) { d.push(k + ' missing'); continue; } for (let i = 0; i < a[k].length; i++) if (Math.abs(a[k][i] - b[k][i]) > 0.01) { d.push(k + ': ' + JSON.stringify(a[k]) + ' -> ' + JSON.stringify(b[k])); break; } }
  return d;
}
const settle = async page => {
  await page.waitForFunction(() => !document.querySelector('.stage .down'), null, { timeout: 2000 }).catch(() => {});
  // let the key-release animation finish so rectangles are measured at rest
  await page.evaluate(() => Promise.all(document.getAnimations().filter(a => a.playState === 'running').map(a => a.finished.catch(() => {})))).catch(() => {});
};
async function center(page, sel) { const b = await page.locator(sel).first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, b }; }
const keySel = k => k === 'back' ? '.s-keys .k[aria-label="Delete"]' : k === 'pm' ? '.s-keys .k[aria-label="Plus or minus"]' : k === '.' ? '.s-keys .k[aria-label="Decimal point"]' : k === '/' ? '.s-keys .k[aria-label="Fraction bar"]' : '.s-keys .k[aria-label="' + k + '"]';
async function tapKey(page, k) { await page.locator(keySel(k)).tap(); }
async function typeAns(page, v) {
  let s = String(v);
  if (s[0] === '-' || s[0] === '\u2212') { await tapKey(page, 'pm'); s = s.slice(1); }
  for (const ch of s) await tapKey(page, ch);
}
const cur = (page, i) => page.evaluate(i => { const it = PM.ext.lastRound[i]; return it ? { type: it.type || 'mc', ans: it.ans, a: it.a, c: it.c, q: it.q, neg: !!it.neg, ansNum: it.ansNum, unit: it.unit, tol: it.tol } : null; }, i);
const entry = page => page.locator('.s-tin').textContent();
// what to key in for a typed item (uses the app's own formatted answer when it is plain)
function keysFor(it) {
  let s = String(it.ansNum != null ? it.ansNum : it.ans).replace(/,/g, '').replace('\u2212', '-');
  if (!/^-?[0-9./]+$/.test(s)) s = String(it.ans);
  return s;
}
function wrongFor(it) { const n = Math.abs(Math.round(Number(it.ans))) + 1; return String(n); }
async function touch(cdp, type, pts) { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts }); }

module.exports = { chromium, FILE, check, summary, open, goto, startDrill, geo, diffGeo, settle, center, keySel, tapKey, typeAns, cur, entry, keysFor, wrongFor, touch, results };
