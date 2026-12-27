import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bundleEntries, compareBundles, overlayBundles } from '../src/bundles.js';
import { addEstimateEntry, overlayEstimates } from '../src/estimates.js';

const q = (id, amount, adopted) => ({ id, vendor: id, model: '', amount, monthly: null, note: '', adopted });
const item = (id, quotes, over = {}) => ({ id, title: id, excluded: false, linked: true, final: null, finalFor: null, finalMonthly: null, provisional: 0, monthly: 0, amount: quotes.find((x) => x.adopted)?.amount ?? 0, quotes, ...over });
const view = {
  categories: [{ key: 'imaging', label: '大型' }],
  estimates: [{ key: 'imaging', category: '大型', items: [item('X線', [q('x-a', 700, true), q('x-c', 0, false)]), item('FPD', [q('f-a', 300, true), q('f-c', 0, false)]), item('骨密度', [q('d-a', 500, true), q('d-b', 650, false)])] }],
  bundles: [{ id: 'a3', name: 'A社', quoteIds: ['x-a', 'f-a', 'd-a'], price: 1201, note: '' }, { id: 'ge', name: '混在', quoteIds: ['x-a', 'f-a', 'd-b'], price: null, note: '' }, { id: 'one', name: '一体', quoteIds: ['x-c', 'f-c'], price: 800, note: '' }],
};
const totalOf = (groups) => groups.flatMap((g) => g.items).reduce((s, i) => s + i.amount, 0);
const show = (entries) => overlayBundles(overlayEstimates(view, entries.reduce(addEstimateEntry, [])), view.bundles);

test('セットは全部採用のときだけ効き、比較の総額はMacの計算と同じになる', () => {
  const groups = show([]);
  assert.equal(totalOf(groups), 1201);
  assert.deepEqual(compareBundles(groups, view.bundles).map((r) => [r.total, r.difference, r.adopted]), [[1201, 0, true], [1650, 449, false], [1300, 99, false]]);
});

test('まとめて採用すると総額が替わり、戻すとセット価格も戻る', () => {
  const [a3, ge, one] = view.bundles;
  const toOne = bundleEntries(show([]), one);
  assert.equal(toOne.length, 2);
  assert.equal(totalOf(show(toOne)), 1300);
  const toGe = bundleEntries(show(toOne), ge);
  assert.equal(totalOf(show([...toOne, ...toGe])), 1650);
  assert.equal(totalOf(show([...toOne, ...toGe, ...bundleEntries(show([...toOne, ...toGe]), a3)])), 1201);
});

test('組み合わせを送ってこない間は、そのまま見せる', () => {
  assert.equal(overlayBundles(view.estimates, undefined), view.estimates);
  assert.deepEqual(compareBundles(view.estimates, undefined), []);
});
