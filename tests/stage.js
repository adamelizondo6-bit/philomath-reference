// The main fix: nothing on the game screen may move while keys are pressed.
const L = require('./lib');
const { check, open, goto, startDrill, geo, diffGeo, settle, center, keySel, tapKey, typeAns, cur, entry, keysFor, wrongFor, touch } = L;

const SIZES = [
  { n: 'iPhone SE Safari 375x548', width: 375, height: 548 },
  { n: 'iPhone 13 Safari 390x664', width: 390, height: 664 },
  { n: 'iPhone 13 home-screen 390x844', width: 390, height: 844 },
  { n: 'iPhone Pro Max 430x932', width: 430, height: 932 },
  { n: 'Android 360x640', width: 360, height: 640 },
  { n: 'Android 412x780', width: 412, height: 780 },
  { n: 'small 320x480', width: 320, height: 480 }
];

(async () => {
  const browser = await L.chromium.launch();
  for (const vp of SIZES) {
    const { ctx, page, cdp, errors } = await open(browser, vp);
    const T = s => vp.n + ' | ' + s;

    // ---------- a typed round, every state ----------
    await startDrill(page, 'mult');
    const g0 = await geo(page);
    check(T('round is on the stage'), await page.evaluate(() => document.body.classList.contains('playing') && !!document.querySelector('.stage .s-bot.t-num')));
    check(T('page cannot scroll'), g0.doc[0] <= g0.doc[1], g0.doc);
    check(T('stage fills the screen'), g0['.stage'][1] === 0 && g0['.stage'][3] === vp.height && g0['.stage'][2] === vp.width, g0['.stage']);
    const act0 = g0['.s-act'];
    check(T('Check key fully on screen'), act0[1] + act0[3] <= vp.height - 8 && act0[1] > 0, act0);
    const ks = Object.keys(g0).filter(k => k[0] === 'k');
    check(T('14 keys, all on screen, none smaller than 34px'), ks.length === 14 && ks.every(k => g0[k][3] >= 34 && g0[k][2] >= 34 && g0[k][0] >= 0 && g0[k][0] + g0[k][2] <= vp.width && g0[k][1] + g0[k][3] <= vp.height), ks.map(k => g0[k][2] + 'x' + g0[k][3]).slice(0, 3));
    const tabbar = await page.evaluate(() => getComputedStyle(document.getElementById('tabbar')).display);
    check(T('tab bar hidden during play'), tabbar === 'none', tabbar);

    const states = [];
    const snap = async label => { await settle(page); states.push([label, await geo(page)]); };
    for (let i = 0; i < 10; i++) {
      const it = await cur(page, i);
      await snap('q' + i + ' start');
      if (i === 0) { // first digit, then more digits, then delete
        await tapKey(page, '7'); await snap('q0 first digit');
        await tapKey(page, '7'); await tapKey(page, '7'); await snap('q0 three digits');
        await tapKey(page, 'back'); await tapKey(page, 'back'); await tapKey(page, 'back'); await snap('q0 emptied again');
      }
      if (i === 1 || i === 4) { // wrong answer: feedback sheet, then Next
        await typeAns(page, wrongFor(it)); await page.locator('.s-act').tap(); await page.waitForTimeout(120);
        await snap('q' + i + ' wrong feedback');
        const sheet = await page.evaluate(() => { const s = document.querySelector('.s-sheet'); const r = s.getBoundingClientRect(); const k = document.querySelector('.s-keys').getBoundingClientRect(); return { shown: !s.classList.contains('hidden'), same: Math.abs(r.top - k.top) < 0.5 && Math.abs(r.height - k.height) < 0.5, txt: s.textContent.slice(0, 60), disp: document.querySelector('.s-tin').textContent }; });
        if (i === 1) { check(T('wrong answer: sheet covers exactly the key area'), sheet.shown && sheet.same, sheet); check(T('wrong answer: display shows the right answer'), sheet.disp.indexOf(String(it.ans)) >= 0, sheet.disp); }
        await page.waitForTimeout(380); await page.locator('.s-act').tap(); await page.waitForTimeout(80);
      } else if (i === 2) { // skip
        await page.locator('.s-skip').tap(); await page.waitForTimeout(100); await snap('q2 skipped');
        await page.waitForTimeout(380); await page.locator('.s-act').tap(); await page.waitForTimeout(80);
      } else if (i === 9) {
        await typeAns(page, keysFor(it)); await snap('q9 typed');
      } else { // correct: flash, then moves on by itself
        await typeAns(page, keysFor(it)); await page.locator('.s-act').tap(); await page.waitForTimeout(60);
        await snap('q' + i + ' correct flash');
        await page.waitForTimeout(330);
      }
    }
    const moved = [];
    for (const [label, g] of states) { const d = diffGeo(g0, g); if (d.length) moved.push(label + ' => ' + d[0]); }
    check(T('keypad, display and Check key identical in all ' + states.length + ' states'), moved.length === 0, moved.slice(0, 3));
    const scrolls = states.map(s => s[1].scroll.join(',')).filter(s => s !== '0,0,0,0');
    check(T('page scroll stays at 0 throughout'), scrolls.length === 0, scrolls.slice(0, 3));

    // finish the round and look at the result page
    await page.locator('.s-act').tap(); await page.waitForTimeout(450);
    const res = await page.evaluate(() => ({ playing: document.body.classList.contains('playing'), score: (document.querySelector('.result .score') || {}).textContent, tab: getComputedStyle(document.getElementById('tabbar')).display, stage: !!document.querySelector('.stage') }));
    check(T('round ends on a normal result page'), !res.playing && !res.stage && /\/ 10$/.test(res.score || '') && res.tab !== 'none', res);
    check(T('score counts 7 right of 10'), res.score === '7 / 10', res.score);
    check(T('no script errors'), errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- long stems, units, negative answers: the pad still never moves ----------
  for (const id of ['sets', 'percent', 'algebra', 'ratework', 'roots', 'primes']) {
    const vp = { n: '390x664', width: 390, height: 664 };
    const { ctx, page, errors } = await open(browser, vp);
    await startDrill(page, id);
    const g0 = await geo(page); const moved = []; let kinds = {}; let over = 0;
    for (let i = 0; i < 10; i++) {
      const it = await cur(page, i); if (!it) break;
      kinds[it.type] = 1;
      await settle(page);
      const st = await page.evaluate(() => { const b = document.querySelector('.s-bot'), r = b.getBoundingClientRect(), a = document.querySelector('.s-act').getBoundingClientRect(), area = document.querySelector('.s-area'); return { cls: b.className, bot: [r.top, r.height], act: [a.top, a.height], areaOver: area.scrollHeight - area.clientHeight, scroll: window.scrollY }; });
      if (Math.abs(st.bot[0] - g0['.s-bot'][1]) > 0.01 || Math.abs(st.bot[1] - g0['.s-bot'][3]) > 0.01 || Math.abs(st.act[0] - g0['.s-act'][1]) > 0.01 || st.scroll) moved.push('q' + i + ' ' + JSON.stringify(st));
      if (st.areaOver > 1) over++;
      if (it.type === 'num') { await typeAns(page, keysFor(it)); await page.locator('.s-act').tap(); await page.waitForTimeout(i === 9 ? 100 : 340); }
      else if (/t-mc/.test(st.cls)) { await page.locator('.s-bigc .bc').nth(it.a).tap(); await page.waitForTimeout(i === 9 ? 100 : 340); }
      else { await page.locator('.s-area .choice').nth(it.a).tap(); await page.waitForTimeout(i === 9 ? 100 : 340); }
    }
    check('drill ' + id + ' | bottom block and action key never move (' + Object.keys(kinds).join('+') + ', ' + over + ' stems needed scrolling)', moved.length === 0, moved.slice(0, 2));
    await page.waitForTimeout(450);
    const fin = await page.evaluate(() => ({ score: (document.querySelector('.result .score') || {}).textContent, act: (document.querySelector('.s-act') || {}).textContent }));
    if (fin.act && !fin.score) { await page.locator('.s-act').tap(); await page.waitForTimeout(300); }
    const score = await page.evaluate(() => (document.querySelector('.result .score') || {}).textContent);
    check('drill ' + id + ' | every generated answer is accepted through the keypad', score === '10 / 10', score);
    check('drill ' + id + ' | no script errors', errors.length === 0, errors.slice(0, 2));
    await ctx.close();
  }
  await browser.close();
  process.exit(L.summary() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
