import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addEstimateEntry, adoptEntry, excludeEntry, overlayEstimates, parseYen, quoteEntry, readQuoteForm, requestEntry, withdraw } from '../src/estimates.js';

const item = { id: 'est-1', title: 'エコー', vendor: 'A社', status: '決定', amount: 330, monthly: 1, excluded: false, linked: true, final: null, finalFor: 'q-1', finalMonthly: null, provisional: 50,
  quotes: [{ id: 'q-1', vendor: 'A社', model: '', amount: 330, monthly: 1, note: '', adopted: true }, { id: 'q-2', vendor: 'B社', model: '', amount: 220, monthly: null, note: '', adopted: false }] };
const other = { ...item, id: 'est-2' };
const view = { categories: [{ key: 'imaging', label: '大型' }, { key: 'it', label: 'IT' }], estimates: [{ key: 'imaging', category: '大型', items: [item, other] }] };
const find = (groups, id) => groups.flatMap((g) => g.items).find((i) => i.id === id);
const box = (...entries) => entries.reduce(addEstimateEntry, []);

test('金額の書き方をいくつか受け付ける', () => {
  assert.deepEqual(['1,200,000', '１２０万', '120.5万円', '5000円', 'abc', '', '-5', '99999999999'].map(parseYen), [1_200_000, 1_200_000, 1_205_000, 5000, null, null, null, null]);
});

test('採用を変えると、その品目だけ金額が変わる。外すと仮の額に戻る', () => {
  const next = overlayEstimates(view, box(adoptEntry(item, 'imaging', 'q-2')));
  assert.deepEqual([find(next, 'est-1').amount, find(next, 'est-1').monthly, find(next, 'est-1').vendor], [220, 0, 'B社']);
  assert.equal(find(next, 'est-2'), other);
  const none = find(overlayEstimates(view, box(adoptEntry(item, 'imaging', null))), 'est-1');
  assert.deepEqual([none.amount, none.status], [50, '検討中']);
});

test('同じ品目の採用は最後だけ送る。導入しないは0円', () => {
  const entries = box(adoptEntry(item, 'imaging', 'q-2'), adoptEntry(item, 'imaging', 'q-1'), excludeEntry(item, 'imaging', true));
  assert.equal(entries.length, 2);
  assert.deepEqual([find(overlayEstimates(view, entries), 'est-1').amount, find(overlayEstimates(view, entries), 'est-1').status], [0, '導入しない']);
});

test('契約額は、それを決めた見積を採用している間だけ使う', () => {
  const fixed = { ...view, estimates: [{ ...view.estimates[0], items: [{ ...item, final: 300 }] }] };
  const amountOf = (quoteId) => find(overlayEstimates(fixed, box(adoptEntry(item, 'imaging', quoteId))), 'est-1').amount;
  assert.deepEqual([amountOf('q-2'), amountOf('q-1'), amountOf(null)], [220, 300, 50]);
});

test('新しい品目に見積を足して採用でき、取り消すとまとめて消える', () => {
  const req = requestEntry({ title: ' 予約 ', category: 'it', note: '' });
  const target = { id: req.requestId, title: req.title };
  const { value } = readQuoteForm({ vendor: 'C社', model: '', amount: '10万', taxIncluded: false, monthly: '5,000', note: '' });
  const quote = quoteEntry(target, 'it', value);
  const entries = box(req, quote, adoptEntry(target, 'it', quote.quoteId));
  const made = find(overlayEstimates(view, entries), req.requestId);
  assert.deepEqual([made.title, made.amount, made.monthly, made.status], ['予約', 110_000, 5000, '決定']);
  assert.deepEqual(withdraw(entries, quote), [req]);
  assert.deepEqual(withdraw(entries, req), []);
});

test('入力の誤りを知らせる。金額の空欄は未確認として通す', () => {
  const form = { vendor: 'A', model: '', amount: '', taxIncluded: true, monthly: '', note: '' };
  assert.deepEqual([readQuoteForm(form).value.amount, readQuoteForm(form).value.monthly], [0, null]);
  assert.match(readQuoteForm({ ...form, vendor: ' ' }).error, /業者名/);
  assert.match(readQuoteForm({ ...form, amount: '約百万' }).error, /金額/);
  assert.match(readQuoteForm({ ...form, monthly: 'x' }).error, /月額/);
});

test('Macが古い形の内容を送っている間は、そのまま見せる', () => {
  const old = { estimates: [{ category: '大型', items: [] }] };
  assert.equal(overlayEstimates(old, box(excludeEntry(item, 'imaging', true))), old.estimates);
});
