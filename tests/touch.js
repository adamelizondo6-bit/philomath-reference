// Responsiveness: keys act on finger-down, never scroll, accept two fingers, type-ahead, gap taps, vibration.
const L = require('./lib');
const { check, open, goto, startDrill, geo, diffGeo, settle, center, keySel, tapKey, typeAns, cur, entry, keysFor, wrongFor, touch } = L;
const VP = { width: 390, height: 664 };

// Android-style vibration spy, installed before the app loads
const SPY_VIBRATE = () => { window.__vib = []; Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: function (p) { window.__vib.push(p); return true; } }); };
// iPhone-style: no navigator.vibrate; count clicks on a hidden label that wraps a switch
const SPY_SWITCH = () => {
  try { delete Navigator.prototype.vibrate; } catch (e) {}
  Object.defineProperty(Navigator.prototype, 'vibrate', { configurable: true, value: undefined });
  window.__ticks = []; window.__phase = 'idle';
  const orig = HTMLElement.prototype.click;
  HTMLElement.prototype.click = function () {
    if (this.tagName === 'LABEL' && this.firstChild && this.firstChild.hasAttribute && this.firstChild.hasAttribute('switch')) window.__ticks.push({ phase: window.__phase, inHead: this.parentNode === document.head, hidden: this.style.display === 'none', t: Math.round(performance.now()) });
    return orig.apply(this, arguments);
  };
  ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'click'].forEach(n => document.addEventListener(n, () => { window.__phase = n; }, true));
};

(async () => {
  const browser = await L.chromium.launch();

  // ---------- 1. acts on finger-down ----------
  {
    const { ctx, page, cdp, errors } = await open(browser, VP);
    await startDrill(page, 'mult');
    const p5 = await center(page, keySel('5'));
    await touch(cdp, 'touchStart', [{ x: p5.x, y: p5.y }]);
    const during = await page.evaluate(() => ({ entry: document.querySelector('.s-tin').textContent, down: document.querySelector('.s-keys .k[aria-label="5"]').classList.contains('down') }));
    check('key acts while the finger is still down (no wait for release)', during.entry === '5', during);
    check('key shows a pressed state at once', during.down === true, during);
    await touch(cdp, 'touchEnd', []);
    await page.waitForTimeout(400);
    check('one tap gives exactly one digit (no ghost click)', await entry(page) === '5', await entry(page));
    await settle(page);
    check('pressed state clears after release', await page.evaluate(() => !document.querySelector('.stage .down')));

    // ---------- 2. a finger that drifts on a key ----------
    const g0 = await geo(page);
    const p8 = await center(page, keySel('8'));
    await touch(cdp, 'touchStart', [{ x: p8.x, y: p8.y }]);
    for (let i = 1; i <= 8; i++) await touch(cdp, 'touchMove', [{ x: p8.x + i, y: p8.y - i * 7 }]);
    await touch(cdp, 'touchEnd', []);
    await page.waitForTimeout(250); await settle(page);
    const g1 = await geo(page);
    check('dragging on a key registers the key once', await entry(page) === '58', await entry(page));
    check('dragging on a key does not scroll or move anything', g1.scroll.join() === '0,0,0,0' && diffGeo(g0, g1).length === 0, [g1.scroll, diffGeo(g0, g1).slice(0, 2)]);
    // drag on the question area, the top bar and the display
    for (const sel of ['.s-area', '.s-bar', '.s-tinwrap']) {
      const c = await center(page, sel);
      await touch(cdp, 'touchStart', [{ x: c.x, y: c.y }]);
      for (let i = 1; i <= 8; i++) await touch(cdp, 'touchMove', [{ x: c.x, y: c.y - i * 9 }]);
      await touch(cdp, 'touchEnd', []);
      await touch(cdp, 'touchStart', [{ x: c.x, y: c.y }]);
      for (let i = 1; i <= 8; i++) await touch(cdp, 'touchMove', [{ x: c.x, y: c.y + i * 9 }]);
      await touch(cdp, 'touchEnd', []);
    }
    await page.waitForTimeout(250);
    const g2 = await geo(page);
    check('dragging on the question, bar or display moves nothing', g2.scroll.join() === '0,0,0,0' && diffGeo(g0, g2).length === 0, [g2.scroll, diffGeo(g0, g2).slice(0, 2)]);
    check('those drags typed nothing', await entry(page) === '58', await entry(page));

    // ---------- 3. two fingers ----------
    await tapKey(page, 'back'); await tapKey(page, 'back');
    const a = await center(page, keySel('1')), b = await center(page, keySel('2'));
    await touch(cdp, 'touchStart', [{ x: a.x, y: a.y, id: 1 }]);
    await touch(cdp, 'touchStart', [{ x: a.x, y: a.y, id: 1 }, { x: b.x, y: b.y, id: 2 }]);
    await touch(cdp, 'touchEnd', [{ x: b.x, y: b.y, id: 2 }]);
    await touch(cdp, 'touchEnd', []);
    await page.waitForTimeout(200);
    check('second finger lands before the first lifts: both digits count', await entry(page) === '12', await entry(page));
    // same key twice, very fast
    await tapKey(page, 'back'); await tapKey(page, 'back');
    const p3 = await center(page, keySel('3'));
    for (let i = 0; i < 3; i++) { await touch(cdp, 'touchStart', [{ x: p3.x, y: p3.y }]); await touch(cdp, 'touchEnd', []); }
    await page.waitForTimeout(150);
    check('three fast taps on one key give three digits', await entry(page) === '333', await entry(page));
    const zoom = await page.evaluate(() => window.visualViewport ? window.visualViewport.scale : 1);
    check('fast taps did not zoom the page', zoom === 1, zoom);

    // ---------- 4. taps in the gaps between keys ----------
    for (let i = 0; i < 3; i++) await tapKey(page, 'back');
    const k5 = await center(page, keySel('5')), k6 = await center(page, keySel('6')), k8 = await center(page, keySel('8'));
    const gapX = (k5.b.x + k5.b.width + k6.b.x) / 2, gapY = (k5.b.y + k5.b.height + k8.b.y) / 2;
    const elAt = await page.evaluate(([x, y]) => document.elementFromPoint(x, y).className, [gapX, k5.y]);
    await page.touchscreen.tap(gapX - 1.5, k5.y); await page.waitForTimeout(80);
    const e1 = await entry(page);
    await page.touchscreen.tap(gapX + 1.5, k5.y); await page.waitForTimeout(80);
    const e2 = await entry(page);
    await page.touchscreen.tap(k5.x, gapY - 1.5); await page.waitForTimeout(80);
    const e3 = await entry(page);
    await page.touchscreen.tap(k5.x, gapY + 1.5); await page.waitForTimeout(80);
    const e4 = await entry(page);
    check('a tap in the gap between two keys goes to the nearer key', elAt === 's-keys' && e1 === '5' && e2 === '56' && e3 === '565' && e4 === '5658', [elAt, e1, e2, e3, e4]);
    // gap between the bottom key row and Check goes to the nearer one; Check with "5658" is simply a wrong answer
    for (let i = 0; i < 4; i++) await tapKey(page, 'back');
    const k0 = await center(page, keySel('0')), act = await center(page, '.s-act');
    const gy = (k0.b.y + k0.b.height + act.b.y) / 2;
    await page.touchscreen.tap(k0.x, gy - 1.5); await page.waitForTimeout(80);
    check('gap just under the 0 key types 0', await entry(page) === '0', await entry(page));
    await tapKey(page, 'back');
    // a tap on the display itself is not a key press
    const tw = await center(page, '.s-tinwrap');
    await page.touchscreen.tap(tw.x, tw.y); await page.waitForTimeout(80);
    check('tapping the answer display types nothing', await entry(page) === '?', await entry(page));

    // ---------- 5. empty Check, then type-ahead ----------
    await page.locator('.s-act').tap(); await page.waitForTimeout(120);
    const st = await page.evaluate(() => ({ sheet: !document.querySelector('.s-sheet').classList.contains('hidden'), info: document.querySelector('.s-info').textContent }));
    check('Check with nothing typed is not counted as wrong', st.sheet === false && /1 \/ 10/.test(st.info), st);
    const it0 = await cur(page, 0), it1 = await cur(page, 1);
    await typeAns(page, keysFor(it0)); await page.locator('.s-act').tap();
    await page.waitForTimeout(40);
    await typeAns(page, keysFor(it1)); // typed during the green flash
    await page.waitForTimeout(100);
    const ta = await page.evaluate(() => ({ entry: document.querySelector('.s-tin').textContent, info: document.querySelector('.s-info').textContent, stem: document.querySelector('.s-stem').textContent }));
    check('digits typed during the "correct" flash go to the next question', ta.entry === keysFor(it1) && /2 \/ 10/.test(ta.info) && ta.stem === it1.q, [ta, keysFor(it1)]);
    // Check pressed during the flash only skips the flash; it must not check the next question empty
    await page.locator('.s-act').tap(); await page.waitForTimeout(30);
    await page.locator('.s-act').tap(); await page.waitForTimeout(350);
    const tb = await page.evaluate(() => ({ info: document.querySelector('.s-info').textContent, sheet: !document.querySelector('.s-sheet').classList.contains('hidden') }));
    check('a second Check tap during the flash does no harm', /3 \/ 10/.test(tb.info) && tb.sheet === false && /\u2713 2/.test(tb.info), tb);
    // wrong answer: a reflex double tap must not dismiss the correction
    const it2 = await cur(page, 2);
    await typeAns(page, wrongFor(it2));
    const pa = await center(page, '.s-act');
    await touch(cdp, 'touchStart', [{ x: pa.x, y: pa.y }]); await touch(cdp, 'touchEnd', []);
    await touch(cdp, 'touchStart', [{ x: pa.x, y: pa.y }]); await touch(cdp, 'touchEnd', []);
    await page.waitForTimeout(120);
    const tc = await page.evaluate(() => ({ info: document.querySelector('.s-info').textContent, sheet: !document.querySelector('.s-sheet').classList.contains('hidden'), act: document.querySelector('.s-act').textContent }));
    check('double tap on Check after a wrong answer keeps the correction on screen', tc.sheet === true && tc.act === 'Next' && /3 \/ 10/.test(tc.info), tc);
    // keys do nothing while the correction is showing
    await page.waitForTimeout(400);
    const kk = await center(page, keySel('5'));
    await page.touchscreen.tap(kk.x, kk.y); await page.waitForTimeout(80);
    check('the correction covers the keys (a tap there types nothing)', (await entry(page)).indexOf(String(it2.ans)) >= 0, await entry(page));
    await page.locator('.s-act').tap(); await page.waitForTimeout(100);
    check('Next moves on', /4 \/ 10/.test(await page.locator('.s-info').textContent()));
    check('no script errors (touch)', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- 6. vibration, Android route ----------
  for (const lvl of ['light', 'strong', 'off']) {
    const { ctx, page, errors } = await open(browser, VP, { init: SPY_VIBRATE });
    await startDrill(page, 'mult', { keypad: { haptic: lvl } });
    await page.evaluate(() => { window.__vib.length = 0; });
    await tapKey(page, '4'); await tapKey(page, '2'); await tapKey(page, 'back');
    const v1 = await page.evaluate(() => window.__vib.slice());
    const want = lvl === 'off' ? [] : lvl === 'strong' ? [26, 26, 26] : [12, 12, 12];
    check('Android vibration ' + lvl + ': one short buzz per key press', JSON.stringify(v1) === JSON.stringify(want), v1);
    // a dimmed key gives no buzz
    await page.evaluate(() => { window.__vib.length = 0; });
    await tapKey(page, 'pm');
    check('Android vibration ' + lvl + ': dimmed key stays silent', (await page.evaluate(() => window.__vib.length)) === 0);
    // buzz happens at finger-down
    const it = await cur(page, 0);
    await tapKey(page, 'back');
    await typeAns(page, wrongFor(it)); await page.evaluate(() => { window.__vib.length = 0; });
    await page.locator('.s-act').tap(); await page.waitForTimeout(60);
    const v2 = await page.evaluate(() => window.__vib.slice());
    const wantWrong = lvl === 'off' ? '[]' : lvl === 'strong' ? '[26,[40,60,40]]' : '[12,[22,50,22]]';
    check('Android vibration ' + lvl + ': wrong answer gives a double buzz', JSON.stringify(v2) === wantWrong, v2);
    check('no script errors (vibrate ' + lvl + ')', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- 7. vibration, iPhone route (hidden switch) ----------
  for (const lvl of ['light', 'strong', 'off']) {
    const { ctx, page, cdp, errors } = await open(browser, VP, { init: SPY_SWITCH });
    await startDrill(page, 'mult', { keypad: { haptic: lvl } });
    check('iPhone route ' + lvl + ': no navigator.vibrate in this browser', await page.evaluate(() => typeof navigator.vibrate) === 'undefined');
    await page.evaluate(() => { window.__ticks.length = 0; });
    await tapKey(page, '4'); await tapKey(page, '2');
    const t1 = await page.evaluate(() => window.__ticks.slice());
    const phases = t1.map(t => t.phase).join(',');
    const want = lvl === 'off' ? '' : lvl === 'strong' ? 'pointerdown,touchend,pointerdown,touchend' : 'touchend,touchend';
    check('iPhone route ' + lvl + ': switch ticks ' + (lvl === 'off' ? 'never' : lvl === 'strong' ? 'as the finger lands and lifts' : 'as the finger lifts'), phases === want && t1.every(t => t.inHead && t.hidden), phases);
    check('iPhone route ' + lvl + ': the hidden switch is removed again', await page.evaluate(() => document.querySelectorAll('input[switch]').length) === 0);
    // dimmed key: no tick
    await page.evaluate(() => { window.__ticks.length = 0; });
    await tapKey(page, 'pm');
    check('iPhone route ' + lvl + ': dimmed key stays silent', (await page.evaluate(() => window.__ticks.length)) === 0);
    // wrong answer: one extra tick shortly after the lift
    const it = await cur(page, 0);
    await tapKey(page, 'back'); await tapKey(page, 'back');
    await typeAns(page, wrongFor(it)); await page.evaluate(() => { window.__ticks.length = 0; });
    await page.locator('.s-act').tap(); await page.waitForTimeout(300);
    const t2 = await page.evaluate(() => window.__ticks.slice());
    const n = lvl === 'off' ? 0 : lvl === 'strong' ? 3 : 2;
    check('iPhone route ' + lvl + ': wrong answer adds one more tick', t2.length === n, t2.map(t => t.phase + '@' + t.t));
    // gap tap also ticks on lift
    await page.waitForTimeout(300); await page.locator('.s-act').tap(); await page.waitForTimeout(100);
    await page.evaluate(() => { window.__ticks.length = 0; });
    const k5 = await center(page, keySel('5')), k6 = await center(page, keySel('6'));
    await page.touchscreen.tap((k5.b.x + k5.b.width + k6.b.x) / 2 - 1.5, k5.y); await page.waitForTimeout(80);
    const t3 = await page.evaluate(() => window.__ticks.slice());
    check('iPhone route ' + lvl + ': a gap tap ticks like a key', t3.length === (lvl === 'off' ? 0 : lvl === 'strong' ? 2 : 1) && await entry(page) === '5', [t3.map(t => t.phase), await entry(page)]);
    check('no script errors (switch ' + lvl + ')', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- 8. instant check ----------
  {
    const { ctx, page, errors } = await open(browser, VP);
    await startDrill(page, 'mult', { keypad: { instant: true } });
    const it0 = await cur(page, 0), it1 = await cur(page, 1);
    await typeAns(page, keysFor(it0)); await page.waitForTimeout(60);
    const s1 = await page.evaluate(() => ({ cls: document.querySelector('.s-bot').className, info: document.querySelector('.s-info').textContent }));
    check('instant check: the right answer is accepted without pressing Check', /is-ok/.test(s1.cls) && /\u2713 1/.test(s1.info), s1);
    await typeAns(page, keysFor(it1)); await page.waitForTimeout(60);
    const s2 = await page.evaluate(() => ({ info: document.querySelector('.s-info').textContent }));
    check('instant check: keeps pace with continuous typing', /\u2713 2/.test(s2.info), s2);
    check('no script errors (instant)', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- 9. big choice buttons (yes / no and four short answers) ----------
  {
    const { ctx, page, cdp, errors } = await open(browser, VP);
    await startDrill(page, 'primes', { optsRule: 2, dopts: { primes: { kinds: ['isprime'] } } });
    const it = await cur(page, 0);
    const cls = await page.evaluate(() => document.querySelector('.s-bot').className + ' / ' + document.querySelector('.s-bigc').className);
    check('yes/no questions use two big buttons in the pad area', /t-mc/.test(cls) && /two/.test(cls) && it.c.length === 2, cls);
    const g0 = await geo(page);
    const wrongBtn = await center(page, '.s-bigc .bc >> nth=' + (1 - it.a));
    // press and slide off: no answer
    await touch(cdp, 'touchStart', [{ x: wrongBtn.x, y: wrongBtn.y }]);
    const pressed = await page.evaluate(() => !!document.querySelector('.bc.down'));
    await touch(cdp, 'touchMove', [{ x: wrongBtn.x, y: wrongBtn.y - 150 }]);
    await touch(cdp, 'touchEnd', []);
    await page.waitForTimeout(120);
    const s1 = await page.evaluate(() => document.querySelector('.s-info').textContent);
    check('big answer buttons commit on release, so sliding off cancels', pressed && /1 \/ 10/.test(s1) && !/\u2713 1/.test(s1) && await page.evaluate(() => !document.querySelector('.bc.wrong, .bc.correct')), s1);
    await page.locator('.s-bigc .bc').nth(it.a).tap(); await page.waitForTimeout(80);
    check('right answer on a big button is marked', await page.evaluate(() => !!document.querySelector('.bc.correct')));
    await page.waitForTimeout(350);
    const it1 = await cur(page, 1);
    await page.locator('.s-bigc .bc').nth(1 - it1.a).tap(); await page.waitForTimeout(120);
    const s2 = await page.evaluate(() => ({ sheet: !document.querySelector('.s-sheet').classList.contains('hidden'), txt: document.querySelector('.s-sheet').textContent.slice(0, 80), act: document.querySelector('.s-act').textContent, r: (() => { const a = document.querySelector('.s-sheet').getBoundingClientRect(), b = document.querySelector('.s-bot').getBoundingClientRect(); return [a.left - b.left, a.top - b.top, a.width - b.width]; })() }));
    check('wrong big-button answer shows the correction over the buttons', s2.sheet && /Not quite/.test(s2.txt) && s2.act === 'Next' && Math.abs(s2.r[0]) < 0.5 && Math.abs(s2.r[1]) < 0.5 && Math.abs(s2.r[2]) < 0.5, s2);
    const g1 = await geo(page);
    check('action key did not move between big-button states', Math.abs(g0['.s-act'][1] - g1['.s-act'][1]) < 0.01 && Math.abs(g0['.s-bot'][1] - g1['.s-bot'][1]) < 0.01, [g0['.s-act'], g1['.s-act']]);
    check('no script errors (big buttons)', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- 10. desktop mouse and keyboard ----------
  {
    const { ctx, page, errors } = await open(browser, { width: 1280, height: 800 }, { mobile: false, touch: false, dsf: 1 });
    await goto(page, '#/practice/drill/mult');
    await page.locator('#view .startbar a').click(); await page.waitForTimeout(250);
    const b = await page.locator(keySel('7')).boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
    const d1 = await entry(page);
    await page.waitForTimeout(1100); await page.mouse.up(); await page.waitForTimeout(150);
    check('mouse: key acts on button-down', d1 === '7', d1);
    check('mouse: a long press still gives one digit', await entry(page) === '7', await entry(page));
    await page.locator(keySel('3')).click(); await page.waitForTimeout(100);
    check('mouse: a normal click gives one digit', await entry(page) === '73', await entry(page));
    await page.keyboard.press('Backspace'); await page.keyboard.press('Backspace');
    const it = await cur(page, 0);
    await page.keyboard.type(keysFor(it)); await page.keyboard.press('Enter'); await page.waitForTimeout(120);
    check('keyboard: digits and Enter work', /\u2713 1/.test(await page.locator('.s-info').textContent()));
    const g = await geo(page);
    check('desktop: the stage is centred and the keypad fits', g['.s-bot'][2] <= 560 && g['.s-act'][1] + g['.s-act'][3] <= 800, g['.s-bot']);
    check('no script errors (desktop)', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }
  await browser.close();
  process.exit(L.summary() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
