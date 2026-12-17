// Formula map: the overview, moving and zooming with fingers, buttons, mouse and keys, opening a
// lesson and coming back to the same place, and the ways in from the rest of the site.
const L = require('./lib');
const { check, open, goto, touch } = L;
const VP = { width: 390, height: 664 };
const SEEN = () => { try { const s = JSON.parse(localStorage.getItem('pmref.v1') || '{}'); if (!s.map) { s.map = { hint: 1 }; localStorage.setItem('pmref.v1', JSON.stringify(s)); } } catch (e) {} }; // hint already dismissed
const info = page => page.evaluate(() => {
  const e = document.querySelector('.fm-scroll'), i = PM.ext.mapInfo(), r = e ? e.getBoundingClientRect() : null, on = document.querySelector('.fm-chip.on');
  return {
    hash: location.hash || '#/', cols: i.columns, s: i.scale, far: i.far, over: i.over, min: i.min, read: i.read, w: i.w, h: i.h, live: i.live, area: i.view ? i.view.r : null,
    x: e ? e.scrollLeft : 0, y: e ? e.scrollTop : 0, cw: e ? e.clientWidth : 0, ch: e ? e.clientHeight : 0, sw: e ? e.scrollWidth : 0, sh: e ? e.scrollHeight : 0,
    box: r ? [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] : null,
    winY: Math.round(window.scrollY), docH: document.documentElement.scrollHeight, winH: window.innerHeight, docW: document.documentElement.scrollWidth, winW: document.documentElement.clientWidth,
    mapping: document.body.classList.contains('mapping'), stage: !!document.querySelector('#view .fm-stage'), on: on ? on.getAttribute('data-r') : null, len: history.length
  };
});
const rect = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; }, sel);
const nav = async (page, hash, wait) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(wait || 200); };
const back = async page => { await page.goBack().catch(() => {}); await page.waitForTimeout(300); };
const fwd = async page => { await page.goForward().catch(() => {}); await page.waitForTimeout(300); };
const near = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 2 : tol);
const inside = (r, box, pad) => r && r.cx > box[0] + (pad || 0) && r.cx < box[0] + box[2] - (pad || 0) && r.cy > box[1] + (pad || 0) && r.cy < box[1] + box[3] - (pad || 0);
const pulsing = page => page.evaluate(() => [...document.querySelectorAll('.fm-card.fm-pulse, .fm-card.fm-pulse-soft')].map(e => e.getAttribute('data-f')));
const settle = page => page.waitForTimeout(520); // a glide takes about a third of a second
// one finger dragged from a to b in small steps, the way a thumb moves
async function drag(cdp, a, b, steps) {
  steps = steps || 8;
  await touch(cdp, 'touchStart', [{ x: a.x, y: a.y, id: 1 }]);
  for (let i = 1; i <= steps; i++) { await touch(cdp, 'touchMove', [{ x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps, id: 1 }]); await new Promise(r => setTimeout(r, 16)); }
  await touch(cdp, 'touchEnd', []);
}
// two fingers around (cx, cy), from d0 apart to d1 apart, the middle moving by (mx, my) on the way
async function pinch(cdp, cx, cy, d0, d1, mx, my, steps) {
  steps = steps || 10; mx = mx || 0; my = my || 0;
  const at = k => { const d = d0 + (d1 - d0) * k, x = cx + mx * k, y = cy + my * k; return [{ x: x - d / 2, y: y, id: 1 }, { x: x + d / 2, y: y, id: 2 }]; };
  await touch(cdp, 'touchStart', [at(0)[0]]);
  await touch(cdp, 'touchStart', at(0));
  for (let i = 1; i <= steps; i++) { await touch(cdp, 'touchMove', at(i / steps)); await new Promise(r => setTimeout(r, 20)); }
  await touch(cdp, 'touchEnd', [at(1)[0]]);
  await touch(cdp, 'touchEnd', []);
}

(async () => {
  const browser = await L.chromium.launch();

  // ---------- A. the whole map ----------
  {
    const { ctx, page, errors } = await open(browser, VP);
    await goto(page, '#/map', 500);
    let s = await info(page);
    const d = await page.evaluate(() => {
      const sheet = [...document.getElementById('tpl-formulas').content.querySelectorAll('.frow')].map(r => r.id.replace(/^f-/, ''));
      const cards = [...document.querySelectorAll('.fm-card')].map(c => c.getAttribute('data-f'));
      const regions = [...document.querySelectorAll('.fm-region')];
      const sc = document.querySelector('.fm-scroll').getBoundingClientRect();
      return {
        sheet: sheet.length, cards: cards.length, unique: new Set(cards).size, missing: sheet.filter(x => cards.indexOf(x) < 0), extra: cards.filter(x => sheet.indexOf(x) < 0),
        regions: regions.length, hues: new Set(regions.map(r => r.style.getPropertyValue('--h').trim())).size,
        widths: regions.map(r => Math.round(r.getBoundingClientRect().width)),
        labelsShown: regions.filter(r => getComputedStyle(r.querySelector('.fm-big')).display !== 'none').length,
        cardsHidden: regions.filter(r => getComputedStyle(r.querySelector('.fm-group')).visibility === 'hidden').length,
        labelSpill: regions.filter(r => { const b = r.querySelector('.fm-big b'); return b.scrollWidth > r.clientWidth + 1 || b.getBoundingClientRect().height > r.getBoundingClientRect().height; }).map(r => r.getAttribute('data-r')),
        labelPx: Math.round(parseFloat(getComputedStyle(regions[0].querySelector('.fm-big b')).fontSize) * PM.ext.mapInfo().scale * 10) / 10,
        hint: !!document.querySelector('.fm-hint'), chips: document.querySelectorAll('.fm-bar .fm-chip').length,
        firstTop: Math.round(regions[0].getBoundingClientRect().top - sc.top), title: document.title, side: !!document.querySelector('nav#side a.top[href="#/map"]'),
        colours: new Set(regions.map(r => getComputedStyle(r).backgroundColor)).size
      };
    });
    check('A1 opens on the whole map, zoomed out', s.far && s.live && s.mapping && s.stage && near(s.s, s.over, 0.0005) && s.x === 0 && s.y === 0, s);
    check('A2 every formula on the sheet is on the map exactly once', d.sheet === 342 && d.cards === d.sheet && d.unique === d.cards && !d.missing.length && !d.extra.length, d);
    check('A3 25 areas, each in its own colour', d.regions === 25 && d.hues === 25 && d.colours === 25 && d.chips === 25, d);
    check('A4 zoomed out, each area shows its name and hides its cards', d.labelsShown === 25 && d.cardsHidden === 25 && !d.labelSpill.length && d.labelPx >= 10, d);
    check('A5 on a phone the whole map spans the screen width, with nothing to scroll sideways', s.sw <= s.cw + 1 && Math.min.apply(null, d.widths) >= 56 && s.cols >= 5, [s, d.widths]);
    check('A6 the page behind the map cannot scroll', s.winY === 0 && s.docH <= s.winH + 1 && s.docW <= s.winW + 1, s);
    check('A7 the map fills the space between the header and the tab bar', s.box[0] === 0 && s.box[2] === 390 && s.box[1] > 80 && s.box[1] < 110 && s.box[1] + s.box[3] > 590 && s.box[1] + s.box[3] <= 664 - 50, s.box);
    check('A8 first visit shows how to use it', d.hint && d.title.indexOf('Formula map') === 0 && d.side, d);
    const hintBox = await rect(page, '.fm-hint'), ctl = await rect(page, '.fm-ctl');
    check('A9 the hint does not cover the zoom buttons', hintBox && ctl && hintBox.y + hintBox.h < ctl.y, [hintBox, ctl]);
    const cdpA = await ctx.newCDPSession(page);
    await pinch(cdpA, hintBox.cx, hintBox.cy, 40, 160, 0, 0); await page.waitForTimeout(200);
    const hz = await page.evaluate(() => ({ page: window.visualViewport ? window.visualViewport.scale : 1, hint: !!document.querySelector('.fm-hint'), win: window.scrollY }));
    check('A9b a pinch on the hint does not zoom the page or close the hint', hz.page === 1 && hz.hint && hz.win === 0, hz);
    await page.locator('.fm-hint button').tap(); await page.waitForTimeout(100);
    await page.reload(); await page.waitForTimeout(500);
    check('A10 "Got it" closes the hint for good', !(await page.evaluate(() => !!document.querySelector('.fm-hint'))));
    check('A no script errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- B. moving and zooming with fingers and buttons ----------
  {
    const { ctx, page, cdp, errors } = await open(browser, VP, { init: SEEN });
    await goto(page, '#/map', 500);
    await page.locator('.fm-region[data-r="sets"]').tap({ position: { x: 20, y: 20 } }); await settle(page);
    let s = await info(page), r = await rect(page, '.fm-region[data-r="sets"]');
    check('B1 tapping an area on the whole map opens it at reading size', !s.far && near(s.s, s.read, 0.001) && s.on === 'sets' && s.area === 'sets' && near(r.y, s.box[1] + 8, 3) && near(r.cx, 195, 3) && r.w > 370 && r.w <= 390, [s, r]);
    const chip = await rect(page, '.fm-chip.on');
    check('B2 its chip is lit and scrolled into view', chip && chip.x >= 0 && chip.x + chip.w <= 390, chip);
    const fontPx = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.fm-card span')).fontSize) * PM.ext.mapInfo().scale);
    check('B3 formulas are readable at that size', fontPx >= 11.5, fontPx);
    // one finger: down, sideways and diagonally; the page behind stays put
    // (a phone browser keeps a nearly straight drag on its axis, so the diagonal one is a true diagonal)
    const before = await info(page);
    await drag(cdp, { x: 200, y: 500 }, { x: 200, y: 300 }); await page.waitForTimeout(700);
    let s1 = await info(page);
    await drag(cdp, { x: 320, y: 400 }, { x: 120, y: 400 }); await page.waitForTimeout(700);
    let s2 = await info(page);
    check('B4 one finger scrolls the map down and sideways', s1.y > before.y + 150 && near(s1.x, before.x, 1) && s2.x > s1.x + 150 && near(s2.y, s1.y, 1) && s2.winY === 0 && JSON.stringify(s2.box) === JSON.stringify(before.box) && near(s2.s, before.s, 1e-9), [before, s1, s2]);
    await drag(cdp, { x: 110, y: 290 }, { x: 310, y: 500 }); await page.waitForTimeout(700);
    const s3 = await info(page);
    check('B5 and diagonally, both directions at once', s3.x < s2.x - 120 && s3.y < s2.y - 120, [s2, s3]);
    // pinch out around a card: the card stays under the fingers
    await nav(page, '#/map/f/two-overlapping-sets', 300);
    let c0 = await rect(page, '.fm-card[data-f="two-overlapping-sets"]'); s = await info(page);
    await pinch(cdp, c0.cx, c0.cy, 80, 150, 0, 0); await page.waitForTimeout(200);
    let c1 = await rect(page, '.fm-card[data-f="two-overlapping-sets"]'), sA = await info(page);
    check('B6 pinching out zooms in around the fingers', near(sA.s / s.s, 150 / 80, 0.04) && near(c1.cx, c0.cx, 3) && near(c1.cy, c0.cy, 3) && near(c1.w / c0.w, 150 / 80, 0.04), [s.s, sA.s, c0, c1]);
    // pinch while the fingers travel: the card follows the middle of the two fingers
    await pinch(cdp, c1.cx, c1.cy, 150, 110, -40, 60); await page.waitForTimeout(200);
    let c2 = await rect(page, '.fm-card[data-f="two-overlapping-sets"]'), sB = await info(page);
    check('B7 pinching in while moving zooms out and follows the fingers', near(sB.s / sA.s, 110 / 150, 0.04) && near(c2.cx, c1.cx - 40, 4) && near(c2.cy, c1.cy + 60, 4), [sA.s, sB.s, c1, c2]);
    check('B8 zoom never goes past the limit', (await (async () => { await pinch(cdp, 195, 380, 60, 330, 0, 0); await pinch(cdp, 195, 380, 60, 330, 0, 0); await page.waitForTimeout(150); return (await info(page)).s; })()) <= 1.9 + 1e-9);
    // pinch far in: the area names take over, and the zoom stops at the smallest size
    await pinch(cdp, 195, 380, 330, 40, 0, 0); await pinch(cdp, 195, 380, 330, 40, 0, 0); await pinch(cdp, 195, 380, 330, 40, 0, 0); await page.waitForTimeout(200);
    s = await info(page);
    check('B9 pinching all the way in shows the area names and stops at the smallest size', s.far && near(s.s, s.min, 1e-6) && s.winY === 0, s);
    check('B10 the browser did not zoom the page itself', (await page.evaluate(() => window.visualViewport ? window.visualViewport.scale : 1)) === 1);
    // two fingers that land on the chips or on the zoom buttons zoom the map too, and never the page
    const pageZoom = () => page.evaluate(() => window.visualViewport ? window.visualViewport.scale : 1);
    await nav(page, '#/map/r/sets', 300);
    const barBox = await rect(page, '.fm-bar'), p0 = await info(page);
    await pinch(cdp, barBox.cx, barBox.cy, 60, 180, 0, 0); await page.waitForTimeout(200); // a pinch this wide used to zoom the whole page
    const p1 = await info(page), pz1 = await pageZoom();
    check('B10b a pinch on the chips zooms the map, not the page', pz1 === 1 && near(p0.s, p0.read, 0.001) && p1.s > p0.s * 1.9 && p1.s <= 1.9 + 1e-9 && p1.hash === p0.hash && p1.winY === 0 && JSON.stringify(p1.box) === JSON.stringify(p0.box), [p0.s, p1.s, pz1, p1.hash]);
    await nav(page, '#/map/r/lists', 300);
    const ctlBox = await rect(page, '.fm-ctl'), q0 = await info(page);
    await pinch(cdp, ctlBox.cx, ctlBox.cy, 40, 160, -60, 0); await page.waitForTimeout(200);
    const q1 = await info(page), pz2 = await pageZoom();
    check('B10c a pinch on the zoom buttons zooms the map, not the page, and presses no button', pz2 === 1 && near(q0.s, q0.read, 0.001) && q1.s > q0.s * 1.9 && q1.s <= 1.9 + 1e-9 && q1.hash === q0.hash && q1.winY === 0, [q0.s, q1.s, pz2, q1.hash]);
    // one finger on the header and one on the map, in either order: the page still does not zoom
    await nav(page, '#/map/r/prob', 300);
    const h0 = await info(page);
    const split = async (first, second) => {
      const at = (pt, k) => ({ x: pt.x + pt.dx * k, y: pt.y + pt.dy * k, id: pt.id });
      await touch(cdp, 'touchStart', [at(first, 0)]);
      await touch(cdp, 'touchStart', [at(first, 0), at(second, 0)]);
      for (let i = 1; i <= 8; i++) { await touch(cdp, 'touchMove', [at(first, i / 8), at(second, i / 8)]); await new Promise(r => setTimeout(r, 20)); }
      await touch(cdp, 'touchEnd', [at(second, 1)]); await touch(cdp, 'touchEnd', []); await page.waitForTimeout(250);
    };
    const onHead = { x: 150, y: 24, dx: -30, dy: 0, id: 1 }, onMap = { x: 250, y: 380, dx: 40, dy: 170, id: 2 };
    await split(onHead, onMap);
    const h1 = await info(page), pz3 = await pageZoom();
    await split(Object.assign({}, onMap, { id: 1 }), Object.assign({}, onHead, { id: 2 }));
    const h2 = await info(page), pz4 = await pageZoom();
    check('B10d one finger on the header and one on the map never zooms the page', pz3 === 1 && pz4 === 1 && h1.s > h0.s * 1.2 && h2.hash === h0.hash && h2.winY === 0 && h2.mapping, [h0.s, h1.s, h2.s, pz3, pz4, h2.hash]);
    // buttons
    await nav(page, '#/map/r/pct', 300); s = await info(page);
    const mid0 = await page.evaluate(() => { const sc = document.querySelector('.fm-scroll').getBoundingClientRect(); const e = document.elementFromPoint(sc.left + sc.width / 2, sc.top + sc.height / 2); const c = e && e.closest('.fm-region'); return c ? c.getAttribute('data-r') : null; });
    await page.locator('.fm-ctl button[aria-label="Zoom in"]').tap(); await page.waitForTimeout(350);
    let z = await info(page);
    check('B11 + zooms in on the middle of the screen', near(z.s / s.s, 1.35, 0.01) && z.area === s.area && mid0 === 'pct', [s.s, z.s, z.area, mid0]);
    await page.locator('.fm-ctl button[aria-label="Zoom out"]').tap(); await page.waitForTimeout(350);
    await page.locator('.fm-ctl button[aria-label="Zoom out"]').tap(); await page.waitForTimeout(350);
    z = await info(page);
    check('B12 \u2212 zooms out', near(z.s * 1.35, s.s, 0.01) && z.area === s.area, [s.s, z.s]);
    await nav(page, '#/map/r/work', 300); const w0 = await info(page);
    await page.locator('.fm-ctl button[aria-label="Whole map"]').tap(); await settle(page);
    z = await info(page);
    check('B13 the whole-map button zooms all the way out', z.far && near(z.s, z.over, 0.0005) && z.on === null, z);
    await page.locator('.fm-ctl button[aria-label="Whole map"]').tap(); await settle(page);
    z = await info(page);
    check('B14 pressed again it returns to where you were reading', !z.far && near(z.s, w0.s, 0.001) && near(z.x, w0.x, 3) && near(z.y, w0.y, 3) && z.on === 'work', [w0, z]);
    // the bar of areas
    await page.evaluate(() => { document.querySelector('.fm-bar').scrollLeft = 0; });
    await page.locator('.fm-chip[data-r="seq"]').tap(); await settle(page);
    z = await info(page); r = await rect(page, '.fm-region[data-r="seq"]');
    check('B15 a chip in the bar goes to its area', z.on === 'seq' && near(r.y, z.box[1] + 8, 3) && near(z.s, z.read, 0.001), [z, r]);
    // links between areas
    const link = await page.evaluate(() => { const b = document.querySelector('.fm-region[data-r="seq"] .fm-rc'); return b ? b.getAttribute('data-r') : null; });
    const hashWas = z.hash;
    await page.locator('.fm-region[data-r="seq"] .fm-rc').first().tap(); await settle(page);
    z = await info(page); r = await rect(page, '.fm-region[data-r="' + link + '"]');
    check('B16 "Connects to" in an area heading goes to that area', link && z.on === link && z.hash === hashWas && near(r.y, z.box[1] + 8, 3), [link, z.on, z.hash, r]);
    await nav(page, '#/map/r/sets', 300);
    const jump = await page.evaluate(() => { const a = document.querySelector('.fm-region[data-r="sets"] .fm-jump'); return a ? { f: a.getAttribute('data-f'), text: a.textContent, colour: getComputedStyle(a).backgroundColor, own: getComputedStyle(a.closest('.fm-region')).backgroundColor } : null; });
    await page.locator('.fm-region[data-r="sets"] .fm-jump').first().tap(); await settle(page);
    z = await info(page); r = await rect(page, '.fm-card[data-f="' + jump.f + '"]');
    const ring = await pulsing(page);
    check('B17 a link under a group flies to the linked formula and rings it', z.hash === '#/map/r/sets' && z.area !== 'sets' && inside(r, z.box, 4) && ring.length === 1 && ring[0] === jump.f && jump.colour !== jump.own && jump.text.length > 20, [jump, z.area, r, ring]);
    // the small map
    const m0 = await page.evaluate(() => getComputedStyle(document.querySelector('.fm-mini')).opacity);
    await page.waitForTimeout(2300);
    const m1 = await page.evaluate(() => getComputedStyle(document.querySelector('.fm-mini')).opacity);
    await drag(cdp, { x: 200, y: 450 }, { x: 200, y: 330 }); await page.waitForTimeout(250);
    const m2 = await page.evaluate(() => { const m = document.querySelector('.fm-mini'), v = document.querySelector('.fm-mini-v').getBoundingClientRect(), b = document.querySelector('.fm-mini-in').getBoundingClientRect(); return { o: getComputedStyle(m).opacity, in: v.left >= b.left - 1 && v.right <= b.right + 1 && v.top >= b.top - 1 && v.bottom <= b.bottom + 1 && v.width > 2 && v.height > 2, blocks: document.querySelectorAll('.fm-mini-in i').length }; });
    check('B18 the small map shows while the map moves and steps aside afterwards', +m0 > 0.9 && +m1 < 0.05 && +m2.o > 0.5 && m2.in && m2.blocks === 25, [m0, m1, m2]);
    check('B no script errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- C. into a lesson and back to the same place ----------
  {
    const { ctx, page, cdp, errors } = await open(browser, VP, { init: SEEN });
    await goto(page, '#/', 200);
    const home = await page.evaluate(() => { const cards = [...document.querySelectorAll('#view a.card.feat')], tab = document.getElementById('tabbar').getBoundingClientRect(); return { n: cards.length, fits: cards.every(c => { const r = c.getBoundingClientRect(); return r.top > 0 && r.bottom <= tab.top; }) }; });
    await page.locator('#view a.card.feat[href="#/map"]').tap(); await page.waitForTimeout(500);
    let s = await info(page);
    check('C1 the home screen has a card that opens the map', s.hash === '#/map' && s.far && s.live && home.n === 4 && home.fits, [s, home]);
    await page.locator('.fm-region[data-r="lists"]').tap({ position: { x: 20, y: 20 } }); await settle(page);
    await drag(cdp, { x: 200, y: 480 }, { x: 170, y: 300 }); await page.waitForTimeout(700);
    const card = await page.evaluate(() => {
      const sc = document.querySelector('.fm-scroll').getBoundingClientRect();
      const c = [...document.querySelectorAll('.fm-card')].find(c => { const r = c.getBoundingClientRect(); return r.top > sc.top + 30 && r.bottom < sc.bottom - 170 && r.left > 8 && r.right < 382; });
      if (!c) return null; const r = c.getBoundingClientRect();
      return { f: c.getAttribute('data-f'), href: c.getAttribute('href'), name: c.querySelector('b').textContent, formula: c.querySelector('span').textContent, x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    const m0 = await info(page);
    await page.touchscreen.tap(card.x, card.y); await page.waitForTimeout(350);
    let p = await page.evaluate(() => { const b = document.querySelector('#view .fpin'); return { hash: location.hash, pin: !!b, name: b ? b.querySelector('b').textContent : '', formula: b ? b.querySelector('.fform').textContent : '', use: b ? b.querySelector('.fuse').textContent.length : 0, first: b ? b.previousElementSibling.tagName : '', y: Math.round(window.scrollY), mapping: document.body.classList.contains('mapping'), stage: !!document.querySelector('.fm-stage'), canScroll: document.documentElement.scrollHeight > window.innerHeight + 100, overflow: getComputedStyle(document.body).overflowY, len: history.length, active: !!document.querySelector('nav#side a.active'), h1: document.querySelector('#view h1').textContent.length }; });
    check('C2 tapping a formula opens its lesson with the formula shown on top', p.hash === card.href && /^#\/(num|lin|log)\/[a-z0-9-]+\/f\//.test(p.hash) && p.pin && p.name === card.name && p.formula.replace(/\s+/g, ' ').trim() === card.formula && p.use > 10 && p.first === 'H1' && p.y === 0, [card, p]);
    check('C3 the lesson is an ordinary page again: it scrolls and the map is gone', !p.mapping && !p.stage && p.canScroll && p.overflow !== 'hidden' && p.active && p.h1 > 3, p);
    await page.evaluate(() => window.scrollTo(0, 400)); await page.waitForTimeout(120);
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(120);
    await page.locator('#view .fpin button').tap(); await page.waitForTimeout(400);
    let m1 = await info(page), ring = await pulsing(page), c1 = await rect(page, '.fm-card[data-f="' + card.f + '"]');
    check('C4 "Back to the map" returns to exactly the same place', m1.hash === '#/map' && m1.live && m1.mapping && near(m1.s, m0.s, 1e-6) && near(m1.x, m0.x, 2) && near(m1.y, m0.y, 2) && near(c1.cx, card.x, 2) && near(c1.cy, card.y, 2) && m1.len === p.len, [m0, m1, c1, card]);
    check('C5 the formula you opened is marked for a moment', ring.length === 1 && ring[0] === card.f, ring);
    await page.touchscreen.tap(card.x, card.y); await page.waitForTimeout(350);
    await back(page); m1 = await info(page);
    check('C6 the browser\u2019s Back does the same', m1.hash === '#/map' && near(m1.s, m0.s, 1e-6) && near(m1.x, m0.x, 2) && near(m1.y, m0.y, 2), [m0, m1]);
    await fwd(page);
    p = await page.evaluate(() => ({ hash: location.hash, pin: !!document.querySelector('#view .fpin') }));
    await back(page); m1 = await info(page);
    check('C7 Forward shows the lesson again, Back the same place on the map', p.hash === card.href && p.pin && m1.hash === '#/map' && near(m1.x, m0.x, 2) && near(m1.y, m0.y, 2), [p, m1]);
    await page.reload(); await page.waitForTimeout(600); m1 = await info(page);
    check('C8 a reload keeps the place', m1.hash === '#/map' && !m1.far && near(m1.s, m0.s, 1e-6) && near(m1.x, m0.x, 3) && near(m1.y, m0.y, 3), [m0, m1]);
    // straight to a lesson address that names a formula, with no map behind it
    await page.evaluate(() => sessionStorage.clear());
    await page.goto('about:blank'); await goto(page, card.href, 300);
    p = await page.evaluate(() => ({ pin: !!document.querySelector('#view .fpin'), chip: !!document.querySelector('#view .fmapc') }));
    await page.locator('#view .fpin button').tap(); await page.waitForTimeout(500);
    m1 = await info(page); c1 = await rect(page, '.fm-card[data-f="' + card.f + '"]'); ring = await pulsing(page);
    check('C9 opened directly, the box still leads to the formula on the map', p.pin && !p.chip && m1.hash === '#/map/f/' + card.f && !m1.far && inside(c1, m1.box, 4) && ring[0] === card.f, [p, m1, c1, ring]);
    // a formula that does not belong to the page: no box, just the lesson
    const other = await page.evaluate(href => { const rows = [...document.getElementById('tpl-formulas').content.querySelectorAll('.frow')]; const r = rows.find(r => r.querySelector('.floc') && r.querySelector('.floc').getAttribute('href') !== href.replace(/\/f\/.*/, '')); return r.id.replace(/^f-/, ''); }, card.href);
    await goto(page, card.href.replace(/\/f\/.*/, '/f/' + other), 300);
    p = await page.evaluate(() => ({ pin: !!document.querySelector('#view .fpin'), chip: !!document.querySelector('#view .fmapc'), h1: !!document.querySelector('#view h1') }));
    check('C10 a formula from another lesson shows no box', !p.pin && p.chip && p.h1, p);
    check('C no script errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- D. ways in ----------
  {
    const { ctx, page, errors } = await open(browser, VP, { init: SEEN });
    await goto(page, '#/formulas', 300);
    let d = await page.evaluate(() => ({ rows: document.querySelectorAll('#view .frow').length, links: document.querySelectorAll('#view .frow .fhead a.fmapl').length, btn: !!document.querySelector('#view a.fmapb[href="#/map"]'), wide: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1, heads: [...document.querySelectorAll('#view .frow .fhead')].filter(h => h.getBoundingClientRect().height > 80).length }));
    check('D1 every row of the formula sheet links to its place on the map', d.rows === 342 && d.links === 342 && d.btn && !d.wide, d);
    await page.evaluate(() => { const r = document.getElementById('f-three-overlapping-sets'); r.scrollIntoView({ block: 'center' }); }); await page.waitForTimeout(150);
    const y0 = await page.evaluate(() => Math.round(window.scrollY));
    await page.locator('#f-three-overlapping-sets a.fmapl').tap(); await page.waitForTimeout(500);
    let s = await info(page), c = await rect(page, '.fm-card[data-f="three-overlapping-sets"]'), ring = await pulsing(page);
    check('D2 a row\u2019s Map link opens the map on that formula, ringed', s.hash === '#/map/f/three-overlapping-sets' && !s.far && near(s.s, s.read, 0.001) && inside(c, s.box, 4) && ring.length === 1 && ring[0] === 'three-overlapping-sets' && s.on === 'sets' && s.winY === 0 && s.box[1] > 80 && s.box[1] < 110, [s, c, ring]);
    await back(page);
    d = await page.evaluate(() => ({ hash: location.hash, y: Math.round(window.scrollY), mapping: document.body.classList.contains('mapping') }));
    check('D3 Back returns to the same row of the sheet', d.hash === '#/formulas' && near(d.y, y0, 2) && y0 > 500 && !d.mapping, [d, y0]);
    // from a lesson
    await nav(page, '#/num/overlapping-sets', 300);
    d = await page.evaluate(() => { const a = document.querySelector('#view .fmapc a'); return a ? { href: a.getAttribute('href'), text: a.textContent, after: a.closest('.fmapc').previousElementSibling.tagName } : null; });
    const pageId = d ? d.href.replace('#/map/p/', '') : '';
    await page.locator('#view .fmapc a').tap(); await page.waitForTimeout(500);
    s = await info(page); ring = await pulsing(page);
    const expect = await page.evaluate(id => [...document.getElementById('tpl-formulas').content.querySelectorAll('.frow')].filter(r => { const a = r.querySelector('.floc'); return a && a.getAttribute('href') === '#/num/' + id; }).map(r => r.id.replace(/^f-/, '')), pageId);
    c = await rect(page, '.fm-card[data-f="' + ring[0] + '"]');
    check('D4 a lesson links to its formulas on the map and all of them are ringed', d && /On the formula map/.test(d.text) && d.after === 'H1' && s.hash === d.href && !s.far && expect.length > 1 && ring.length === expect.length && expect.every(x => ring.indexOf(x) >= 0) && inside(c, s.box, 0), [d, s.hash, expect, ring]);
    // direct addresses
    await goto(page, '#/map/r/prob', 500); s = await info(page); let r = await rect(page, '.fm-region[data-r="prob"]');
    check('D5 an address can name an area', !s.far && s.on === 'prob' && near(r.y, s.box[1] + 8, 3), [s, r]);
    for (const bad of ['#/map/f/no-such-formula', '#/map/r/nowhere', '#/map/p/no-such-page']) {
      await page.evaluate(() => sessionStorage.clear());
      await goto(page, bad, 400); s = await info(page);
      check('D6 an unknown target shows the whole map: ' + bad, s.hash === bad && s.far && s.live && s.stage, s);
    }
    await goto(page, '#/map/nonsense/x', 300);
    check('D7 a malformed map address goes home', (await page.evaluate(() => location.hash)) === '#/');
    // side menu
    await goto(page, '#/must', 200);
    await page.locator('#burger').tap(); await page.waitForTimeout(250);
    await page.locator('nav#side a.top[href="#/map"]').tap(); await page.waitForTimeout(500);
    s = await info(page);
    d = await page.evaluate(() => ({ active: (document.querySelector('nav#side a.top.active') || { getAttribute() { return ''; } }).getAttribute('href'), open: document.body.classList.contains('nav-open'), tab: (document.querySelector('#tabbar a.active') || { getAttribute() { return ''; } }).getAttribute('data-tab'), back: !document.getElementById('hback').classList.contains('hidden') }));
    check('D8 the side menu has the map, and the map belongs to the Reference tab', s.hash === '#/map' && s.live && d.active === '#/map' && !d.open && d.tab === 'ref' && d.back, [s.hash, d]);
    check('D no script errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- E. the rest of the app around the map ----------
  {
    const { ctx, page, cdp, errors } = await open(browser, VP, { init: SEEN });
    await goto(page, '#/', 200);
    await nav(page, '#/map/r/rates', 500);
    await drag(cdp, { x: 220, y: 480 }, { x: 180, y: 250 }); await page.waitForTimeout(700);
    const m0 = await info(page);
    // search
    await page.locator('#sbtn').tap(); await page.waitForTimeout(150);
    await page.locator('#q').fill('median'); await page.waitForTimeout(250);
    let d = await page.evaluate(() => ({ hits: document.querySelectorAll('#view .rhit').length, stage: !!document.querySelector('.fm-stage'), mapping: document.body.classList.contains('mapping'), overflow: getComputedStyle(document.body).overflowY }));
    check('E1 searching from the map shows results on an ordinary page', d.hits > 0 && !d.stage && !d.mapping && d.overflow !== 'hidden', d);
    await page.locator('#qclear').tap(); await page.waitForTimeout(400);
    let s = await info(page);
    check('E2 closing the search puts the map back where it was', s.hash === '#/map/r/rates' && s.live && s.mapping && near(s.s, m0.s, 1e-6) && near(s.x, m0.x, 2) && near(s.y, m0.y, 2), [m0, s]);
    // the search knows the areas of the map
    await page.locator('#sbtn').tap(); await page.waitForTimeout(150);
    await page.locator('#q').fill('overlapping'); await page.waitForTimeout(250);
    const hit = await page.evaluate(() => { const a = [...document.querySelectorAll('#view .rhit')].find(a => /^#\/map\/r\//.test(a.getAttribute('href'))); return a ? { href: a.getAttribute('href'), text: a.textContent } : null; });
    await page.locator('#view .rhit[href="#/map/r/sets"]').tap(); await page.waitForTimeout(500);
    s = await info(page);
    check('E2b a search for an area\u2019s name offers that area of the map', hit && hit.href === '#/map/r/sets' && /Formula map/.test(hit.text) && s.hash === '#/map/r/sets' && s.on === 'sets' && !s.far, [hit, s]);
    await back(page); s = await info(page);
    check('E2c and Back returns to the place you searched from', s.hash === '#/map/r/rates' && near(s.x, m0.x, 2) && near(s.y, m0.y, 2), [m0, s]);
    await fwd(page); s = await info(page);
    check('E2d Forward shows the other place again', s.hash === '#/map/r/sets' && s.on === 'sets', s);
    await back(page);
    await page.reload(); await page.waitForTimeout(600); s = await info(page);
    check('E2e a reload keeps the place even when the address names an area', s.hash === '#/map/r/rates' && near(s.s, m0.s, 1e-6) && near(s.x, m0.x, 3) && near(s.y, m0.y, 3), [m0, s]);
    // tabs
    await page.locator('#tabbar a[data-tab="must"]').tap(); await page.waitForTimeout(250);
    d = await page.evaluate(() => ({ hash: location.hash, mapping: document.body.classList.contains('mapping') }));
    await page.locator('#tabbar a[data-tab="ref"]').tap(); await page.waitForTimeout(450);
    s = await info(page);
    check('E3 leaving for another tab and returning keeps the place', d.hash === '#/must' && !d.mapping && s.hash === '#/map/r/rates' && near(s.s, m0.s, 1e-6) && near(s.x, m0.x, 2) && near(s.y, m0.y, 2), [d, m0, s]);
    // the drawer opens over the map
    await page.locator('#burger').tap(); await page.waitForTimeout(300);
    d = await page.evaluate(() => { const side = document.getElementById('side').getBoundingClientRect(); const e = document.elementFromPoint(60, 300); return { open: document.body.classList.contains('nav-open'), left: side.left, over: !!(e && e.closest('nav#side')) }; });
    await page.touchscreen.tap(375, 300); await page.waitForTimeout(300);
    s = await info(page);
    check('E4 the side menu opens over the map and closes without moving it', d.open && d.left === 0 && d.over && !(await page.evaluate(() => document.body.classList.contains('nav-open'))) && s.live && near(s.x, m0.x, 2) && near(s.y, m0.y, 2), [d, s]);
    // turning the phone
    await page.setViewportSize({ width: 664, height: 390 }); await page.waitForTimeout(400);
    let t = await info(page);
    check('E5 turned sideways, the same area stays in view', t.live && t.area === m0.area && !t.far && t.box[2] === 664 && t.cols !== m0.cols && t.winY === 0, [m0.area, t]);
    await page.setViewportSize(VP); await page.waitForTimeout(400);
    t = await info(page);
    check('E6 and turned back, it is where it was', t.area === m0.area && t.cols === m0.cols && near(t.s, m0.s, 0.001) && near(t.x, m0.x, 6) && near(t.y, m0.y, 6), [m0, t]);
    // turning the phone while the whole map shows: it is the whole map again, refitted
    await page.locator('.fm-ctl button[aria-label="Whole map"]').tap(); await settle(page);
    await page.setViewportSize({ width: 664, height: 390 }); await page.waitForTimeout(400);
    t = await info(page);
    const turned = t.far && near(t.s, t.over, 0.0005) && t.sw <= t.cw + 1 && t.y === 0;
    await page.setViewportSize(VP); await page.waitForTimeout(400);
    t = await info(page);
    check('E6b the whole map stays the whole map when the phone is turned', turned && t.far && near(t.s, t.over, 0.0005) && t.sw <= t.cw + 1, t);
    await page.locator('.fm-ctl button[aria-label="Whole map"]').tap(); await settle(page);
    t = await info(page);
    check('E6c and the place you were reading is still one press away', !t.far && t.area === m0.area && near(t.s, m0.s, 0.001), [m0.area, t]);
    // dark theme
    const light = await page.evaluate(() => getComputedStyle(document.querySelector('.fm-region')).backgroundColor);
    await page.evaluate(() => { PM.store.theme = 'dark'; PM.save(); document.documentElement.setAttribute('data-theme', 'dark'); });
    const dark = await page.evaluate(() => { const r = document.querySelector('.fm-region'), c = r.querySelector('.fm-card'); const lum = v => { const m = v.match(/\d+/g).map(Number); return (0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]) / 255; }; return { bg: getComputedStyle(r).backgroundColor, card: lum(getComputedStyle(c).backgroundColor), text: lum(getComputedStyle(c.querySelector('span')).color), colours: new Set([...document.querySelectorAll('.fm-region')].map(r => getComputedStyle(r).backgroundColor)).size }; });
    check('E7 the dark theme has its own set of colours', dark.bg !== light && dark.card < 0.25 && dark.text > 0.7 && dark.colours === 25, [light, dark]);
    // header back button
    await page.locator('#hback').tap(); await page.waitForTimeout(350);
    check('E8 the header back button leaves the map', (await page.evaluate(() => location.hash)) !== '#/map/r/rates' && !(await page.evaluate(() => document.body.classList.contains('mapping'))));
    check('E no script errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- F. a computer: mouse, wheel and keys ----------
  {
    const { ctx, page, errors } = await open(browser, { width: 1366, height: 800 }, { dsf: 1, mobile: false, touch: false, init: SEEN });
    await goto(page, '#/map', 500);
    let s = await info(page);
    const vis = await page.evaluate(() => { const sc = document.querySelector('.fm-scroll').getBoundingClientRect(); return [...document.querySelectorAll('.fm-region')].filter(r => { const b = r.getBoundingClientRect(); return b.left >= sc.left - 1 && b.right <= sc.right + 1 && b.top >= sc.top - 1 && b.bottom <= sc.bottom + 1; }).length; });
    check('F1 on a wide screen the whole map fits with nothing to scroll', s.far && vis === 25 && s.sw <= s.cw + 1 && s.sh <= s.ch + 1 && s.box[0] === 300 && s.cols >= 9, [s, vis]);
    await page.locator('.fm-region[data-r="sets"]').click({ position: { x: 20, y: 20 } }); await settle(page);
    s = await info(page);
    check('F2 clicking an area opens it at full size', !s.far && s.s === 1 && s.on === 'sets', s);
    // drag with the mouse; the click that ends a drag opens nothing
    const c = await rect(page, '.fm-region[data-r="sets"] .fm-card');
    await page.mouse.move(c.cx, c.cy); await page.mouse.down(); await page.mouse.move(c.cx - 60, c.cy - 40, { steps: 4 }); await page.mouse.move(c.cx - 160, c.cy - 120, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(200);
    let t = await info(page);
    check('F3 dragging with the mouse moves the map and does not open a formula', near(t.x, s.x + 160, 2) && near(t.y, s.y + 120, 2) && t.hash === '#/map', [s, t]);
    // Ctrl + wheel zooms around the pointer
    const c0 = await rect(page, '.fm-region[data-r="sets"] .fm-card');
    await page.mouse.move(c0.cx, c0.cy);
    await page.keyboard.down('Control'); await page.mouse.wheel(0, -120); await page.mouse.wheel(0, -120); await page.keyboard.up('Control'); await page.waitForTimeout(200);
    let u = await info(page); const c1 = await rect(page, '.fm-region[data-r="sets"] .fm-card');
    check('F4 Ctrl + wheel zooms in around the pointer', u.s > t.s * 1.3 && near(c1.cx, c0.cx, 3) && near(c1.cy, c0.cy, 3), [t.s, u.s, c0, c1]);
    await page.mouse.wheel(0, 240); await page.waitForTimeout(200);
    let v = await info(page);
    check('F5 the wheel alone scrolls', near(v.y, u.y + 240, 2) && v.s === u.s, [u, v]);
    // keys
    await page.locator('.fm-scroll').focus();
    await page.keyboard.press('-'); await page.waitForTimeout(350);
    let k = await info(page);
    check('F6 the \u2212 key zooms out', near(k.s * 1.35, v.s, 0.01), [v.s, k.s]);
    await page.keyboard.press('+'); await page.waitForTimeout(350);
    check('F7 the + key zooms in', near((await info(page)).s, v.s, 0.01));
    await page.keyboard.press('0'); await settle(page);
    k = await info(page);
    check('F8 the 0 key shows the whole map', k.far && near(k.s, k.over, 0.0005), k);
    await page.keyboard.press('0'); await settle(page);
    k = await info(page);
    check('F9 and 0 again goes back', !k.far && near(k.s, v.s, 0.01) && near(k.x, v.x, 4) && near(k.y, v.y, 4), [v, k]);
    // a plain click opens the lesson
    await nav(page, '#/map/f/weighted-average', 400);
    const w = await rect(page, '.fm-card[data-f="weighted-average"]');
    await page.mouse.click(w.cx, w.cy); await page.waitForTimeout(300);
    const p = await page.evaluate(() => ({ hash: location.hash, pin: !!document.querySelector('#view .fpin') }));
    check('F10 a click on a formula opens its lesson', /\/f\/weighted-average$/.test(p.hash) && p.pin, p);
    await back(page);
    // the small map is always there with a mouse, and clicking it moves the view
    const mm = await rect(page, '.fm-mini-in'); const before = await info(page);
    const op = await page.evaluate(() => getComputedStyle(document.querySelector('.fm-mini')).opacity);
    await page.mouse.click(mm.x + mm.w * 0.12, mm.y + mm.h * 0.2); await page.waitForTimeout(250);
    const after = await info(page);
    check('F11 clicking the small map jumps to that part', +op === 1 && (Math.abs(after.x - before.x) > 300 || Math.abs(after.y - before.y) > 300) && after.s === before.s, [op, before, after]);
    check('F no script errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- G. other screen sizes ----------
  for (const vp of [{ width: 320, height: 568 }, { width: 360, height: 740 }, { width: 430, height: 932 }, { width: 820, height: 1180 }, { width: 932, height: 430 }]) {
    const { ctx, page, errors } = await open(browser, vp, { init: SEEN, mobile: vp.width < 900 });
    await goto(page, '#/map', 500);
    const s = await info(page);
    const d = await page.evaluate(() => {
      const regions = [...document.querySelectorAll('.fm-region')], sc = document.querySelector('.fm-scroll').getBoundingClientRect();
      return { min: Math.round(Math.min.apply(null, regions.map(r => r.getBoundingClientRect().width))), spill: regions.filter(r => r.querySelector('.fm-big b').scrollWidth > r.clientWidth + 1).length, px: Math.round(parseFloat(getComputedStyle(regions[0].querySelector('.fm-big b')).fontSize) * PM.ext.mapInfo().scale * 10) / 10, ctl: (() => { const c = document.querySelector('.fm-ctl').getBoundingClientRect(); return c.right <= sc.right && c.bottom <= sc.bottom && c.top >= sc.top; })() };
    });
    check('G1 ' + vp.width + '\u00d7' + vp.height + ': whole map readable, ' + s.cols + ' columns', s.far && s.live && s.sw <= s.cw + 1 && d.min >= 50 && !d.spill && d.px >= 10 && d.ctl && s.winY === 0 && s.docW <= s.winW + 1, [s, d]);
    await page.locator('.fm-region[data-r="quad"]').tap({ position: { x: 12, y: 12 } }); await settle(page);
    const t = await info(page), r = await rect(page, '.fm-region[data-r="quad"]');
    const f = await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.fm-card span')).fontSize) * PM.ext.mapInfo().scale);
    check('G2 ' + vp.width + '\u00d7' + vp.height + ': an area opens readable and inside the screen', !t.far && t.on === 'quad' && f >= 9.5 && r.x >= t.box[0] - 1 && r.x + r.w <= t.box[0] + t.box[2] + 1, [t, r, f]);
    check('G ' + vp.width + '\u00d7' + vp.height + ' no script errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  await browser.close();
  process.exit(L.summary() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
