// Service worker checks over HTTP: install, offline, slow network, an edit without a new version,
// a new release. Works on throw-away copies of the site: "next" is the site after tools/bump.js,
// "nobump" has an edited script and page under the same version.
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
const { create } = require('./server.js');
const REPO = path.resolve(__dirname, '..'), SITES = fs.mkdtempSync(path.join(os.tmpdir(), 'pmref-sites-'));
function copySite(name) {
  const d = path.join(SITES, name); fs.mkdirSync(d);
  for (const f of ['index.html', 'sw.js', 'manifest.webmanifest', 'assets', 'tools']) fs.cpSync(path.join(REPO, f), path.join(d, f), { recursive: true });
  return d;
}
const versionOf = dir => (/var VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(dir, 'sw.js'), 'utf8')) || [])[1];
// what a release has to save: the page, every file the page loads by version, and the static files
const VERSIONED = [...fs.readFileSync(path.join(REPO, 'index.html'), 'utf8').matchAll(/(?:src|href)="(assets\/[^"?]+)\?v=[^"]+"/g)].map(m => m[1]);
const STATIC = ['manifest.webmanifest', 'assets/icon.svg', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/apple-touch-icon.png'];
const SAVED = 1 + VERSIONED.length + STATIC.length;
const NEXT = copySite('next'); cp.execFileSync(process.execPath, ['tools/bump.js'], { cwd: NEXT, stdio: 'ignore' });
const NOBUMP = copySite('nobump');
fs.appendFileSync(path.join(NOBUMP, 'assets', 'app.js'), '\nwindow.__edited = 1;\n');
fs.writeFileSync(path.join(NOBUMP, 'index.html'), fs.readFileSync(path.join(NOBUMP, 'index.html'), 'utf8').replace('<title>', '<meta name="pm-test" content="edited"><title>'));
process.on('exit', () => { try { fs.rmSync(SITES, { recursive: true, force: true }); } catch (e) {} });
(async () => {
  const srv = await create(REPO).listen();
  process.env.PM_BASE = srv.base;
  const { chromium, check, summary, startDrill, cur, keysFor, typeAns, settle } = require('./lib.js');
  const browser = await chromium.launch();
  const V1 = versionOf(REPO), V2 = versionOf(NEXT);
  const quiet = e => !/Failed to load resource|net::ERR|ERR_INTERNET|ERR_EMPTY|ERR_CONNECTION|ERR_FAILED/.test(e);
  async function fresh(vp) {
    const ctx = await browser.newContext({ viewport: vp || { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    return { ctx, page, errors };
  }
  const controlled = page => page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 8000 }).then(() => true, () => false);
  const swVersion = page => page.evaluate(() => new Promise(res => {
    const c = navigator.serviceWorker.controller; if (!c) return res(null);
    const f = ev => { if (ev.data && ev.data.type === 'pm-version') { navigator.serviceWorker.removeEventListener('message', f); res(ev.data.v); } };
    navigator.serviceWorker.addEventListener('message', f); c.postMessage({ type: 'pm-version?' }); setTimeout(() => res('no answer'), 1200);
  }));
  const cacheMap = page => page.evaluate(async () => { const out = {}; for (const k of await caches.keys()) { const c = await caches.open(k); out[k] = (await c.keys()).map(r => r.url.replace(location.origin + '/philomath-reference/', '')).sort(); } return out; });
  const appVersion = page => page.evaluate(() => window.PM && PM.version);
  const bar = page => page.evaluate(() => { const b = document.getElementById('updbar'); return !!b && getComputedStyle(b).display !== 'none'; });
  // Wait for release v to take over without talking to the worker it replaces. A message that
  // reaches the old worker just as the browser stops it for the swap starts it again, and with a
  // debugger attached (as it is here) the swap can then wait for minutes. Removing the old cache is
  // the new worker's first act, so that is the sign to wait for; only then is it asked who it is.
  async function waitVersion(page, v, ms) {
    const end = Date.now() + (ms || 10000);
    while (Date.now() < end) { const names = await page.evaluate(() => caches.keys()); if (names.length === 1 && names[0] === 'pmref-' + v) break; await page.waitForTimeout(200); }
    while (Date.now() < end + 2500) { if ((await swVersion(page)) === v) return true; await page.waitForTimeout(250); }
    return false;
  }
  async function waitCaches(page, name, ms) { const end = Date.now() + (ms || 8000); let cm; while (Date.now() < end) { cm = await cacheMap(page); const k = Object.keys(cm); if (k.length === 1 && k[0] === name) return cm; await page.waitForTimeout(250); } return cm; }
  // a "next visit": a new tab, so nothing is left in the previous document's memory
  async function revisit(ctx, old, url, errors) { const page = await ctx.newPage(); page.on('pageerror', e => errors.push('pageerror: ' + e.message)); page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); }); await old.close(); await page.goto(url || srv.base); await page.waitForTimeout(700); return page; }
  async function playRound(page, id) {
    await startDrill(page, id);
    for (let i = 0; i < 10; i++) {
      const it = await cur(page, i); if (!it) break; await settle(page);
      const cls = await page.evaluate(() => document.querySelector('.s-bot').className);
      if (it.type === 'num') { await typeAns(page, keysFor(it)); await page.locator('.s-act').tap(); }
      else if (/t-mc/.test(cls)) await page.locator('.s-bigc .bc').nth(it.a).tap();
      else await page.locator('.s-area .choice').nth(it.a).tap();
      await page.waitForTimeout(i === 9 ? 100 : 340);
    }
    await page.waitForTimeout(450);
    const fin = await page.evaluate(() => ({ score: (document.querySelector('.result .score') || {}).textContent, act: (document.querySelector('.s-act') || {}).textContent }));
    if (fin.act && !fin.score) { await page.locator('.s-act').tap(); await page.waitForTimeout(300); }
    return page.evaluate(() => (document.querySelector('.result .score') || {}).textContent);
  }

  // ================= 1. first visit: install and what is saved =================
  {
    let { ctx, page, errors } = await fresh();
    await page.goto(srv.base); 
    check('install | worker takes control of the first visit', await controlled(page));
    check('install | worker reports this release', (await swVersion(page)) === V1, await swVersion(page));
    const cm = await cacheMap(page), keys = Object.keys(cm);
    const want = ['index.html'].concat(VERSIONED.map(a => a + '?v=' + V1), STATIC).sort();
    check('install | one cache named after the release', keys.length === 1 && keys[0] === 'pmref-' + V1, keys);
    check('install | the page, the ' + VERSIONED.length + ' versioned files it loads and ' + STATIC.length + ' static files are saved', VERSIONED.length >= 10 && VERSIONED.indexOf('assets/map.js') >= 0 && JSON.stringify(cm[keys[0]]) === JSON.stringify(want), cm[keys[0]]);
    check('install | no update bar on a current page', !(await bar(page)));
    check('install | page runs this release', (await appVersion(page)) === V1);

    // second visit: scripts come from the saved copy, each is compared with the server in the background
    let mark = srv.log.length;
    await page.reload(); await page.waitForTimeout(700);
    const second = srv.log.slice(mark);
    const nav = second.filter(l => l.path === '/philomath-reference/');
    check('revisit | the page is asked from the network once', nav.length === 1, nav);
    const assetHits = second.filter(l => /\?v=/.test(l.path));
    check('revisit | versioned files are only revalidated (conditional requests)', assetHits.length === VERSIONED.length && assetHits.every(l => l.cond), assetHits.map(l => l.path + (l.cond ? ' cond' : ' FULL')));
    check('revisit | still no update bar', !(await bar(page)));

    // ================= 2. offline =================
    srv.set('down');
    await page.goto('about:blank'); await page.goto(srv.base); await page.waitForTimeout(400);
    check('offline | site opens from the saved copy', (await appVersion(page)) === V1 && (await page.locator('#view').textContent()).length > 50);
    await page.reload(); await page.waitForTimeout(400);
    check('offline | reload works', (await appVersion(page)) === V1);
    const score = await playRound(page, 'mult');
    check('offline | a whole round can be played', score === '10 / 10', score);
    await page.goto('about:blank'); await page.goto(srv.base + '#/formulas'); await page.waitForTimeout(400);
    check('offline | deep link opens', (await page.evaluate(() => location.hash)) === '#/formulas' && (await page.locator('#view .frow').count()) > 20);
    await page.goto('about:blank'); await page.goto(srv.base + 'index.html#/must'); await page.waitForTimeout(400);
    check('offline | index.html address opens too', (await appVersion(page)) === V1 && (await page.evaluate(() => location.hash)) === '#/must');
    await page.goto('about:blank'); await page.goto(srv.base + '?source=pwa#/practice'); await page.waitForTimeout(400);
    check('offline | address with a query opens too', (await appVersion(page)) === V1 && (await page.evaluate(() => location.hash)) === '#/practice');
    check('offline | no script errors', errors.filter(quiet).length === 0, errors.filter(quiet).slice(0, 3));

    // ================= 3. a network that never answers =================
    srv.set('hang');
    await page.goto('about:blank');
    const t0 = Date.now();
    await page.goto(srv.base, { timeout: 15000 }); await page.waitForFunction(() => window.PM && document.querySelector('#view').children.length > 0, null, { timeout: 8000 }).catch(() => {});
    const took = Date.now() - t0;
    check('stalled network | site opens from the saved copy within about 3 seconds', (await appVersion(page)) === V1 && took > 2500 && took < 5000, took + ' ms');
    srv.set('up');
    await page.reload(); await page.waitForTimeout(500);
    check('back online | reload works', (await appVersion(page)) === V1 && !(await bar(page)));

    // ================= 4. files edited without a new version =================
    srv.root = NOBUMP;
    page = await revisit(ctx, page, null, errors);
    const first = await page.evaluate(() => ({ meta: !!document.querySelector('meta[name="pm-test"]'), edited: window.__edited || 0 }));
    check('unbumped edit | the page itself is fresh at once', first.meta === true, first);
    page = await revisit(ctx, page, null, errors);
    const again = await page.evaluate(() => ({ meta: !!document.querySelector('meta[name="pm-test"]'), edited: window.__edited || 0 }));
    check('unbumped edit | the changed script arrives by the next visit', again.edited === 1, { first, again });
    check('unbumped edit | no update bar (same version)', !(await bar(page)));
    srv.set('down');
    await page.goto('about:blank'); await page.goto(srv.base); await page.waitForTimeout(400);
    const off = await page.evaluate(() => ({ meta: !!document.querySelector('meta[name="pm-test"]'), edited: window.__edited || 0, v: window.PM && PM.version }));
    check('unbumped edit | offline copy has the edited page and script', off.meta && off.edited === 1 && off.v === V1, off);
    srv.set('up'); srv.root = REPO;
    page = await revisit(ctx, page, null, errors); page = await revisit(ctx, page, null, errors);
    const back = await page.evaluate(() => ({ meta: !!document.querySelector('meta[name="pm-test"]'), edited: window.__edited || 0 }));
    check('unbumped edit | reverting the files is picked up the same way', !back.meta && back.edited === 0, back);

    // ================= 5a. a new release while the old page stays open =================
    srv.root = NEXT;
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()));
    const gotBar = await page.waitForFunction(() => { const b = document.getElementById('updbar'); return !!b && getComputedStyle(b).display !== 'none'; }, null, { timeout: 8000 }).then(() => true, () => false);
    check('new release | an open, older page is told "A new version is ready"', gotBar && (await appVersion(page)) === V1, await page.evaluate(() => (document.getElementById('updbar') || {}).textContent));
    check('new release | the new worker serves the new release', (await swVersion(page)) === V2, await swVersion(page));
    await page.locator('#updbar button').tap(); await page.waitForTimeout(800);
    check('new release | Reload brings the new release', (await appVersion(page)) === V2 && !(await bar(page)), await appVersion(page));
    const cm2 = await waitCaches(page, 'pmref-' + V2);
    check('new release | the old cache is gone, the new one is complete', Object.keys(cm2).length === 1 && Object.keys(cm2)[0] === 'pmref-' + V2 && cm2['pmref-' + V2].length === SAVED, Object.keys(cm2).map(k => k + ':' + cm2[k].length));
    srv.set('down');
    await page.goto('about:blank'); await page.goto(srv.base); await page.waitForTimeout(400);
    check('new release | offline it is the new release', (await appVersion(page)) === V2);
    srv.set('up');
    check('lifecycle | no script errors', errors.filter(quiet).length === 0, errors.filter(quiet).slice(0, 3));
    await ctx.close();
  }

  // ================= 5b. a new release, page simply reopened =================
  {
    srv.root = REPO; srv.set('up');
    const { ctx, page, errors } = await fresh();
    await page.goto(srv.base); await controlled(page);
    await page.goto(srv.base + '#/practice'); await page.waitForTimeout(200);
    srv.root = NEXT;
    await page.goto('about:blank'); await page.goto(srv.base + '#/practice'); await page.waitForTimeout(300);
    check('reopen after release | the new release shows on the first load', (await appVersion(page)) === V2, await appVersion(page));
    check('reopen after release | new worker takes over', await waitVersion(page, V2));
    await page.waitForTimeout(300);
    check('reopen after release | no update bar, nothing to do', !(await bar(page)));
    const cm = await waitCaches(page, 'pmref-' + V2);
    check('reopen after release | only the new cache remains and is complete', Object.keys(cm).length === 1 && cm['pmref-' + V2] && cm['pmref-' + V2].length === SAVED, Object.keys(cm).map(k => k + ':' + cm[k].length));
    // a release whose files do not all arrive must not replace a working one
    srv.root = REPO;
    srv.set('up', u => /assets\/play\.js/.test(u.pathname) ? 'down' : null);
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then(r => r.update()).catch(() => {}));
    await page.waitForTimeout(1500);
    check('broken download | a release that cannot be fetched completely is not installed', (await swVersion(page)) === V2 && srv.count(/play\.js/, 0) > 0 && srv.log.some(l => l.verdict === 'down'), await swVersion(page));
    const cm3 = await cacheMap(page);
    check('broken download | nothing half-saved is left behind', Object.keys(cm3).length === 1 && cm3['pmref-' + V2].length === SAVED, Object.keys(cm3).map(k => k + ':' + cm3[k].length));
    srv.set('down');
    await page.goto('about:blank'); await page.goto(srv.base); await page.waitForTimeout(400);
    check('broken download | the working release still opens offline', (await appVersion(page)) === V2);
    srv.set('up');
    check('reopen after release | no script errors', errors.filter(quiet).length === 0, errors.filter(quiet).slice(0, 3));
    await ctx.close();
  }

  await browser.close(); await srv.close();
  process.exit(summary() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
