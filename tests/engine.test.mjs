// Loads the engine straight out of index.html (no build step) and checks it against SPEC.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const src = html.match(/<script id="engine">([\s\S]*?)<\/script>/)[1];
const E = new Function(src + '\nreturn Engine;')();

const TYPE_IDS = E.TYPES.map(t => t.id);
const SORTED_TYPES = ['analogous', 'complementary', 'split', 'triadic', 'mono'];
const famOfHex = hex => E.familyOf({ code: '', ...E.hexToHsl(hex) });
const codes = arr => arr.map(p => p.code);
const NEUTRAL = ['grey', 'black', 'white'];

function roleCans(s, role) {
  return { fill: s.fill, d3: s.d3, highlight: [...s.hi, ...s.acc], outline: s.outline, keyline: s.key, background: s.sprays }[role];
}
function assertComplete(s) {
  assert.ok(s.fill.length >= 2, 'fill has at least two cans');
  assert.equal(s.d3.length, 1);
  assert.ok(s.hi.length >= 1);
  assert.ok(s.outline.length >= 1 && s.outline[0].code);
  assert.ok(s.key.length >= 1 && s.key[0].code);
  assert.match(s.em, /^#[0-9A-F]{6}$/);
  assert.ok(Array.isArray(s.sprays));
}
function assertLocksHeld(s, locks) {
  for (const [role, k] of Object.entries(locks)) {
    const cans = roleCans(s, role);
    if (k.can) {
      assert.ok(codes(cans).includes(k.can), `${s.type}: ${role} contains exact can ${k.can}`);
    } else if (role === 'fill') {
      const n = cans.filter(p => p.fam === k.family).length;
      if (NEUTRAL.includes(k.family)) assert.ok(n >= 1, `${s.type}: fill includes ${k.family}`);
      else assert.ok(n * 2 >= cans.length, `${s.type}: fill is at least half ${k.family} (${n}/${cans.length})`);
    } else if (role === 'background') {
      assert.equal(famOfHex(s.em), k.family, `${s.type}: emulsion ${s.em} reads as ${k.family}`);
      cans.forEach(p => assert.equal(p.fam, k.family, `${s.type}: spray ${p.name} is ${k.family}`));
    } else {
      assert.ok(cans.some(p => p.fam === k.family), `${s.type}: ${role} has a ${k.family} can`);
    }
  }
}

test('every colour family has cans', () => {
  for (const f of E.FAMILIES) assert.ok(E.PAL.some(p => p.fam === f), f);
});

test('no locks: every type gives a full scheme', () => {
  const rng = E.makeRng(1);
  for (let i = 0; i < 50; i++) for (const t of TYPE_IDS) {
    const s = E.generate(t, {}, rng);
    assert.ok(s, t);
    assertComplete(s);
    assert.deepEqual(s.locked, {});
  }
});

test('red wall + green fill: complementary is offered and every card keeps both locks', () => {
  const locks = { background: { family: 'red' }, fill: { family: 'green' } };
  for (let seed = 1; seed <= 40; seed++) {
    const r = E.generateAll(locks, E.makeRng(seed));
    const types = r.schemes.map(s => s.type);
    assert.ok(types.includes('complementary'), 'complementary present');
    assert.ok(!types.includes('mono'), 'mono cannot link red and green');
    assert.ok(!types.includes('triadic'), 'triadic cannot link red and green');
    r.schemes.forEach(s => { assertComplete(s); assertLocksHeld(s, locks); });
  }
});

test('exact-can locks appear in their role on every card', () => {
  const cases = [
    { fill: { can: 'LP-266' } }, { d3: { can: 'LP-208' } }, { highlight: { can: 'LP-110' } },
    { outline: { can: 'LP-207' } }, { keyline: { can: 'LP-413' } }, { background: { can: 'LP-137' } },
    { fill: { can: 'LP-266' }, background: { can: 'LP-137' } },
  ];
  for (const locks of cases) {
    const r = E.generateAll(locks, E.makeRng(7));
    assert.ok(r.schemes.length >= 1, JSON.stringify(locks));
    r.schemes.forEach(s => assertLocksHeld(s, locks));
  }
});

test('a type that cannot fit the locks is left out', () => {
  const locks = { fill: { family: 'red' }, d3: { family: 'red' } };
  const types = E.generateAll(locks, E.makeRng(3)).schemes.map(s => s.type);
  assert.ok(types.includes('mono'));
  assert.ok(!types.includes('complementary'));
  assert.ok(!types.includes('triadic'));
});

test('locks nothing can satisfy return no cards and name the conflict', () => {
  const r = E.generateAll({ fill: { family: 'green' }, d3: { family: 'green' }, keyline: { family: 'orange' } }, E.makeRng(5));
  assert.equal(r.schemes.length, 0);
  assert.ok(r.conflict.length >= 2);
});

test('neutral locks never rule a type out', () => {
  const r = E.generateAll({ background: { family: 'black' }, outline: { family: 'white' }, keyline: { family: 'grey' } }, E.makeRng(9));
  assert.equal(r.schemes.length, E.TYPES.length);
});

test('200 seeded runs with random locks: rules hold, nothing throws', () => {
  const rng = E.makeRng(2026);
  const pick = a => a[Math.floor(rng() * a.length)];
  let cards = 0;
  for (let i = 0; i < 200; i++) {
    const locks = {}, usedCans = new Set();
    const n = 1 + Math.floor(rng() * 3);
    for (let j = 0; j < n; j++) {
      const role = pick(E.ROLES);
      if (rng() < 0.5) locks[role] = { family: pick(E.FAMILIES) };
      else { let c; do { c = pick(E.PAL).code; } while (usedCans.has(c)); usedCans.add(c); locks[role] = { can: c }; }
    }
    const r = E.generateAll(locks, rng);
    if (!r.schemes.length) { assert.ok(r.conflict && r.conflict.length); continue; }
    for (const s of r.schemes) {
      cards++;
      assertComplete(s);
      assertLocksHeld(s, locks);
      const f = codes(s.fill);
      assert.equal(new Set(f).size, f.length, `${s.type}: no can twice in the fill`);
      if (SORTED_TYPES.includes(s.type))
        for (let k = 1; k < s.fill.length; k++) assert.ok(s.fill[k - 1].l >= s.fill[k].l, `${s.type}: fill runs light to dark`);
      const lockedCans = Object.values(locks).filter(k => k.can).map(k => k.can);
      const body = [...f, ...codes(s.d3), ...codes(s.sprays)].filter(c => !lockedCans.includes(c));
      assert.equal(new Set(body).size, body.length, `${s.type}: fill, 3D and wall sprays don't share a can`);
    }
  }
  assert.ok(cards > 300, `enough cards exercised (${cards})`);
});

const lens = s => ({ fill: s.fill.length, d3: s.d3.length, highlight: s.hi.length + s.acc.length,
  outline: s.outline.length, keyline: s.key.length, background: s.sprays.length });

test('section counts: every section holds the number of cans asked for', () => {
  const rng = E.makeRng(11);
  for (let i = 0; i < 60; i++) {
    const counts = {};
    for (const [role, [lo, hi]] of Object.entries(E.COUNT)) counts[role] = lo + Math.floor(rng() * (hi - lo + 1));
    for (const t of TYPE_IDS) {
      const s = E.generate(t, {}, rng, counts);
      assert.ok(s, t);
      const got = lens(s);
      for (const role of ['d3', 'highlight', 'outline', 'keyline', 'background'])
        assert.equal(got[role], counts[role], `${t}: ${role} ${got[role]} vs ${counts[role]}`);
      const minFill = ['route', 'clash'].includes(t) ? 2 : 1;
      assert.ok(got.fill <= Math.max(counts.fill, minFill) && got.fill >= Math.min(counts.fill, 3), `${t}: fill ${got.fill} vs ${counts.fill}`);
      const f = codes(s.fill);
      assert.equal(new Set(f).size, f.length, `${t}: no can twice in the fill`);
    }
  }
});

test('changing one section count leaves the base hue and wall alone', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const a = E.generate('triadic', {}, E.makeRng(seed), { d3: 1 });
    const b = E.generate('triadic', {}, E.makeRng(seed), { d3: 3 });
    assert.equal(a.em, b.em);
    assert.deepEqual(codes(a.fill), codes(b.fill));
  }
});

test('several locked cans in one section all appear, with the rest filled in', () => {
  const cases = [
    { fill: { cans: ['LP-266', 'LP-258'] } },                       // two greens
    { fill: { cans: ['LP-204'] }, outline: { cans: ['LP-208'] } },  // a fill and the outline
    { fill: { cans: ['LP-204', 'LP-122'] } },                       // blue and orange: needs a two-hue type
    { d3: { cans: ['LP-208', 'LP-207'] } },
    { highlight: { cans: ['LP-413'] }, background: { cans: ['LP-137', 'LP-138'] } },
  ];
  for (const locks of cases) for (let seed = 1; seed <= 10; seed++) {
    const r = E.generateAll(locks, E.makeRng(seed), { fill: 4 });
    assert.ok(r.schemes.length >= 1, JSON.stringify(locks));
    r.schemes.forEach(s => {
      for (const [role, k] of Object.entries(locks)) k.cans.forEach(c => assert.ok(codes(roleCans(s, role)).includes(c), `${s.type}: ${role} has ${c}`));
      assert.ok(s.fill.length >= 4 || ['route', 'clash'].includes(s.type) || s.fill.length >= 3, `${s.type}: fill topped up`);
      if (SORTED_TYPES.includes(s.type))
        for (let k = 1; k < s.fill.length; k++) assert.ok(s.fill[k - 1].l >= s.fill[k].l, `${s.type}: fill runs light to dark`);
    });
  }
  const types = E.generateAll({ fill: { cans: ['LP-204', 'LP-122'] } }, E.makeRng(1)).schemes.map(s => s.type);
  assert.ok(!types.includes('mono'), 'blue + orange fill cannot be mono');
});

test('a locked accent keeps the white highlight beside it', () => {
  const s = E.generate('split', { highlight: { cans: ['LP-413'] } }, E.makeRng(4));
  assert.deepEqual(codes(s.hi), ['LP-100']);
  assert.deepEqual(codes(s.acc), ['LP-413']);
});

test('adding or removing a colour keeps the other cans in that section and the rest of the scheme', () => {
  const rng = E.makeRng(21);
  let checked = 0;
  for (let i = 0; i < 40; i++) for (const t of TYPE_IDS) for (const role of E.ROLES) {
    const seed = Math.floor(rng() * 1e9);
    const s = E.generate(t, {}, E.makeRng(seed));
    const cur = codes(roleCans(s, role));
    const [lo, hi] = E.COUNT[role];
    const minN = role === 'fill' && ['route', 'clash'].includes(t) ? 2 : lo;
    const maxN = role === 'fill' && t === 'route' ? 5 : hi;
    if (cur.length < maxN) { // add one
      const a = E.generate(t, {}, E.makeRng(seed), { [role]: cur.length + 1 }, { [role]: cur });
      const after = codes(roleCans(a, role));
      cur.forEach(c => assert.ok(after.includes(c), `${t}/${role}: kept ${c} after adding`));
      assert.equal(after.length, cur.length + 1, `${t}/${role}: one more can`);
      // A multi-hue fade's wall sits past the end of its route, so a longer fill route moves it.
      if (!(t === 'route' && role === 'fill')) assert.equal(a.em, s.em, `${t}/${role}: wall emulsion unchanged`);
      checked++;
    }
    if (cur.length > minN) { // remove the first
      const rest = cur.slice(1);
      const r = E.generate(t, {}, E.makeRng(seed), { [role]: rest.length }, { [role]: rest });
      const after = codes(roleCans(r, role));
      assert.deepEqual([...after].sort(), [...rest].sort(), `${t}/${role}: only the removed can goes`);
      checked++;
    }
  }
  assert.ok(checked > 1000, `checked ${checked}`);
});

// ---- share links ----
const sameScheme = (a, b) => {
  for (const r of E.ROLES) assert.deepEqual(codes(E.sectionCans(a, r)), codes(E.sectionCans(b, r)), `${a.type}: ${r} cans match`);
  assert.equal(a.em, b.em, 'wall emulsion matches');
  assert.equal(a.type, b.type);
};

test('share link round trip: the opened scheme matches the shared one exactly', () => {
  const rng = E.makeRng(11);
  const lockSets = [{}, { fill: { family: 'green' }, background: { family: 'red' } }, { d3: { cans: ['LP-208'] }, highlight: { cans: ['LP-110', 'LP-413'] } }];
  const countSets = [{}, { fill: 5, background: 1 }, { d3: 2, outline: 2, keyline: 3 }];
  for (const locks of lockSets) for (const counts of countSets) for (const t of TYPE_IDS) {
    const seed = Math.floor(rng() * 4294967296);
    const s = E.generate(t, locks, E.makeRng(seed), counts);
    if (!s) continue;
    const q = E.encodeShare(s, locks, counts, seed);
    assert.ok(q.length < 200, `short link (${q.length} chars): ${q}`);
    const d = E.decodeShare('https://schemes.stuc.dev/?' + q);
    assert.equal(d.type, t);
    assert.equal(d.seed, seed >>> 0);
    assert.deepEqual(d.counts, counts);
    for (const [r, k] of Object.entries(locks)) {
      assert.deepEqual(d.locks[r].family || null, k.family || null);
      assert.deepEqual(d.locks[r].cans || [], k.cans || []);
    }
    const back = E.restoreShare(d).scheme;
    sameScheme(back, s);
    assert.deepEqual(Object.keys(back.locked).sort(), Object.keys(locks).sort());
  }
});

test('share link keeps hand-picked cans that differ from what the seed would give', () => {
  const s = E.generate('triadic', {}, E.makeRng(3));
  s.fill = ['LP-106', 'LP-108', 'LP-122'].map(E.byCode);
  s.em = '#123456';
  const back = E.restoreShare(E.decodeShare(E.encodeShare(s, {}, {}, 3))).scheme;
  sameScheme(back, s);
  assert.equal(back.bgDark, true);
});

test('a broken or tampered link is ignored, never thrown', () => {
  for (const q of ['', '?', '?t=nope', 't=split&f=zzz.999*.<script>&w=GGGGGG&n=f99.x3&s=!!']) {
    const d = E.decodeShare(q);
    if (d) {
      assert.deepEqual(d.cans.fill, []);
      assert.equal(d.em, null);
      assert.equal(d.counts.fill, 6, 'count is clamped');
      assert.equal(d.seed, null);
      assert.ok(E.restoreShare(d).scheme, 'still shows a scheme');
    }
  }
  assert.equal(E.decodeShare('?t=nope'), null);
});

test('picked emulsion: the wall is exactly that colour and the types fit its hue', () => {
  const locks = { background: { em: '#2a6fdb' } };
  const all = E.generateAll(locks, E.makeRng(7));
  assert.ok(all.schemes.length >= 1, 'at least one type fits a blue wall');
  for (const s of all.schemes) {
    assert.equal(s.em, '#2A6FDB', `${s.type}: emulsion is the picked colour`);
    assert.equal(s.emLabel, 'Your emulsion');
    assert.equal(s.bgDark, E.hexToHsl('#2A6FDB').l < 50);
  }
});

test('picked emulsion works with a family and exact wall cans too', () => {
  const can = E.PAL.find(p => p.fam === 'green' && p.s > 30).code;
  const s = E.generate('complementary', { background: { em: '#3C8D4A', cans: [can] } }, E.makeRng(3));
  if (s) {
    assert.equal(s.em, '#3C8D4A');
    assert.ok(codes(s.sprays).includes(can));
  }
  const grey = E.generateAll({ background: { em: '#808080' } }, E.makeRng(5));
  assert.equal(grey.schemes.length, E.TYPES.length, 'a neutral emulsion never rules a type out');
});

test('a bad picked emulsion is ignored, never an error', () => {
  assert.equal(E.normLock({ em: 'nope' }), null);
  assert.equal(E.generateAll({ background: { em: 'zzz' } }, E.makeRng(1)).schemes.length, E.TYPES.length);
});

test('share links carry a picked emulsion and bring it back kept', () => {
  const locks = { background: { em: '#C0FFEE' } };
  const s = E.generate('mono', locks, E.makeRng(11)) || E.generate('analogous', locks, E.makeRng(11));
  assert.ok(s);
  const q = E.encodeShare(s, locks, {}, 11);
  assert.match(q, /w=C0FFEE\*/);
  const d = E.decodeShare(q);
  assert.equal(d.locks.background.em, '#C0FFEE');
  const r = E.restoreShare(d);
  assert.equal(r.scheme.em, '#C0FFEE');
  // An emulsion that wasn't picked travels without the star and isn't a lock.
  const plain = E.generate('triadic', {}, E.makeRng(2));
  const d2 = E.decodeShare(E.encodeShare(plain, {}, {}, 2));
  assert.equal(d2.locks.background, undefined);
  assert.equal(d2.em, plain.em);
});

// ---- My scheme (built by hand) ----
test('my scheme starts with white highlight, black outline, light grey wall and empty sections', () => {
  const s = E.ownScheme(E.OWN_START);
  assert.equal(s.type, 'own');
  assert.deepEqual(codes(s.hi), ['LP-100']);
  assert.deepEqual(codes(s.outline), ['LP-104']);
  assert.equal(s.fill.length + s.d3.length + s.key.length + s.sprays.length + s.acc.length, 0);
  assert.equal(s.em, E.OWN_EM);
});

test('my scheme keeps cans in the order picked, drops unknown cans and repeats, caps each section', () => {
  const s = E.ownScheme({ fill: ['LP-122', 'LP-106', 'LP-106', 'LP-999'], highlight: ['LP-413', 'LP-100'], em: 'cc0e00' });
  assert.deepEqual(codes(s.fill), ['LP-122', 'LP-106']);
  assert.deepEqual(codes(s.hi), ['LP-413']);
  assert.deepEqual(codes(s.acc), ['LP-100']);
  assert.equal(s.em, '#CC0E00');
  assert.equal(s.bgDark, true);
  const many = E.ownScheme({ fill: E.PAL.slice(5, 20).map(p => p.code) });
  assert.equal(many.fill.length, E.COUNT.fill[1]);
});

test('my scheme share link round trip, padlocks included', () => {
  const s = E.ownScheme({ fill: ['LP-106', 'LP-122'], d3: ['LP-328', 'LP-277'], highlight: ['LP-100'], outline: [], keyline: ['LP-208'], background: ['LP-131'], em: '#CC0E00' });
  const locks = { d3: { cans: ['LP-328'] }, background: { em: '#CC0E00' } };
  const q = E.encodeShare(s, locks, {}, null);
  const d = E.decodeShare(q);
  assert.equal(d.type, 'own');
  assert.deepEqual(d.locks.d3.cans, ['LP-328']);
  assert.equal(d.locks.background.em, '#CC0E00');
  const back = E.restoreShare(d).scheme;
  assert.equal(back.type, 'own');
  for (const r of E.ROLES) assert.deepEqual(codes(E.sectionCans(back, r)), codes(E.sectionCans(s, r)), r);
  assert.equal(back.em, s.em);
  assert.deepEqual(Object.keys(back.locked).sort(), ['background', 'd3']);
});

test('locks no type fits still give a scheme of exactly the locked cans', () => {
  // The reported case: 3D Duesseldorf + Napoli padlocked, wall emulsion #CC0E00 picked.
  const locks = { d3: { cans: ['LP-328', 'LP-277'] }, background: { em: '#CC0E00' } };
  const all = E.generateAll(locks, E.makeRng(5));
  assert.equal(all.schemes.length, 0, 'no type fits these locks');
  const s = E.lockedScheme(locks);
  assert.deepEqual(codes(s.d3), ['LP-328', 'LP-277']);
  assert.equal(s.em, '#CC0E00');
  assert.deepEqual(codes(s.outline), ['LP-104']);
  assert.equal(s.fill.length, 0);
});

test('my scheme names the scheme types it already follows', () => {
  assert.equal(E.matchTypes(E.ownScheme(E.OWN_START)), null, 'no colour yet, nothing to judge');
  // Green fill, red 3D: opposite on the painter's wheel.
  const comp = E.matchTypes(E.ownScheme({ fill: ['LP-258', 'LP-259'], d3: ['LP-138'], highlight: ['LP-100'], outline: ['LP-104'] }));
  assert.ok(comp.includes('complementary'), comp.join());
  const none = E.matchTypes(E.ownScheme({ d3: ['LP-328', 'LP-277'], em: '#CC0E00' }));
  assert.ok(Array.isArray(none));
  // Copied into My scheme, a generated scheme nearly always reads as the type it came from.
  const rng = E.makeRng(9);
  for (const t of TYPE_IDS) {
    let hit = 0;
    for (let i = 0; i < 40; i++) {
      const m = E.matchTypes(E.ownScheme(E.picksOf(E.generate(t, {}, rng)))) || [];
      if (m.includes(t)) hit++;
    }
    assert.ok(hit >= 30, `${t}: ${hit}/40 read as ${t}`);
  }
});

// ---- how much of each colour shows (amounts) ----
test('amounts: equal by default, "more" gets a bigger band, "less" a smaller one', () => {
  const cans = ['LP-106', 'LP-108', 'LP-110'].map(E.byCode).filter(Boolean);
  assert.equal(cans.length, 3);
  const eq = E.bands(cans, {});
  eq.forEach(([a, b]) => assert.ok(Math.abs(b - a - 1 / 3) < 1e-9));
  const more = E.bands(cans, { [cans[1].code]: 'more' });
  assert.ok(Math.abs(more[1][1] - more[1][0] - 0.5) < 1e-9, 'more = half the run with three cans');
  assert.equal(more[2][1], 1);
  const less = E.bands(cans, { [cans[0].code]: 'less' });
  assert.ok(less[0][1] - less[0][0] < 1 / 3);
  assert.equal(E.bandAt(more, 0.3), 1);
  assert.equal(E.bandAt(more, 0.99), 2);
  assert.equal(E.amountOf({ x: 'bogus' }, 'x'), 'normal');
});

test('amounts: fill stops grow with the band, fade and clash both', () => {
  const s = E.ownScheme({ fill: ['LP-106', 'LP-108', 'LP-110'] });
  const solid = (stops, hex) => { const o = stops.filter(([, c]) => c === hex).map(([x]) => x); return Math.max(...o) - Math.min(...o); };
  const mid = s.fill[1].hex;
  const base = E.fillStops(s, {}), more = E.fillStops(s, { [s.fill[1].code]: 'more' });
  assert.ok(solid(more, mid) > solid(base, mid));
  assert.equal(base[0][0], 0); assert.equal(base[base.length - 1][0], 1);
  for (let i = 1; i < more.length; i++) assert.ok(more[i][0] >= more[i - 1][0], 'stops in order');
  const clash = { ...s, type: 'clash' };
  const cs = E.fillStops(clash, { [s.fill[0].code]: 'more' });
  assert.ok(Math.abs(cs[1][0] - 0.5) < 1e-9, 'clash block is half the letter');
});

test('amounts: travel in share links and old links have none', () => {
  const s = E.ownScheme({ fill: ['LP-106', 'LP-108', 'LP-110'], d3: ['LP-104', 'LP-208'].filter(c => E.byCode(c)) });
  const amt = { fill: { [s.fill[1].code]: 'more', [s.fill[2].code]: 'less' }, d3: {} };
  const q = E.encodeShare(s, {}, {}, null, amt);
  assert.match(q, /fa=nml/);
  assert.doesNotMatch(q, /da=/);
  const d = E.decodeShare(q);
  assert.deepEqual(d.amounts.fill, amt.fill);
  assert.doesNotMatch(E.encodeShare(s, {}, {}, null, {}), /fa=/);
  assert.deepEqual(E.decodeShare(E.encodeShare(s, {}, {}, null)).amounts.fill, {});
  assert.deepEqual(E.decodeShare(q.replace('fa=nml', 'fa=zzzzzzm')).amounts.fill, {}, 'junk ignored');
});
