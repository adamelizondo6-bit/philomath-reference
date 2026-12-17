// Navigation: Back/Forward and scroll, tabs, header back button, search, rounds in the history, drawer.
const L = require('./lib');
const { check, open, goto, cur, typeAns, keysFor, wrongFor, tapKey } = L;
const VP = { width: 390, height: 664 };
const st = page => page.evaluate(() => ({ hash: location.hash || '#/', y: Math.round(window.scrollY), playing: document.body.classList.contains('playing'), title: document.title, h1: (document.querySelector('#view h1') || {}).textContent || '', search: document.body.classList.contains('search-open'), q: document.getElementById('q').value, len: history.length, hback: !document.getElementById('hback').classList.contains('hidden'), tab: (document.querySelector('#tabbar a.active') || { getAttribute() { return ''; } }).getAttribute('data-tab'), stage: !!document.querySelector('.stage') }));
const nav = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(120); };
const back = async page => { await page.goBack().catch(() => {}); await page.waitForTimeout(250); };
const fwd = async page => { await page.goForward().catch(() => {}); await page.waitForTimeout(250); };
const scrollTo = async (page, y) => { await page.evaluate(y => window.scrollTo(0, y), y); await page.waitForTimeout(120); };
const near = (a, b) => Math.abs(a - b) <= 2;
const CLICK_Y = () => { document.addEventListener('click', () => { window.__clickY = Math.round(window.scrollY); }, true); };
const clickY = page => page.evaluate(() => window.__clickY);
async function finishRound(page, n) { // answers every question correctly through the keypad
  for (let i = 0; i < n; i++) { const it = await cur(page, i); await typeAns(page, keysFor(it)); await page.locator('.s-act').tap(); await page.waitForTimeout(330); }
  await page.waitForTimeout(250);
}

(async () => {
  const browser = await L.chromium.launch();

  // ---------- A. Back / Forward put the scroll position back ----------
  {
    const { ctx, page, errors } = await open(browser, VP, { init: CLICK_Y });
    await goto(page, '#/');
    await page.locator('#tabbar a[data-tab="prac"]').tap(); await page.waitForTimeout(150);
    await scrollTo(page, 640);
    await page.locator('#view a.tile[href="#/practice/drill/percent"]').tap(); await page.waitForTimeout(200);
    let s = await st(page);
    const yA = await clickY(page);
    check('A1 a new screen opens at the top', s.hash === '#/practice/drill/percent' && s.y === 0 && yA > 300, [s, yA]);
    await scrollTo(page, 180);
    await back(page); s = await st(page);
    check('A2 Back returns to the same place on the practice list', s.hash === '#/practice' && near(s.y, yA), [s, yA]);
    await fwd(page); s = await st(page);
    check('A3 Forward returns to the same place on the set-up page', s.hash === '#/practice/drill/percent' && near(s.y, 180), s);
    await back(page);
    // reference page -> next page -> back
    await page.locator('#tabbar a[data-tab="ref"]').tap(); await page.waitForTimeout(150);
    await nav(page, '#/num/exponent-rules'); await scrollTo(page, 500);
    await page.locator('#view .pager a.next').tap(); await page.waitForTimeout(200);
    s = await st(page);
    const yB = await clickY(page);
    check('A4 next page opens at the top', s.y === 0 && /^#\/num\//.test(s.hash) && s.hash !== '#/num/exponent-rules' && yB > 300, [s, yB]);
    await back(page); s = await st(page);
    check('A5 Back to a reference page restores its scroll', s.hash === '#/num/exponent-rules' && near(s.y, yB), [s, yB]);
    // a reload keeps the place too
    await scrollTo(page, 500);
    await page.reload(); await page.waitForTimeout(300); s = await st(page);
    check('A6 reload keeps the scroll position', s.hash === '#/num/exponent-rules' && near(s.y, 500), s);
    // a long way down a long page, then a link in the text and Back
    await nav(page, '#/formulas'); await scrollTo(page, 3000);
    const link = page.locator('#view a[href^="#/num/"]:visible');
    const vis = await page.evaluate(() => { const a = [...document.querySelectorAll('#view a[href^="#/num/"]')].find(a => { const r = a.getBoundingClientRect(); return r.top > 80 && r.bottom < innerHeight - 80; }); if (!a) return null; a.setAttribute('data-t', '1'); return a.getAttribute('href'); });
    if (vis) { await page.locator('#view a[data-t="1"]').tap(); await page.waitForTimeout(250); const yC = await clickY(page); s = await st(page); const okOpen = s.hash === vis && s.y === 0; await back(page); s = await st(page); check('A7 formula sheet: follow a link far down, Back returns to that row', okOpen && s.hash === '#/formulas' && near(s.y, yC) && yC > 2500, [s, yC, vis]); }
    else check('A7 (visible link on the formula sheet)', false);
    check('A no script errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- B. tabs remember where you were ----------
  {
    const { ctx, page, errors } = await open(browser, VP);
    await goto(page, '#/');
    await nav(page, '#/sec/num/B'); await nav(page, '#/num/primes'); await scrollTo(page, 300);
    await page.locator('#tabbar a[data-tab="must"]').tap(); await page.waitForTimeout(150);
    let s = await st(page);
    check('B1 Must-knows tab opens the must-know hub', s.hash === '#/must' && s.tab === 'must' && s.y === 0, s);
    await nav(page, '#/must/g/B'); await scrollTo(page, 420);
    await page.locator('#tabbar a[data-tab="ref"]').tap(); await page.waitForTimeout(200);
    s = await st(page);
    check('B2 Reference tab returns to the page you were reading, same place', s.hash === '#/num/primes' && near(s.y, 300) && s.tab === 'ref', s);
    await page.locator('#tabbar a[data-tab="must"]').tap(); await page.waitForTimeout(200);
    s = await st(page);
    check('B3 Must-knows tab returns to the group you were in, same place', s.hash === '#/must/g/B' && near(s.y, 420), s);
    await page.locator('#tabbar a[data-tab="must"]').tap(); await page.waitForTimeout(200);
    s = await st(page);
    check('B4 tapping the tab you are in goes to its first screen', s.hash === '#/must' && s.y === 0, s);
    await page.locator('#tabbar a[data-tab="must"]').tap(); await page.waitForTimeout(150);
    s = await st(page);
    check('B5 tapping it again stays put (no extra history)', s.hash === '#/must', s);
    await back(page); s = await st(page);
    check('B6 Back from a tab switch walks the real history', s.hash === '#/must/g/B', s);
    check('B no script errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- C. header back button ----------
  {
    const { ctx, page, errors } = await open(browser, VP);
    await goto(page, '#/');
    let s = await st(page);
    check('C1 no back button on the home screen', s.hback === false, s);
    for (const [h, want] of [['#/must', false], ['#/practice', false], ['#/about', true], ['#/formulas', true], ['#/sec/num/A', true], ['#/num/primes', true], ['#/must/g/A', true], ['#/practice/drill/mult', true]]) {
      await nav(page, h); s = await st(page);
      check('C2 back button ' + (want ? 'shown' : 'hidden') + ' on ' + h, s.hback === want, s);
    }
    await nav(page, '#/practice'); await nav(page, '#/practice/drill/mult');
    await page.locator('#hback').tap(); await page.waitForTimeout(250); s = await st(page);
    check('C3 back button goes back', s.hash === '#/practice', s);
    await ctx.close();
    // opened directly on a deep screen: nothing to go back to, so it goes "up"
    const o2 = await open(browser, VP); const p2 = o2.page;
    await goto(p2, '#/num/primes');
    await p2.locator('#hback').tap(); await p2.waitForTimeout(250); s = await st(p2);
    check('C4 opened on a page directly: back button goes up to its section', s.hash === '#/sec/num/B', s);
    await p2.locator('#hback').tap(); await p2.waitForTimeout(250); s = await st(p2);
    check('C5 and back down again by history', s.hash === '#/num/primes', s);
    await goto(p2, '#/about'); await p2.locator('#hback').tap(); await p2.waitForTimeout(250); s = await st(p2);
    check('C6 About has a way out', s.hash !== '#/about', s);
    check('C no script errors', errors.length === 0 && o2.errors.length === 0, errors.concat(o2.errors).slice(0, 3));
    await o2.ctx.close();
  }

  // ---------- D. search ----------
  {
    const { ctx, page, errors } = await open(browser, VP);
    await goto(page, '#/'); await nav(page, '#/num/exponent-rules'); await scrollTo(page, 350);
    await page.locator('#sbtn').tap(); await page.waitForTimeout(100);
    await page.locator('#q').fill('prime'); await page.waitForTimeout(120);
    let s = await st(page);
    const hits = await page.locator('#view .rhit').count();
    check('D1 typing shows results', s.h1 === 'Search' && hits > 3 && s.search, [s, hits]);
    await page.locator('#q').fill(''); await page.waitForTimeout(150);
    s = await st(page);
    const focused = await page.evaluate(() => document.activeElement === document.getElementById('q'));
    check('D2 clearing the box brings the page back, box still open and focused', s.h1 !== 'Search' && s.search && focused && near(s.y, 350), [s, focused]);
    await page.locator('#q').fill('zzzzqq'); await page.waitForTimeout(120);
    check('D3 no matches says so', /Nothing matches/.test(await page.locator('#view').textContent()));
    await page.locator('#q').press('Escape'); await page.waitForTimeout(150);
    s = await st(page);
    check('D4 Escape closes search and restores the page and its scroll', !s.search && s.hash === '#/num/exponent-rules' && s.h1 !== 'Search' && near(s.y, 350), s);
    await page.locator('#sbtn').tap(); await page.locator('#q').fill('pythag'); await page.waitForTimeout(120);
    const first = await page.locator('#view .rhit').first().getAttribute('href');
    await page.locator('#q').press('Enter'); await page.waitForTimeout(250);
    s = await st(page);
    check('D5 Enter opens the first result', s.hash === first && !s.search, [s, first]);
    await back(page); s = await st(page);
    check('D6 Back from a result returns to the page you searched from', s.hash === '#/num/exponent-rules' && s.h1 !== 'Search', s);
    // searching for the page you are on and tapping it must still leave the results
    await page.locator('#sbtn').tap(); await page.locator('#q').fill('Exponent rules'); await page.waitForTimeout(120);
    const self = page.locator('#view .rhit[href="#/num/exponent-rules"]');
    if (await self.count()) { await self.first().tap(); await page.waitForTimeout(200); s = await st(page); check('D7 a result that is the current page still closes the search', s.h1 !== 'Search' && !s.search && s.hash === '#/num/exponent-rules', s); }
    else check('D7 (result for current page present)', false, 'no self hit');
    // cancel button
    await page.locator('#sbtn').tap(); await page.locator('#q').fill('ratio'); await page.waitForTimeout(100);
    await page.locator('#qclear').tap(); await page.waitForTimeout(150); s = await st(page);
    check('D8 Cancel closes search', !s.search && s.h1 !== 'Search', s);
    // tab bar while searching
    await page.locator('#sbtn').tap(); await page.locator('#q').fill('ratio'); await page.waitForTimeout(100);
    await page.locator('#tabbar a[data-tab="ref"]').tap(); await page.waitForTimeout(200); s = await st(page);
    check('D9 tab bar leaves the search results', s.h1 !== 'Search' && !s.search, s);
    // must-know deep link from search opens and scrolls to the item
    await page.locator('#sbtn').tap(); await page.locator('#q').fill('divisible by 9'); await page.waitForTimeout(120);
    const mk = page.locator('#view .rhit[href^="#/must/g/"]');
    if (await mk.count()) {
      const href = await mk.first().getAttribute('href');
      await mk.first().tap(); await page.waitForTimeout(350); s = await st(page);
      const vis = await page.evaluate(() => { const e = document.querySelector('.mk.open'); if (!e) return null; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; });
      check('D10 a must-know result opens its group with that item open and in view', s.hash === href && vis === true, [s, vis]);
    } else check('D10 (must-know hit present)', false);
    check('D no script errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- E. rounds and the history ----------
  {
    const { ctx, page, errors } = await open(browser, VP);
    await goto(page, '#/'); await nav(page, '#/practice'); await nav(page, '#/practice/drill/mult');
    await page.locator('#view .startbar a').tap(); await page.waitForTimeout(250);
    let s = await st(page);
    check('E1 Start begins a round', s.playing && s.hash === '#/practice/drill/mult/play', s);
    const q0 = await page.locator('.s-stem').textContent();
    await back(page); s = await st(page);
    check('E2 Back during a round returns to the set-up page', !s.playing && !s.stage && s.hash === '#/practice/drill/mult', s);
    await fwd(page); s = await st(page);
    const q0b = s.playing ? await page.locator('.s-stem').textContent() : null;
    check('E3 Forward returns to the very same round (paused, not a new one)', s.playing && s.hash === '#/practice/drill/mult/play' && q0b === q0, [s, q0, q0b]);
    // it still works after coming back, and nothing has moved
    const it0 = await cur(page, 0);
    await typeAns(page, keysFor(it0)); await page.locator('.s-act').tap(); await page.waitForTimeout(350);
    check('E3b the resumed round carries on normally', /2 \/ 10/.test(await page.locator('.s-info').textContent()) && /\u2713 1/.test(await page.locator('.s-info').textContent()));
    await back(page);
    // quit with the X
    await nav(page, '#/practice/drill/mult');
    await page.locator('#view .startbar a').tap(); await page.waitForTimeout(250);
    await page.locator('.s-x').tap(); await page.waitForTimeout(300); s = await st(page);
    check('E4 X leaves at once when nothing is at stake', !s.playing && s.hash === '#/practice/drill/mult', s);
    await back(page); s = await st(page);
    check('E5 after quitting, Back goes on to the screen before (the round is not in the way)', !s.playing && s.hash !== '#/practice/drill/mult/play', s);
    // quit after two answers needs a second tap
    await nav(page, '#/practice/drill/mult');
    await page.locator('#view .startbar a').tap(); await page.waitForTimeout(250);
    for (let i = 0; i < 2; i++) { const it = await cur(page, i); await typeAns(page, keysFor(it)); await page.locator('.s-act').tap(); await page.waitForTimeout(330); }
    await page.locator('.s-x').tap(); await page.waitForTimeout(150); s = await st(page);
    const armed = await page.locator('.s-x').textContent();
    check('E6 X asks once more after two answers', s.playing && armed === 'Quit?', [s, armed]);
    await page.waitForTimeout(2800);
    check('E7 the question goes away if you carry on', await page.locator('.s-x').textContent() === '\u2715');
    await page.locator('.s-x').tap(); await page.waitForTimeout(120); await page.locator('.s-x').tap(); await page.waitForTimeout(300); s = await st(page);
    check('E8 second tap quits', !s.playing && s.hash === '#/practice/drill/mult', s);
    // reload in the middle of a round
    await page.locator('#view .startbar a').tap(); await page.waitForTimeout(250);
    await page.reload(); await page.waitForTimeout(350); s = await st(page);
    check('E9 reload during a round shows the set-up page, not a surprise round', !s.playing && s.hash === '#/practice/drill/mult', s);
    await back(page); s = await st(page);
    check('E10 and Back still works after that', !s.playing && !!s.hash, s);
    // finish a round; the result page; Settings and Back
    await nav(page, '#/practice'); await nav(page, '#/practice/drill/mult');
    await page.locator('#view .startbar a').tap(); await page.waitForTimeout(250);
    await finishRound(page, 10); s = await st(page);
    check('E11 a finished round shows its result', !s.playing && /10 \/ 10/.test(await page.locator('#view .result .score').textContent()), s);
    await page.locator('#view .result .btnrow a', { hasText: 'Settings' }).tap(); await page.waitForTimeout(300); s = await st(page);
    check('E12 Settings on the result page returns to the set-up page', s.hash === '#/practice/drill/mult' && !s.playing, s);
    await back(page); s = await st(page);
    check('E13 then Back goes to the practice list (no old round in between)', s.hash === '#/practice', s);
    // play again, then the Practice link, then Back
    await nav(page, '#/practice/drill/mult');
    await page.locator('#view .startbar a').tap(); await page.waitForTimeout(250);
    await finishRound(page, 10);
    await page.locator('#view .result .btnrow button', { hasText: 'Play again' }).tap(); await page.waitForTimeout(300); s = await st(page);
    check('E14 Play again starts a fresh round', s.playing && /1 \/ 10/.test(await page.locator('.s-info').textContent()), s);
    await finishRound(page, 10);
    await page.locator('#view .rhead a').tap(); await page.waitForTimeout(300); s = await st(page);
    check('E15 the Practice link on the result page goes to the practice list', s.hash === '#/practice' && !s.playing, s);
    await fwd(page); s = await st(page);
    check('E16 Forward from there never drops you into a round', !s.playing, s);
    // result page -> a link -> Back shows the result again
    await nav(page, '#/practice'); await nav(page, '#/practice/drill/mult');
    await page.locator('#view .startbar a').tap(); await page.waitForTimeout(250);
    for (let i = 0; i < 10; i++) { const it = await cur(page, i); await typeAns(page, i === 3 ? wrongFor(it) : keysFor(it)); await page.locator('.s-act').tap(); await page.waitForTimeout(i === 3 ? 400 : 330); if (i === 3) { await page.locator('.s-act').tap(); await page.waitForTimeout(80); } }
    await page.waitForTimeout(250);
    const score1 = await page.locator('#view .result .score').textContent();
    await page.locator('#view .result .btnrow button', { hasText: 'Review misses' }).tap(); await page.waitForTimeout(100);
    await nav(page, '#/num/multiplication-table'); s = await st(page);
    await back(page); s = await st(page);
    const score2 = (await page.locator('#view .result .score').count()) ? await page.locator('#view .result .score').textContent() : null;
    const reviewOpen = await page.evaluate(() => { const r = document.querySelector('#view .review'); return !!r && !r.classList.contains('hidden'); });
    check('E22 leaving a result page and coming Back shows the same result, review still open', !s.playing && score2 === score1 && score1 === '9 / 10' && reviewOpen, [s, score1, score2, reviewOpen]);
    // search from a result page, then cancel: the result is still there (and no new round starts)
    await page.locator('#sbtn').tap(); await page.locator('#q').fill('prime'); await page.waitForTimeout(120);
    await page.locator('#qclear').tap(); await page.waitForTimeout(200); s = await st(page);
    check('E23 cancelling a search on a result page brings the result back', !s.playing && (await page.locator('#view .result .score').count()) === 1 && s.hash === '#/practice/drill/mult/play', s);
    // Play again from a restored result page
    await page.locator('#view .result .btnrow button', { hasText: 'Play again' }).tap(); await page.waitForTimeout(300); s = await st(page);
    check('E24 Play again still works from a restored result page', s.playing && /1 \/ 10/.test(await page.locator('.s-info').textContent()), s);
    await page.locator('.s-x').tap(); await page.waitForTimeout(300);
    // opened directly on a play address
    await ctx.close();
    const o2 = await open(browser, VP); const p2 = o2.page;
    await goto(p2, '#/practice/drill/squares/play', 350); s = await st(p2);
    check('E17 opening a play address directly shows its set-up page', !s.playing && s.hash === '#/practice/drill/squares', s);
    const setId = await p2.evaluate(() => window.QBANK.sets[0].id);
    await p2.goto('about:blank'); await goto(p2, '#/must/quiz/B', 350); s = await st(p2);
    check('E18 same for a quiz address', !s.playing && s.hash === '#/must/g/B', s);
    await p2.goto('about:blank'); await goto(p2, '#/practice/set/' + setId, 350); s = await st(p2);
    check('E19 same for a question set', !s.playing && s.hash === '#/practice', s);
    await p2.goto('about:blank'); await goto(p2, '#/must/cards/weak', 350); s = await st(p2);
    check('E19b same for cards', !s.playing && s.hash === '#/must', s);
    await p2.goto('about:blank'); await goto(p2, '#/practice/grid/grid-times/play', 350); s = await st(p2);
    check('E19c same for a grid game', !s.playing && s.hash === '#/practice/grid/grid-times', s);
    await p2.goto('about:blank'); await goto(p2, '#/nonsense/route', 300); s = await st(p2);
    check('E20 an unknown address goes home', s.hash === '#/', s);
    // a link typed or tapped while the app is open is a real request, so it does start
    await goto(p2, '#/must/quiz/B', 350); s = await st(p2);
    check('E21 following a quiz link inside the app starts the quiz', s.playing && s.hash === '#/must/quiz/B', s);
    check('E no script errors', errors.length === 0 && o2.errors.length === 0, errors.concat(o2.errors).slice(0, 3));
    await o2.ctx.close();
  }

  // ---------- F. quizzes, cards, grids in the history ----------
  {
    const { ctx, page, errors } = await open(browser, VP, { init: CLICK_Y });
    await goto(page, '#/must'); await nav(page, '#/must/g/A'); await scrollTo(page, 60);
    await page.locator('#view .btnrow a', { hasText: 'Quiz' }).first().tap(); await page.waitForTimeout(300);
    let s = await st(page);
    const yF = await clickY(page);
    check('F1 a group quiz starts', s.playing && s.hash === '#/must/quiz/A', s);
    await page.locator('.s-x').tap(); await page.waitForTimeout(300); s = await st(page);
    check('F2 quitting it returns to the group, same place', s.hash === '#/must/g/A' && near(s.y, yF) && yF > 0, [s, yF]);
    await page.locator('#view .btnrow a', { hasText: 'Cards' }).first().tap(); await page.waitForTimeout(300);
    s = await st(page);
    check('F3 cards start', s.playing && s.hash === '#/must/cards/A', s);
    // go through all cards with the buttons
    const total = await page.evaluate(() => parseInt(document.querySelector('.s-info .m').textContent.split('/')[1], 10));
    for (let i = 0; i < total; i++) { await page.locator('.s-bot > .s-act').tap(); await page.waitForTimeout(280); await page.locator('.s-two .s-act').nth(i % 4 === 0 ? 0 : 1).tap(); await page.waitForTimeout(60); }
    await page.waitForTimeout(200); s = await st(page);
    const score = await page.locator('#view .result .score').textContent();
    check('F4 cards finish with a result', !s.playing && new RegExp('/ ' + total + '$').test(score), [s, score, total]);
    await page.locator('#view .result .btnrow a', { hasText: 'Must-knows' }).tap(); await page.waitForTimeout(300); s = await st(page);
    check('F5 the result page leads back to must-knows', s.hash === '#/must' && !s.playing, s);
    // weak-spots quiz with everything already known must still start
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('pmref.v1') || '{}'); s.must = {}; window.MUSTKNOWS.items.forEach((it, i) => { s.must[it.id] = { box: 3, seen: 3, miss: 0, last: 1000 + i }; }); localStorage.setItem('pmref.v1', JSON.stringify(s)); });
    await page.reload(); await page.waitForTimeout(300);
    const label = await page.locator('#view .btnrow a.primary').first().textContent();
    await page.locator('#view .btnrow a.primary').first().tap(); await page.waitForTimeout(300); s = await st(page);
    check('F6 with everything known, the first quiz button still starts a quiz ("' + label + '")', s.playing && s.hash === '#/must/quiz/weak', s);
    await page.locator('.s-x').tap(); await page.waitForTimeout(300);
    // grid game
    await nav(page, '#/practice'); await nav(page, '#/practice/grid/grid-primes');
    await page.locator('#view .startbar a').tap(); await page.waitForTimeout(300); s = await st(page);
    check('F7 a grid game starts on the stage', s.playing && s.hash === '#/practice/grid/grid-primes/play', s);
    const cells = await page.evaluate(() => [...document.querySelectorAll('.ggrid .gcell')].map((c, i) => ({ i, t: c.textContent })));
    const isPrime = n => { if (n < 2) return false; for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true; };
    for (const c of cells) if (isPrime(parseInt(c.t, 10))) await page.locator('.ggrid .gcell').nth(c.i).tap();
    await page.locator('.s-bot .s-act').tap(); await page.waitForTimeout(300); s = await st(page);
    const gs = await page.locator('#view .result .score').textContent();
    check('F8 marking every prime scores full marks', !s.playing && /^(\d+) \/ \1$/.test(gs), gs);
    await page.locator('#view .result .btnrow a', { hasText: 'Settings' }).tap(); await page.waitForTimeout(300); s = await st(page);
    check('F9 grid result: Settings returns to the grid set-up', s.hash === '#/practice/grid/grid-primes', s);
    // fill grid through the keypad
    await nav(page, '#/practice/grid/grid-times');
    await page.locator('#view .startbar a').tap(); await page.waitForTimeout(300);
    const fills = await page.evaluate(() => { const cells = [...document.querySelectorAll('.ggrid .gcell')]; const cols = getComputedStyle(document.querySelector('.ggrid')).gridTemplateColumns.split(' ').length; const out = []; cells.forEach((c, i) => { if (c.classList.contains('fill')) { const r = Math.floor(i / cols), col = i % cols; out.push(parseInt(cells[col].textContent, 10) * parseInt(cells[r * cols].textContent, 10)); } }); return out; });
    for (let i = 0; i < fills.length; i++) { await typeAns(page, String(fills[i])); if (i < fills.length - 1) await page.locator('.s-two .s-act').first().tap(); }
    await page.locator('.s-two .s-act').nth(1).tap(); await page.waitForTimeout(300);
    const fs = await page.locator('#view .result .score').textContent();
    check('F10 filling a times grid through the keypad scores full marks', new RegExp('^' + fills.length + ' / ' + fills.length + '$').test(fs), [fs, fills.length]);
    check('F no script errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- F2. leaving a round in the middle and coming back ----------
  {
    const { ctx, page, errors } = await open(browser, VP);
    await goto(page, '#/practice');
    const setId = await page.evaluate(() => { const s = window.QBANK.sets.find(s => s.kind === 'ps' && s.questions.every(q => q.l)); return (s || window.QBANK.sets[0]).id; });
    await nav(page, '#/practice/set/' + setId); await page.waitForTimeout(200);
    let s = await st(page);
    const it0 = await cur(page, 0);
    await page.locator('.s-area .choice').nth((it0.a + 1) % it0.c.length).tap(); await page.waitForTimeout(200);
    const fb1 = await page.locator('.s-fb').textContent();
    const learn = page.locator('.s-fb a.learn');
    if (await learn.count()) {
      const g0 = await L.geo(page);
      await learn.tap(); await page.waitForTimeout(300); s = await st(page);
      check('F11 a Learn link during a round opens the reference page', !s.playing && /^#\/(num|lin|log)\//.test(s.hash) && s.y === 0, s);
      const tab = await page.evaluate(() => getComputedStyle(document.getElementById('tabbar')).display);
      check('F12 the normal screen is back while reading (tab bar, scrolling)', tab !== 'none' && await page.evaluate(() => getComputedStyle(document.body).overflow !== 'hidden'), tab);
      await page.evaluate(() => window.scrollTo(0, 400)); await page.waitForTimeout(100);
      await back(page); s = await st(page);
      const fb2 = s.playing ? await page.locator('.s-fb').textContent() : null;
      const g1 = await L.geo(page);
      check('F13 Back returns to the same question with its feedback still showing', s.playing && fb2 === fb1 && /1 \/ /.test(await page.locator('.s-info').textContent()), [s, fb1 && fb1.slice(0, 40), fb2 && fb2.slice(0, 40)]);
      check('F14 the game screen is exactly where it was', L.diffGeo(g0, g1).length === 0, L.diffGeo(g0, g1).slice(0, 2));
      await page.locator('.s-act').tap(); await page.waitForTimeout(200);
      check('F15 and the round carries on', /2 \/ /.test(await page.locator('.s-info').textContent()));
      await fwd(page); s = await st(page);
      check('F16 Forward goes to the reference page again, at the place you left it', !s.playing && /^#\/(num|lin|log)\//.test(s.hash) && near(s.y, 400), s);
      await back(page); s = await st(page);
      check('F17 and Back resumes the round once more', s.playing && /2 \/ /.test(await page.locator('.s-info').textContent()), s);
    } else check('F11 (a question with a Learn link)', false, setId);
    // sprint: the clock stands still while you are away
    await page.locator('.s-x').tap(); await page.waitForTimeout(200);
    if ((await st(page)).playing) { await page.locator('.s-x').tap(); await page.waitForTimeout(250); }
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('pmref.v1') || '{}'); s.dopts = s.dopts || {}; s.dopts.mult = { round: 't60' }; localStorage.setItem('pmref.v1', JSON.stringify(s)); });
    await page.reload(); await page.waitForTimeout(300);
    await nav(page, '#/practice/drill/mult');
    await page.locator('#view .startbar a').tap(); await page.waitForTimeout(1300);
    const t1 = await page.locator('.s-info .m').textContent();
    await back(page); await page.waitForTimeout(2500); await fwd(page); await page.waitForTimeout(300);
    s = await st(page);
    const t2 = s.playing ? await page.locator('.s-info .m').textContent() : null;
    const sec = t => t ? parseInt(t.split(':')[0], 10) * 60 + parseInt(t.split(':')[1], 10) : -99;
    check('F18 a sprint clock does not run while you are away from the round', s.playing && sec(t1) - sec(t2) <= 1 && sec(t1) - sec(t2) >= 0, [t1, t2]);
    // starting another round drops the paused one for good
    await back(page); await page.locator('#view .startbar a').tap(); await page.waitForTimeout(300);
    const t3 = await page.locator('.s-info .m').textContent();
    check('F19 Start after leaving gives a fresh round', sec(t3) >= 59, t3);
    await page.locator('.s-x').tap(); await page.waitForTimeout(300);
    check('F2 no script errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- G. side menu ----------
  {
    const { ctx, page, cdp, errors } = await open(browser, VP);
    await goto(page, '#/'); await nav(page, '#/num/exponent-rules'); await scrollTo(page, 300);
    await page.locator('#burger').tap(); await page.waitForTimeout(250);
    let open1 = await page.evaluate(() => ({ open: document.body.classList.contains('nav-open'), ov: getComputedStyle(document.body).overflow }));
    check('G1 menu opens and locks the page behind it', open1.open && open1.ov === 'hidden', open1);
    // drag on the dimmed backdrop: page must not move
    await L.touch(cdp, 'touchStart', [{ x: 370, y: 400 }]);
    for (let i = 1; i <= 8; i++) await L.touch(cdp, 'touchMove', [{ x: 370, y: 400 - i * 20 }]);
    await L.touch(cdp, 'touchEnd', []); await page.waitForTimeout(250);
    let s = await st(page);
    check('G2 dragging on the dimmed area does not scroll the page', near(s.y, 300), s);
    await page.touchscreen.tap(375, 300); await page.waitForTimeout(250);
    s = await st(page);
    check('G3 tapping the dimmed area closes the menu, page where it was', !(await page.evaluate(() => document.body.classList.contains('nav-open'))) && near(s.y, 300), s);
    await page.locator('#burger').tap(); await page.waitForTimeout(250);
    await page.locator('nav#side a.top[href="#/formulas"]').tap(); await page.waitForTimeout(250); s = await st(page);
    check('G4 a menu link navigates and closes the menu', s.hash === '#/formulas' && !(await page.evaluate(() => document.body.classList.contains('nav-open'))), s);
    const active = await page.evaluate(() => [...document.querySelectorAll('nav#side a.active')].map(a => a.getAttribute('href')));
    check('G5 the menu marks where you are', active.indexOf('#/formulas') >= 0, active);
    await nav(page, '#/practice/drill/mult');
    const active2 = await page.evaluate(() => [...document.querySelectorAll('nav#side a.active')].map(a => a.getAttribute('href')));
    check('G6 deeper screens light up their area', active2.indexOf('#/practice') >= 0, active2);
    check('G no script errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
  }

  // ---------- H. formula deep link, desktop search ----------
  {
    const { ctx, page, errors } = await open(browser, VP);
    await goto(page, '#/');
    const slug = await page.evaluate(() => PM.INDEX.filter(e => e.t !== 'p')[40].slug);
    await nav(page, '#/formulas/' + slug); await page.waitForTimeout(250);
    let vis = await page.evaluate(slug => { const e = document.getElementById('f-' + slug); if (!e) return null; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, slug);
    check('H1 a formula link scrolls to that formula', vis === true, vis);
    const y1 = (await st(page)).y;
    await nav(page, '#/about'); await back(page); await page.waitForTimeout(200);
    const s = await st(page);
    check('H2 Back to the formula sheet restores the place', near(s.y, y1) && y1 > 0, [s.y, y1]);
    check('H no script errors', errors.length === 0, errors.slice(0, 3));
    await ctx.close();
    const d = await open(browser, { width: 1280, height: 800 }, { mobile: false, touch: false, dsf: 1 });
    await goto(d.page, '#/practice');
    await d.page.locator('#q').click(); await d.page.keyboard.type('prime'); await d.page.waitForTimeout(150);
    const ds = await st(d.page);
    check('H3 desktop: typing in the search box searches', ds.h1 === 'Search', ds);
    await d.page.keyboard.press('Escape'); await d.page.waitForTimeout(150);
    check('H4 desktop: Escape restores the page', (await st(d.page)).h1 === 'Practice');
    check('H desktop no script errors', d.errors.length === 0, d.errors.slice(0, 3));
    await d.ctx.close();
  }

  await browser.close();
  process.exit(L.summary() ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
