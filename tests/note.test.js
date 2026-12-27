import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daysUntil, inMonth, monthsOf, periodOf, rangeLabel, sortTodos } from '../src/derive.js';
import { createFiles, OfflineError } from '../src/github.js';
import { addEntry, allMemos, dropAcked, memoEntry, overlayTodos, todoEntry } from '../src/outbox.js';
import { importKey, parseCode, seal, unseal } from '../src/sealed.js';
import { newDevice, syncOnce } from '../src/sync.js';

const KEY = Buffer.alloc(32, 7).toString('base64url');
const code = (v) => `KAIGYO1.${Buffer.from(JSON.stringify(v)).toString('base64url')}`;
const good = { repo: 'me/data', token: 'github_pat_dummy_for_test_0001', key: KEY };

test('接続コードを読み、改行が混ざっても通す。壊れたものは断る', () => {
  assert.deepEqual(parseCode(` ${code(good).slice(0, 30)}\n${code(good).slice(30)} `), good);
  for (const bad of ['', 'abc', code({ ...good, key: 'x' }), code({ ...good, repo: '../x' })]) assert.throws(() => parseCode(bad), /接続コード/);
});

test('封は日本語でも往復でき、別の鍵では開かない', async () => {
  const key = await importKey(KEY);
  const text = await seal(key, { メモ: '看板🏥' });
  assert.deepEqual(await unseal(key, text), { メモ: '看板🏥' });
  await assert.rejects(unseal(await importKey(Buffer.alloc(32, 8).toString('base64url')), text));
});

test('同じToDoの操作は最後だけ残し、Macの内容に重ねる', () => {
  const box = addEntry(addEntry([], todoEntry('a', true)), todoEntry('a', false));
  assert.equal(box.length, 1);
  const todos = [{ id: 'a', status: 'done' }, { id: 'b', status: 'doing' }];
  assert.equal(overlayTodos(todos, box)[0].status, 'todo');
  assert.equal(overlayTodos(todos, box)[1], todos[1]);
});

test('届いたメモは送信待ちから外れ、二重に並ばない', () => {
  const memo = memoEntry('電話番号', '');
  const mac = [{ ...memo, status: 'new', result: '' }];
  assert.equal(allMemos(mac, [memo]).length, 1);
  assert.equal(allMemos([], [memo])[0].status, 'waiting');
  assert.deepEqual(dropAcked([memo], [memo.id]), []);
});

test('日付の計算', () => {
  assert.equal(daysUntil('2027-10', new Date(2026, 11, 27)), 278);
  assert.equal(periodOf(new Date(2026, 11, 21)), '2026-12-3');
  assert.equal(rangeLabel({ start: '2027-01-1', end: '2027-01-2' }), '1月上旬〜中旬');
  assert.equal(inMonth({ start: '2026-12-3', end: '2027-02-1' }, '2027-01'), true);
  assert.deepEqual(monthsOf([{ start: '2026-11-1', end: '2027-02-1' }], '2026-12'), ['2026-11', '2026-12', '2027-01', '2027-02']);
  const list = sortTodos([{ id: 'done', status: 'done', end: '2026-01-1' }, { id: 'now', status: 'todo', end: '2027-01-1' }, { id: 'late', status: 'todo', end: '2026-01-1' }], '2026-12-3');
  assert.deepEqual(list.map((t) => t.id), ['late', 'now', 'done']);
});

/** GitHubの代わり */
function fakeFiles(initial = {}) {
  const files = { ...initial };
  const writes = [];
  return {
    files, writes,
    read: async (f, etag) => (files[f] === undefined ? null : etag && etag === files[f] ? { unchanged: true } : { text: files[f], sha: 'x', etag: files[f] }),
    write: async (f, text) => { writes.push(f); files[f] = text; },
  };
}

test('通信中に書いたメモも送り、同じ内容は送り直さない', async () => {
  const key = await importKey(KEY);
  let outbox = [memoEntry('1件目', '')];
  const fake = fakeFiles({ 'snapshot.json': await seal(key, { view: {}, acked: [outbox[0].id], memos: [] }) });
  const read = fake.read;
  fake.read = async (...a) => { const r = await read(...a); outbox = [...outbox, memoEntry('通信中の2件目', 'todo')]; return r; };
  const first = await syncOnce({ files: fake, key, device: 'aaaa1111', etag: '', sentKey: '', getOutbox: () => outbox });
  assert.deepEqual((await unseal(key, fake.files['phone-aaaa1111.json'])).entries.map((e) => e.text), ['通信中の2件目']);
  fake.read = read;
  const rest = dropAcked(outbox, first.acked);
  const second = await syncOnce({ files: fake, key, device: 'aaaa1111', etag: first.etag, sentKey: first.sentKey, getOutbox: () => rest });
  assert.equal(fake.writes.length, 1);
  assert.equal(second.snapshot, undefined);
});

test('端末を分ける前の版から替わったら、自分の分を送ってから前のファイルを空にする', async () => {
  const key = await importKey(KEY);
  const memo = memoEntry('残っているメモ', '');
  const fake = fakeFiles({ 'phone.json': await seal(key, { entries: [memo] }) });
  await syncOnce({ files: fake, key, device: 'aaaa1111', hasOldFile: true, etag: '', sentKey: memo.id, getOutbox: () => [memo] });
  assert.equal((await unseal(key, fake.files['phone-aaaa1111.json'])).entries.length, 1);
  assert.deepEqual((await unseal(key, fake.files['phone.json'])).entries, []);
  assert.deepEqual(fake.writes.slice(-2).map((w) => (Array.isArray(w) ? w[0] : w)), ['phone-aaaa1111.json', 'phone.json']);
  assert.match(newDevice(), /^[a-z0-9]{8}$/);
});

test('圏外はエラーと区別する', async () => {
  const files = createFiles(good, async () => { throw new TypeError('network'); });
  await assert.rejects(files.read('x'), OfflineError);
});
