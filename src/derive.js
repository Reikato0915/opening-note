// 日付で変わるもの。Macから届いた時点ではなく、開いた日で計算する。
const DAY_MS = 86_400_000;
const PARTS = ['上旬', '中旬', '下旬'];

export const man = (v) => `${Math.round(v / 10_000).toLocaleString('ja-JP')}万円`;

/** 開業月の1日までの日数 */
export function daysUntil(month, today) {
  const [y, m] = month.split('-').map(Number);
  return Math.round((new Date(y, m - 1, 1) - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / DAY_MS);
}

export function periodOf(d) {
  const part = d.getDate() <= 10 ? 1 : d.getDate() <= 20 ? 2 : 3;
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${part}`;
}

export function periodLabel(p) {
  const [, m, part] = p.split('-').map(Number);
  return `${m}月${PARTS[part - 1]}`;
}

export function rangeLabel(t) {
  if (!t.start || !t.end) return '時期未定';
  if (t.start === t.end) return periodLabel(t.start);
  return t.start.slice(0, 7) === t.end.slice(0, 7) ? `${periodLabel(t.start)}〜${PARTS[Number(t.end.slice(-1)) - 1]}` : `${periodLabel(t.start)}〜${periodLabel(t.end)}`;
}

export const isOpen = (t) => t.status === 'todo' || t.status === 'doing';
export const isLate = (t, now) => isOpen(t) && Boolean(t.end) && t.end < now;
export const isNow = (t, now) => isOpen(t) && Boolean(t.start && t.end) && t.start <= now && now <= t.end;
export const inMonth = (t, month) => Boolean(t.start && t.end) && t.start <= `${month}-3` && t.end >= `${month}-1`;

/** 遅れ → 必須 → 終わりの早い順 → 済み */
export function sortTodos(todos, now) {
  const rank = (t) => (t.status === 'skip' ? 4 : t.status === 'done' ? 3 : isLate(t, now) ? 0 : t.important ? 1 : 2);
  return [...todos].sort((a, b) => rank(a) - rank(b) || (a.end ?? '9').localeCompare(b.end ?? '9'));
}

/** 項目のある月を、空の月も含めて並べる */
export function monthsOf(todos, current) {
  const all = [current, ...todos.flatMap((t) => [t.start, t.end]).filter(Boolean).map((p) => p.slice(0, 7))].sort();
  const months = [];
  let [y, m] = all[0].split('-').map(Number);
  const last = all[all.length - 1];
  for (;;) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    months.push(key);
    if (key >= last) return months;
    if (++m > 12) { m = 1; y++; }
  }
}

/** 「3分前」。Macから届いた内容の新しさを示す */
export function agoLabel(iso, now) {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 1) return 'たった今';
  if (minutes < 60) return `${minutes}分前`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}時間前`;
  return `${Math.round(minutes / 1440)}日前`;
}
