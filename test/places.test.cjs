const { test } = require('node:test'); const eq = require('node:assert').deepStrictEqual;
const { displayFor, viewOf } = require('../places.cjs');
const d = (id, x) => ({ id, bounds: { x, y: 0, width: 1920, height: 1080 } });
const id = (v, ds, taken) => displayFor(v, ds, 1, taken)?.id ?? null;
test('one screen: everything is a small window', () => { for (const v of ['front', 'notes', 'pastor']) eq(id(v, [d(1, 0)]), null); });
test('a projector: the front takes it, the others never cover it', () => { const s = [d(1, 0), d(2, 1920)]; eq(id('front', s), 2); eq(id('notes', s, { front: 2 }), null); eq(id('pastor', s, { front: 2 }), null); });
test('three screens', () => { const s = [d(1, 0), d(3, 3840), d(2, 1920)]; eq(id('front', s), 2); eq(id('pastor', s, { front: 2 }), 3); eq(id('notes', s, { front: 2, pastor: 3 }), null); });
test('four screens', () => { const s = [d(1, 0), d(2, 1920), d(3, 3840), d(4, 5760)]; eq(id('notes', s, { front: 2 }), 3); eq(id('pastor', s, { front: 2, notes: 3 }), 4); });
test('links', () => { const h = 'https://whetstonebible.com'; eq(viewOf(h + '/present/screen?view=notes', h), 'notes'); eq(viewOf(h + '/present/screen', h), 'front'); eq(viewOf('https://evil.com/present/screen', h), null); eq(viewOf(h + '/bible', h), null); eq(viewOf('nonsense', h), null); });
