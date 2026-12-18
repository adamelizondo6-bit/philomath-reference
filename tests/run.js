#!/usr/bin/env node
/* Runs the browser checks. Needs Playwright with Chromium (npm i -D playwright; npx playwright install chromium).
     node tests/run.js           stage, touch, nav, filters, map and crawl from the file system, then the offline checks
     node tests/run.js --http    the first six again through a local server, with the service worker active
     node tests/run.js nav       only the named suites
   stage    the play screen never moves, scrolls or resizes during a round, on seven screen sizes
   touch    keys act on finger-down, drags, two fingers, gap taps, type-ahead, vibration, mouse and keyboard
   nav      Back, Forward, reload, tabs, search, paused and resumed rounds, direct addresses
   filters  every chip on every game's set-up page: what is lit is what the round asks
   map      the formula map: every formula placed, drag, pinch, buttons, mouse and keys, into a lesson and back
   crawl    every screen reachable by links opens, has content, and does not overflow sideways
   offline  service worker: install, offline, stalled network, edits without a new version, new releases */
const cp = require('child_process'), path = require('path');
const { create } = require('./server.js');
const args = process.argv.slice(2), http = args.includes('--http'), named = args.filter(a => a[0] !== '-');
const BROWSER = ['stage', 'touch', 'nav', 'filters', 'map', 'crawl'];
const LIMIT_MIN = 15; // the slowest suite takes about two minutes
(async () => {
  const plan = [];
  (named.length ? named.filter(n => BROWSER.includes(n)) : BROWSER).forEach(n => plan.push({ name: n, file: n, env: {} }));
  if (!named.length || named.includes('offline')) plan.push({ name: 'offline', file: 'offline', env: {} });
  let srv = null;
  if (http) { srv = await create(path.resolve(__dirname, '..')).listen(); (named.length ? named.filter(n => BROWSER.includes(n)) : BROWSER).forEach(n => plan.push({ name: n + ' (http)', file: n, env: { PM_BASE: srv.base } })); }
  const rows = [];
  for (const p of plan) {
    const env = Object.assign({}, process.env, p.env); if (!p.env.PM_BASE) delete env.PM_BASE;
    // not spawnSync: the local server lives in this process and has to keep answering
    const t0 = Date.now();
    const r = await new Promise(done => {
      const child = cp.spawn(process.execPath, [path.join(__dirname, p.file + '.js')], { env }); let out = '', late = false;
      const limit = setTimeout(() => { late = true; child.kill('SIGKILL'); }, LIMIT_MIN * 60000); // a suite that hangs must not hold up the rest
      child.stdout.on('data', d => { out += d; }); child.stderr.on('data', d => { out += d; });
      child.on('close', code => { clearTimeout(limit); done({ status: late ? 3 : code, out, late }); }); child.on('error', e => { clearTimeout(limit); done({ status: 2, out: out + e.message }); });
    });
    const out = r.out, m = r.late ? null : /(\d+) passed, (\d+) failed/.exec(out), secs = Math.round((Date.now() - t0) / 1000);
    const fails = out.split('\n').filter(l => /^FAIL /.test(l));
    const text = m ? m[0] : r.late ? 'stopped after ' + LIMIT_MIN + ' minutes without finishing' : 'did not finish (exit ' + r.status + ')';
    rows.push({ name: p.name, ok: r.status === 0, text });
    console.log((r.status === 0 ? 'ok    ' : 'FAILED') + '  ' + p.name.padEnd(14) + text + '  (' + secs + ' s)');
    fails.forEach(l => console.log('          ' + l.slice(0, 300)));
    if (r.status !== 0 && !m) console.log(out.split('\n').slice(-12).join('\n'));
  }
  if (srv) await srv.close();
  const bad = rows.filter(r => !r.ok).length;
  console.log(bad ? '\n' + bad + ' suite(s) failed' : '\nAll suites passed.');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
