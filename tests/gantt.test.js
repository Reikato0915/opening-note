import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ganttOf, mergeSpans } from '../src/gantt.js';

const todo = (id, category, start, end, status = 'todo') => ({ id, category, start, end, status, important: false });

test('旬の位置に直し、年をまたいでもつながる', () => {
  const g = ganttOf([todo('a', '契約', '2026-12-3', '2027-01-1')], '2026-12-3', '2027-02');
  assert.deepEqual(g.months, ['2026-12', '2027-01', '2027-02']);
  assert.deepEqual([g.count, g.now, g.opening], [9, 2, 6]);
  assert.deepEqual([g.groups[0].rows[0].start, g.groups[0].rows[0].end], [2, 3]);
});

test('分類ごとに早い順で並べ、済みと遅れを数える。やらない項目は出さない', () => {
  const g = ganttOf([
    todo('b', '契約', '2027-01-2', '2027-01-3'), todo('a', '契約', '2026-12-1', '2026-12-1'), todo('d', '契約', '2026-12-1', '2027-01-1', 'done'),
    todo('x', '契約', '2027-01-1', '2027-01-1', 'skip'), todo('u', '施工', null, null),
  ], '2026-12-3', '2027-01');
  assert.equal(g.groups.length, 1);
  assert.deepEqual(g.groups[0].rows.map((r) => r.todo.id), ['a', 'd', 'b']);
  assert.deepEqual([g.groups[0].total, g.groups[0].done, g.groups[0].late], [3, 1, 1]);
  assert.deepEqual(g.groups[0].spans, [{ start: 0, end: 0 }, { start: 4, end: 5 }]);
  assert.deepEqual(g.undated.map((t) => t.id), ['u']);
});

test('重なる期間と隣り合う期間だけをつなぐ', () => {
  assert.deepEqual(mergeSpans([{ start: 5, end: 6 }, { start: 0, end: 3 }, { start: 1, end: 2 }, { start: 4, end: 4 }, { start: 8, end: 9 }]), [{ start: 0, end: 6 }, { start: 8, end: 9 }]);
});
