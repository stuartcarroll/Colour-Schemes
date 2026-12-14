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
  return { fill: s.fill, d3: s.d3, highlight: s.hi, outline: [s.outline], keyline: [s.key], background: s.sprays }[role];
}
function assertComplete(s) {
  assert.ok(s.fill.length >= 2, 'fill has at least two cans');
  assert.equal(s.d3.length, 1);
  assert.ok(s.hi.length >= 1);
  assert.ok(s.outline && s.outline.code);
  assert.ok(s.key && s.key.code);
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
      assert.equal(cans[0].fam, k.family, `${s.type}: ${role} ${cans[0].name} is ${k.family}`);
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
