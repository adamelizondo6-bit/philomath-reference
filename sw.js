/* Philomath Reference service worker.
   Every release has a VERSION. index.html asks for its scripts and styles as file?v=VERSION, and
   this worker saves exactly that set, page included, in one go when it installs. So the saved page
   and the saved scripts always belong to the same release and the site starts cleanly offline.
   - Scripts and styles (file?v=...) come straight from the saved copy, which makes starting fast.
     The copy is compared with the server in the background, so a file edited without a new version
     still arrives on the next visit.
   - The page comes from the network when it answers within a few seconds, otherwise from the saved
     copy. A newer page with the same version replaces the saved one.
   - A new release (new VERSION) installs as a whole and takes over; the page shows "A new version
     is ready" only when it is older than the worker.
   tools/bump.js sets VERSION here, in assets/app.js and in index.html together. */
var VERSION = '2026-12-18.1';
var CACHE = 'pmref-' + VERSION;
var ASSETS = ['assets/app.css', 'assets/app.js', 'assets/mustknows.js', 'assets/drills.js', 'assets/questions.js', 'assets/questions-verbal.js', 'assets/play.js', 'assets/practice.js', 'assets/mapdata.js', 'assets/map.js'];
var STATIC = ['manifest.webmanifest', 'assets/icon.svg', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/apple-touch-icon.png'];
var PAGE = './index.html';
var SCOPE = new URL('./', self.location).pathname;
var MARK = 'assets/app.js?v=' + VERSION + '"'; // the page of this release asks for exactly this
var PAGE_WAIT = 3000;

function own() { return caches.open(CACHE); }
function usable(res) { return !!res && res.ok && res.type === 'basic' && !res.redirected; }
function tag(res) { return (res && res.headers && (res.headers.get('etag') || res.headers.get('last-modified'))) || ''; }
function wait(ms) { return new Promise(function (resolve) { setTimeout(function () { resolve(null); }, ms); }); }

/* Install: fetch everything first and save it only when the whole release has arrived. */
self.addEventListener('install', function (e) {
  var puts = [];
  var jobs = [fetch('./', { cache: 'no-cache' }).then(function (res) {
    if (!usable(res)) throw new Error('page ' + (res && res.status));
    var copy = res.clone();
    return res.text().then(function (txt) {
      if (txt.indexOf(MARK) < 0) throw new Error('the page and the worker are from different releases');
      puts.push([PAGE, copy]);
    });
  })];
  ASSETS.forEach(function (a) {
    var u = a + '?v=' + VERSION;
    jobs.push(fetch(u, { cache: 'no-cache' }).then(function (res) { if (!usable(res)) throw new Error(u + ' ' + (res && res.status)); puts.push([u, res]); }));
  });
  STATIC.forEach(function (u) { jobs.push(fetch(u, { cache: 'no-cache' }).then(function (res) { if (usable(res)) puts.push([u, res]); }).catch(function () {})); });
  e.waitUntil(Promise.all(jobs).then(own).then(function (c) {
    return Promise.all(puts.map(function (p) { return c.put(p[0], p[1]); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('pmref-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }).then(function () { return self.clients.matchAll({ type: 'window' }); }).then(function (cs) {
    cs.forEach(function (c) { c.postMessage({ type: 'pm-version', v: VERSION }); });
  }));
});

self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'pm-version?' && e.source) e.source.postMessage({ type: 'pm-version', v: VERSION });
});

/* Replace a saved copy when the server has a different one. */
function refresh(key, res) {
  return own().then(function (c) {
    return c.match(key).then(function (old) {
      if (old && tag(res) && tag(res) === tag(old)) return;
      return c.put(key, res);
    });
  }).catch(function () {});
}
/* The same for the page, which also has to belong to this release (a newer release brings its own worker). */
function refreshPage(res) {
  return own().then(function (c) {
    return c.match(PAGE).then(function (old) {
      if (old && tag(res) && tag(res) === tag(old)) return;
      var copy = res.clone();
      return res.text().then(function (txt) { if (txt.indexOf(MARK) >= 0) return c.put(PAGE, copy); });
    });
  }).catch(function () {});
}

/* The page: fresh from the network if it answers in time, otherwise the saved copy. */
function page(e) {
  var net = fetch(e.request, { cache: 'no-cache' }).catch(function () { return fetch(e.request); })
    .then(function (res) { return { res: res, copy: usable(res) ? res.clone() : null }; }, function () { return null; });
  e.waitUntil(net.then(function (o) { if (o && o.copy) return refreshPage(o.copy); }));
  return Promise.race([net, wait(PAGE_WAIT)]).then(function (o) {
    if (o && o.res && (o.res.ok || o.res.type === 'opaqueredirect')) return o.res;
    return own().then(function (c) { return c.match(PAGE); }).then(function (hit) {
      if (hit) return hit;
      if (o && o.res) return o.res;
      return net.then(function (late) { return late && late.res ? late.res : Response.error(); });
    });
  });
}
/* Scripts and styles of a release: the saved copy at once, compared with the server in the background. */
function versioned(e) {
  var url = e.request.url;
  var net = fetch(url, { cache: 'no-cache' }).then(function (res) { return { res: res, copy: usable(res) ? res.clone() : null }; });
  e.waitUntil(net.then(function (o) { if (o.copy) return refresh(url, o.copy); }, function () {}));
  return own().then(function (c) { return c.match(url); }).then(function (hit) {
    if (hit) return hit;
    return net.then(function (o) { return o.res; }, function () { return spare(url); });
  });
}
/* Icons, the manifest, and files asked for without a version: network first, saved copy as the fallback. */
function fresh(e) {
  var url = e.request.url;
  var net = fetch(e.request).then(function (res) { return { res: res, copy: usable(res) ? res.clone() : null }; });
  e.waitUntil(net.then(function (o) { if (o.copy) return refresh(url, o.copy); }, function () {}));
  return net.then(function (o) { return o.res; }, function () { return spare(url); });
}
function spare(url) {
  return own().then(function (c) {
    return c.match(url).then(function (hit) { return hit || c.match(url, { ignoreSearch: true }); });
  }).then(function (hit) { return hit || Response.error(); }, function () { return Response.error(); });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  if (req.cache === 'only-if-cached' && req.mode !== 'same-origin') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.indexOf(SCOPE) !== 0) return;
  var rel = url.pathname.slice(SCOPE.length);
  if (req.mode === 'navigate') { if (rel === '' || rel === 'index.html') e.respondWith(page(e)); return; }
  var known = ASSETS.indexOf(rel) >= 0;
  if (known && url.searchParams.has('v')) e.respondWith(versioned(e));
  else if (known || STATIC.indexOf(rel) >= 0) e.respondWith(fresh(e));
});
