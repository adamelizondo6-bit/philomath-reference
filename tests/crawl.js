// Click-through crawl: visit every internal link reachable from the main screens and confirm it lands where it says.
const { chromium } = require('playwright');
const base = process.env.PM_BASE || require('url').pathToFileURL(require('path').resolve(__dirname, '..', 'index.html')).href;
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(base + '#/'); await page.waitForTimeout(300);
  const seen = new Set(), queue = ['#/'], redirects = [], blank = [], overflow = [];
  let visited = 0;
  while (queue.length && visited < 2500) {
    const h = queue.shift(); if (seen.has(h)) continue; seen.add(h); visited++;
    await page.evaluate(h => { location.hash = h; }, h); await page.waitForTimeout(25);
    const info = await page.evaluate(() => ({ hash: location.hash || '#/', text: (document.querySelector('#view') || document.body).innerText.trim().length, links: [...document.querySelectorAll('#view a[href^="#/"], nav#side a[href^="#/"], #tabbar a[href^="#/"]')].map(a => a.getAttribute('href')), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, playing: document.body.classList.contains('playing') }));
    if (info.hash !== h) redirects.push(h + ' -> ' + info.hash);
    if (info.text < 20) blank.push(h);
    if (info.sw > info.cw + 1) overflow.push(h + ' ' + info.sw);
    for (const l of info.links) if (!seen.has(l)) queue.push(l);
  }
  const kinds = {}; for (const h of seen) { const k = h.replace(/^#\/(num|lin|log)\/[^/]+\/f\/.*/, '#/<page>/f/*').replace(/^#\/map\/(f|p|r)\/.*/, '#/map/$1/*').replace(/^#\/(num|lin|log)\/.*/, '#/<page>').replace(/^#\/sec\/.*/, '#/sec/*').replace(/^#\/formulas\/.*/, '#/formulas/*').replace(/\/[a-z0-9-]+\/play$/, '/*/play').replace(/^#\/practice\/(drill|grid|set)\/[a-z0-9-]+$/, '#/practice/$1/*').replace(/^#\/must\/(g|quiz|cards)\/.*/, '#/must/$1/*'); kinds[k] = (kinds[k] || 0) + 1; }
  console.log(JSON.stringify({ visited, kinds, redirects, blank, overflow, errors: errors.slice(0, 10) }, null, 1));
  await browser.close();
  const bad = redirects.length + blank.length + overflow.length + errors.length;
  console.log(bad ? '\n0 passed, 1 failed' : '\n1 passed, 0 failed');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
