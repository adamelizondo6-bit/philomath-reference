// What a generated practice question is, read back from its text: which type of question it is and
// which numbers it uses. With the settings a round was given, RULES says what a single question
// may not do, and COVER what a few hundred questions must include. Used by tests/filters.js and
// by tools/check.js. A new drill needs an entry in C (and in RULES and COVER for each option that
// is not a question type); until then its questions are reported as unknown.
const SUPS = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };
const SUP = '[⁰¹²³⁴⁵⁶⁷⁸⁹]+';
const unsup = s => s.split('').map(c => SUPS[c] !== undefined ? SUPS[c] : c).join('');
const N = s => Number(String(s).replace(/,/g, '').replace('−', '-'));
const first = (q, table) => { for (const [re, kind] of table) if (re.test(q)) return { kind }; return null; };

const C = {
  mult(q) { const m = /^(\d+) × (\d+)$/.exec(q); return m ? { a: +m[1], b: +m[2] } : null; },
  squares(q) { let m = /^(\d+)²$/.exec(q); if (m) return { dir: 'sq', n: +m[1] }; m = /^√([\d,]+)$/.exec(q); return m ? { dir: 'rt', n: Math.round(Math.sqrt(N(m[1]))) } : null; },
  cubes(q) { let m = /^(\d+)³$/.exec(q); if (m) return { dir: 'cu', n: +m[1] }; m = /^∛([\d,]+)$/.exec(q); return m ? { dir: 'rt', n: Math.round(Math.cbrt(N(m[1]))) } : null; },
  powers(q) { let m = new RegExp('^(\\d)(' + SUP + ')$').exec(q); if (m) return { dir: 'val', b: +m[1], e: +unsup(m[2]) }; m = /^[\d,]+ = (\d)\^\?/.exec(q); return m ? { dir: 'exp', b: +m[1] } : null; },
  roots: q => first(q, [[/lies between which two integers/, 'bracket'], [/≈ \?/, 'approx'], [/^√[\d,]+$/, 'perfect']]),
  fracpct: q => first(q, [[/^\d+\/\d+ as a percent$/, 'f2p'], [/^\d+\/\d+ as a decimal$/, 'f2d'], [/^[\d.]+% as a fraction$/, 'p2f'], [/^0\.[\d…]+ as a fraction$/, 'd2f']]),
  primes: q => first(q, [[/^Is \d+ prime\?$/, 'isprime'], [/^Which one is prime\?$/, 'which'], [/^How many primes are there between/, 'count'], [/^(Smallest prime greater than|Largest prime less than) \d+$/, 'next']]),
  divis(q) {
    let m = /^Is [\d,]+ divisible by (\d+)\?$/.exec(q); if (m) return { kind: 'yesno', d: +m[1] };
    m = /^Which is divisible by (\d+)\?$/.exec(q); if (m) return { kind: 'which', d: +m[1] };
    m = /^Remainder when [\d,]+ is divided by (\d+)$/.exec(q); if (m) return { kind: 'rem', d: +m[1] };
    m = /^What is the smallest digit that makes [\d,]+_ divisible by (\d+)\?$/.exec(q); return m ? { kind: 'digit', d: +m[1] } : null;
  },
  units(q) { const m = new RegExp('^Units digit of (\\d+)' + SUP + '$').exec(q); return m ? { b: +m[1] } : null; },
  remainders(q) {
    let m = /^Remainder when \d+ is divided by (\d+)$/.exec(q); if (m) return { kind: 'basic', d: +m[1] };
    m = new RegExp('^Remainder when \\d+' + SUP + ' is divided by (\\d+)$').exec(q); return m ? { kind: 'power', d: +m[1] } : null;
  },
  factors: q => first(q, [[/^How many positive factors does/, 'count'], [/^How many zeros are at the end of/, 'zeros'], [/^What is the largest k such that/, 'ppow']]),
  gcflcm(q) { return /^GCF of/.test(q) ? { ask: 'gcf' } : /^LCM of/.test(q) ? { ask: 'lcm' } : null; },
  percent: q => first(q, [[/^[\d.]+% of [\d,]+$/, 'of'], [/^Percent change from/, 'change'], [/^\d+% (more|less) than/, 'moreless'], [/^After a \d+% discount/, 'orig'], [/is what percent of/, 'whatpct'], [/^A price goes/, 'succ'], [/^Simple interest on/, 'interest']]),
  parity: q => first(q, [[/^a is (odd|even), b is (odd|even)\. Which must be/, 'parity'], [/^x < 0 < y\. Which must be/, 'sign']]),
  compare(q) { const m = /^Which fraction is (largest|smallest)\?$/.exec(q); return m ? { which: m[1] } : null; },
  exprules: q => first(q, [[/three copies multiplied/, 'three'], [/^√\(/, 'root'], [/^\(/, 'pow'], [/ ÷ /, 'div'], [new RegExp('^\\w' + SUP + ' · \\w' + SUP + ' = \\w\\^\\?$'), 'mul']]),
  counting: q => first(q, [[/^How many ways to choose/, 'ncr'], [/^How many ways to arrange/, 'npr'], [/^\d+! = \?$/, 'fact'], [/^Distinct arrangements of the letters in/, 'word'], [/handshakes\?$|round robin/, 'hand'], [/how many committees of/, 'comm'], [/-character codes can be made/, 'codes']]),
  prob: q => first(q, [[/coin flips$|in \d+ flips$/, 'coins'], [/dice/, 'dice'], [/marbles/, 'draws']]),
  ratework: q => first(q, [[/^At \d+ mph for [\d.]+ hours, how far\?$/, 'dist'], [/takes how many hours\?$/, 'time'], [/^Same distance out at/, 'avg'], [/^A alone takes/, 'together'], [/^A car leaves at/, 'catch']]),
  stats(q) {
    let m = /^(Mean|Median|Range) of ([\d, ]+)$/.exec(q); if (m) return { kind: m[1].toLowerCase(), len: m[2].split(',').length };
    m = /^(\d+) numbers have mean/.exec(q); if (m) return { kind: 'missing', len: +m[1], neg: /-|−/.test(q) };
    return first(q, [[/^The average of \d+ numbers is \d+\. What is their sum\?$/, 'sum'], [/students average/, 'weighted'], [/^What is the average of all the integers from/, 'consec']]);
  },
  algebra: q => first(q, [[/^\d+x [+−] [\d,]+ = [−\d,]+\.  x = \?$/, 'linear'], [/(Sum|Product) of the roots\?$/, 'vieta'], [/x² \+ y² = \?$/, 'sq'], [/^\d+² − \d+² = \?$/, 'diff'], [/^\|\d*x − \d+\| = \d+\./, 'abs'], [/^How many integers x satisfy/, 'count'], [/y = [−\d,]+ and .*y = [−\d,]+\.  [xy] = \?$/, 'system']]),
  sequences(q) {
    const m = /^Sum of the first \d+ terms of ([−\d,. ]+), …$/.exec(q);
    if (m) { const t = m[1].split(', ').map(N); return { kind: Math.abs((t[1] - t[0]) - (t[2] - t[1])) < 1e-9 ? 'asum' : 'gsum' }; }
    return first(q, [[/^Arithmetic sequence: .*What is the \d+th term\?$/, 'anth'], [/^Geometric sequence: .*What is the \d+th term\?$/, 'gnth'], [/^Common (difference|ratio) of/, 'diff'], [/What is the missing term\?$/, 'missing'], [/which term is \d+\?$/, 'which'], [/^a₁ = /, 'recur'], [/^The sum of \d+ consecutive/, 'consec']]);
  },
  rangecount: q => first(q, [[/^How many integers are there/, 'ints'], [/^How many (even|odd) integers are there/, 'evenodd'], [/^How many multiples of \d+ are there/, 'mult'], [/are divisible by both \d+ and \d+\?$/, 'both'], [/are divisible by \d+ or \d+ \(or both\)\?$/, 'either'], [/^What is the sum of all the multiples of/, 'sum']]),
  arith: q => first(q, [[/\./, 'dec'], [/^\d+ \+ \d+$/, 'add'], [/^\d+ − \d+$/, 'sub'], [/^\d+ × \d+$|^\d+²$/, 'mul'], [/^[\d,]+ ÷ \d+$/, 'div'], [/^\(?\d+ [+−÷×] \d+\)?²?( [×−] \d+)?$|^\d+ × \d+² − \d+$/, 'ops']]),
  sets: q => first(q, [[/How many do both\?$/, 'both'], [/How many do neither\?$/, 'neither'], [/but do not/, 'only'], [/at least one of the two\?$/, 'either'], [/^In a survey/, 'total']]),
  functions: q => first(q, [[/^For all numbers a and b/, 'symbol'], [/[fg]\([fg]\(/, 'comp'], [/what is x\?$/, 'solve'], [/^f\(x\) = .*\.  f\([−\d]+\) = \?$/, 'eval']]),
  coord: q => first(q, [[/^Slope of the line through/, 'slope'], [/^Distance between/, 'dist'], [/midpoint of/, 'mid'], [/y-intercept\?$/, 'int'], [/^On the line/, 'onl']])
};
function classify(id, q) { return C[id] ? C[id](q) : null; }
const known = id => typeof C[id] === 'function';

const within = (x, lo, hi) => x >= lo && x <= hi;
const uniq = a => Array.from(new Set(a));
const max = a => Math.max.apply(null, a), min = a => Math.min.apply(null, a);
const every = s => s.focus.length >= s.max - 1; // every table up to the limit is in play

// One question against the settings: a list of what is wrong with it (empty when it obeys).
const RULES = {
  mult: (s, c) => { const v = []; if (Math.max(c.a, c.b) > s.max) v.push('a factor is above ' + s.max); if (!every(s) && s.focus.indexOf(c.a) < 0 && s.focus.indexOf(c.b) < 0) v.push('neither factor is a chosen table'); return v; },
  squares: (s, c) => { const v = []; if (!within(c.n, s.from, s.max)) v.push('n is outside ' + s.from + ' to ' + s.max); if (s.dir !== 'both' && c.dir !== s.dir) v.push('direction is ' + c.dir + ', chosen ' + s.dir); return v; },
  cubes: (s, c) => { const v = []; if (!within(c.n, 2, s.max)) v.push('n is above ' + s.max); if (s.dir !== 'both' && c.dir !== s.dir) v.push('direction is ' + c.dir + ', chosen ' + s.dir); return v; },
  powers: (s, c) => { const v = []; if (s.bases.indexOf(c.b) < 0) v.push('base ' + c.b + ' is not chosen'); if (s.dir !== 'both' && c.dir !== s.dir) v.push('asks for ' + c.dir + ', chosen ' + s.dir); return v; },
  divis: (s, c) => s.divs.indexOf(c.d) < 0 ? ['divisor ' + c.d + ' is not chosen (' + c.kind + ')'] : [],
  units: (s, c) => s.bases.indexOf(c.b) < 0 ? ['base ' + c.b + ' is not chosen'] : [],
  remainders: (s, c) => !within(c.d, 3, s.maxd) ? ['divisor ' + c.d + ' is above ' + s.maxd + ' (' + c.kind + ')'] : [],
  gcflcm: (s, c) => s.ask !== 'both' && c.ask !== s.ask ? ['asks for ' + c.ask + ', chosen ' + s.ask] : [],
  compare: (s, c) => s.which !== 'both' && c.which !== s.which ? ['asks for ' + c.which + ', chosen ' + s.which] : [],
  stats: (s, c) => { const v = []; if (c.len != null && !(s.size === 'long' ? within(c.len, 7, 9) : within(c.len, 5, 6))) v.push(c.len + ' numbers, list length chosen ' + s.size + ' (' + c.kind + ')'); if (c.neg) v.push('a negative number in the list'); return v; }
};
// A few hundred questions against the settings: what the chips promise but never showed up.
// The bounds are loose enough that chance cannot fail them (each is below one in a billion).
const FLOOR = { 9: 7, 12: 9, 25: 12 };
const COVER = {
  mult: (s, l) => { const m = [], seen = uniq(l.reduce((a, c) => a.concat([c.a, c.b]), [])); s.focus.forEach(t => { if (seen.indexOf(t) < 0) m.push('table ' + t + ' is never asked'); }); if (max(seen) < s.max - 1) m.push('largest factor seen is ' + max(seen) + ', limit ' + s.max); return m; },
  squares: (s, l) => { const ns = l.map(c => c.n), m = []; if (min(ns) > s.from + 1) m.push('smallest n seen is ' + min(ns) + ', start ' + s.from); if (max(ns) < s.max - 1) m.push('largest n seen is ' + max(ns) + ', limit ' + s.max); if (s.dir === 'both' && uniq(l.map(c => c.dir)).length < 2) m.push('only one direction is asked'); return m; },
  cubes: (s, l) => { const ns = l.map(c => c.n), m = []; if (max(ns) < s.max - 1) m.push('largest n seen is ' + max(ns) + ', limit ' + s.max); if (s.dir === 'both' && uniq(l.map(c => c.dir)).length < 2) m.push('only one direction is asked'); return m; },
  powers: (s, l) => { const m = [], seen = uniq(l.map(c => c.b)); s.bases.forEach(b => { if (seen.indexOf(b) < 0) m.push('base ' + b + ' is never asked'); }); if (s.dir === 'both' && uniq(l.map(c => c.dir)).length < 2) m.push('only one of value and exponent is asked'); return m; },
  divis: (s, l) => {
    const m = [], seen = uniq(l.map(c => c.d)); s.divs.forEach(d => { if (seen.indexOf(d) < 0) m.push('divisor ' + d + ' is never asked'); });
    if (s.kinds.length * s.divs.length <= 6) s.kinds.forEach(k => s.divs.forEach(d => { if (!l.some(c => c.kind === k && c.d === d)) m.push('"' + k + '" is never asked for divisor ' + d); }));
    return m;
  },
  units: (s, l) => { const m = [], seen = uniq(l.map(c => c.b)); s.bases.forEach(b => { if (seen.indexOf(b) < 0) m.push('base ' + b + ' is never asked'); }); return m; },
  remainders: (s, l) => { const m = []; s.kinds.forEach(k => { const ds = l.filter(c => c.kind === k).map(c => c.d); if (ds.length && max(ds) <= FLOOR[s.maxd]) m.push('"' + k + '": largest divisor seen is ' + max(ds) + ', limit ' + s.maxd); }); return m; },
  gcflcm: (s, l) => s.ask === 'both' && uniq(l.map(c => c.ask)).length < 2 ? ['only one of GCF and LCM is asked'] : [],
  compare: (s, l) => s.which === 'both' && uniq(l.map(c => c.which)).length < 2 ? ['only one of largest and smallest is asked'] : []
};
// Question types that are always answered with buttons, whatever "Answers" says.
const BUTTONS = { roots: ['bracket'], fracpct: ['p2f', 'd2f'], primes: ['which', 'isprime'], divis: ['which', 'yesno'] };
const ALWAYS_BUTTONS = ['parity', 'compare', 'prob'];

/* judge: questions (their text) against settings. cover = also require everything chosen to show up. */
function judge(id, s, qs, cover) {
  const bad = [], list = [];
  qs.forEach(q => {
    const c = classify(id, q);
    if (!c) { bad.push('not a question this drill should ask: ' + q); return; }
    list.push(c);
    if (s.kinds && c.kind && s.kinds.indexOf(c.kind) < 0) bad.push('type "' + c.kind + '" is not chosen: ' + q);
    (RULES[id] ? RULES[id](s, c) : []).forEach(x => bad.push(x + ': ' + q));
  });
  if (cover) {
    if (s.kinds) s.kinds.forEach(k => { if (!list.some(c => c.kind === k)) bad.push('chosen type "' + k + '" is never asked'); });
    (COVER[id] ? COVER[id](s, list) : []).forEach(x => bad.push(x));
  }
  return bad;
}
/* A grid game: g = { q, cols, heads (numbers in the header cells), targets } against its settings. */
function judgeGrid(id, s, g) {
  const bad = [];
  if (id === 'grid-primes') { const m = /from (\d+) to (\d+)/.exec(g.q); if (!m) return ['odd stem: ' + g.q]; if (s.block !== 'both' && m[1] + '-' + m[2] !== s.block) bad.push('block ' + m[1] + '-' + m[2] + ', chosen ' + s.block); }
  if (id === 'grid-mult') {
    const m = /multiple of (\d+) from (\d+) to (\d+)/.exec(g.q); if (!m) return ['odd stem: ' + g.q];
    if (s.k !== 'any' && +m[1] !== s.k) bad.push('multiples of ' + m[1] + ', chosen ' + s.k);
    const blk = +m[2] === 1 ? '1-50' : +m[2] === 51 ? '51-100' : 'high'; if (blk !== s.block) bad.push('block starts at ' + m[2] + ', chosen ' + s.block);
    if (!g.targets) bad.push('no multiple to find');
  }
  if (id === 'grid-times') { if (g.cols !== s.size + 1) bad.push(g.cols + ' columns, block size ' + s.size); if (max(g.heads) > s.max) bad.push('table ' + max(g.heads) + ' is above ' + s.max); if (min(g.heads) < 2) bad.push('table below 2'); if (g.heads.length !== 2 * s.size) bad.push(g.heads.length + ' header cells'); }
  return bad;
}
module.exports = { classify, known, judge, judgeGrid, RULES, COVER, BUTTONS, ALWAYS_BUTTONS };
