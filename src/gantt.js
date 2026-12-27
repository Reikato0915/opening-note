// 工程表の計算。横の位置は「旬」の通し番号で決める。
import { isLate, isOpen, monthsOf } from './derive.js';

export function periodIndex(p) {
  const [y, m, part] = p.split('-').map(Number);
  return (y * 12 + m - 1) * 3 + part - 1;
}

const isDated = (t) => Boolean(t.start && t.end);
const span = (t, from) => ({ start: periodIndex(t.start) - from, end: periodIndex(t.end) - from });

/** 重なる期間と続きの期間をつなぐ。分類を閉じているときの帯に使う */
export function mergeSpans(spans) {
  return [...spans].sort((a, b) => a.start - b.start).reduce((merged, s) => {
    const last = merged[merged.length - 1];
    if (!last || s.start > last.end + 1) return [...merged, s];
    return [...merged.slice(0, -1), { start: last.start, end: Math.max(last.end, s.end) }];
  }, []);
}

/** やらないと決めた項目は出さない。時期の無い項目は undated に分ける */
export function ganttOf(todos, now, openDate) {
  const active = todos.filter((t) => t.status !== 'skip');
  const dated = active.filter(isDated);
  const months = monthsOf([...dated, { start: `${openDate}-1`, end: `${openDate}-3` }], now.slice(0, 7));
  const from = periodIndex(`${months[0]}-1`);
  // 早く始まる分類から並べる
  const sorted = [...dated].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const groups = [...new Set(sorted.map((t) => t.category))].map((category) => {
    const items = sorted.filter((t) => t.category === category);
    return {
      category,
      total: items.length,
      done: items.filter((t) => t.status === 'done').length,
      late: items.filter((t) => isLate(t, now)).length,
      spans: mergeSpans(items.filter(isOpen).map((t) => span(t, from))),
      rows: items.map((todo) => ({ todo, ...span(todo, from) })),
    };
  });
  return {
    months, groups,
    count: months.length * 3,
    now: periodIndex(now) - from,
    opening: periodIndex(`${openDate}-1`) - from,
    undated: active.filter((t) => !isDated(t)),
  };
}
