#!/usr/bin/env node
/* Runs the browser checks. Needs Playwright with Chromium (npm i -D playwright; npx playwright install chromium).
     node tests/run.js           stage, touch, nav and crawl from the file system, then the offline checks
     node tests/run.js --http    the first four again through a local server, with the service worker active
     node tests/run.js nav       only the named suites
   stage    the play screen never moves, scrolls or resizes during a round, on seven screen sizes
   touch    keys act on finger-down, drags, two fingers, gap taps, type-ahead, vibration, mouse and keyboard
   nav      Back, Forward, reload, tabs, search, paused and resumed rounds, direct addresses
   crawl    every screen reachable by links opens, has content, and does not overflow sideways
   offline  service worker: install, offline, stalled network, edits without a new version, new releases */
const cp = require('child_process'), path = require('path');
const { create } = require('./server.js');
const args = process.argv.slice(2), http = args.includes('--http'), named = args.filter(a => a[0] !== '-');
const BROWSER = ['stage', 'touch', 'nav', 'crawl'];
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
    const r = await new Promise(done => {
      const child = cp.spawn(process.execPath, [path.join(__dirname, p.file + '.js')], { env }); let out = '';
      child.stdout.on('data', d => { out += d; }); child.stderr.on('data', d => { out += d; });
      child.on('close', code => done({ status: code, out })); child.on('error', e => done({ status: 2, out: out + e.message }));
    });
    const out = r.out, m = /(\d+) passed, (\d+) failed/.exec(out);
    const fails = out.split('\n').filter(l => /^FAIL /.test(l));
    rows.push({ name: p.name, ok: r.status === 0, text: m ? m[0] : 'did not finish (exit ' + r.status + ')' });
    console.log((r.status === 0 ? 'ok    ' : 'FAILED') + '  ' + p.name.padEnd(14) + (m ? m[0] : 'did not finish (exit ' + r.status + ')'));
    fails.forEach(l => console.log('          ' + l.slice(0, 300)));
    if (r.status !== 0 && !m) console.log(out.split('\n').slice(-12).join('\n'));
  }
  if (srv) await srv.close();
  const bad = rows.filter(r => !r.ok).length;
  console.log(bad ? '\n' + bad + ' suite(s) failed' : '\nAll suites passed.');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
