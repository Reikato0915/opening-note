import { isLate, isOpen, rangeLabel } from '../derive.js';
import { ganttOf } from '../gantt.js';
import { h } from './dom.js';
import { todoRow } from './todo.js';

/** 位置はCSS変数で渡す。style属性はCSPで止まるので、部品を作ってから入れる */
function withVars(el, vars) {
  for (const [name, value] of Object.entries(vars)) el.style.setProperty(`--${name}`, String(value));
  return el;
}

const bar = ({ start, end }, className) => withVars(h('i', { class: className }), { start, span: end - start + 1 });
const column = (start, span, className) => withVars(h('div', { class: `gantt-col ${className}` }), { start, span });

function monthButton(month, index, openDate, ctx) {
  const isOpening = month === openDate;
  const number = Number(month.slice(5));
  const above = isOpening ? '開業' : index === 0 || number === 1 ? `’${month.slice(2, 4)}` : '';
  return h('button', {
    type: 'button', class: isOpening ? 'is-opening' : '', 'aria-label': `${month.slice(0, 4)}年${number}月の予定を見る`,
    onclick: () => ctx.setUi({ todoView: 'month', month }),
  }, h('small', null, above), String(number));
}

function row({ todo, start, end }, now, ctx) {
  const late = isLate(todo, now);
  const kind = !isOpen(todo) ? 'done' : late ? 'late' : todo.important ? 'must' : 'other';
  const expanded = ctx.ui.openTodo === todo.id;
  return [
    h('button', { type: 'button', class: `gantt-row is-${kind}`, 'aria-expanded': String(expanded), onclick: () => ctx.setUi({ openTodo: expanded ? null : todo.id }) },
      h('span', { class: 'gantt-label' }, h('span', null, todo.title), h('small', { class: late ? 'alert' : '' }, late ? '遅れ' : rangeLabel(todo))),
      h('span', { class: 'gantt-track' }, bar({ start, end }, `is-${kind}`))),
    expanded && h('ul', { class: 'todos gantt-open' }, todoRow(todo, now, ctx)),
  ];
}

function group(g, now, ctx) {
  const { openGroups } = ctx.ui;
  const expanded = openGroups.includes(g.category);
  const next = expanded ? openGroups.filter((c) => c !== g.category) : [...openGroups, g.category];
  return h('section', { 'aria-label': g.category },
    h('button', { type: 'button', class: 'gantt-group', 'aria-expanded': String(expanded), onclick: () => ctx.setUi({ openGroups: next }) },
      h('span', { class: 'gantt-label' }, h('span', null, g.category),
        h('small', { class: g.late > 0 ? 'alert' : '' }, `${g.late > 0 ? `遅れ${g.late}・` : ''}${g.done}/${g.total} 済み`)),
      h('span', { class: 'gantt-track' }, !expanded && g.spans.map((s) => bar(s, 'is-group')))),
    expanded && g.rows.map((r) => row(r, now, ctx)));
}

/** 画面幅に全期間を収める。題名は帯の上に置き、横に送らなくても読めるようにする */
export function ganttView(todos, now, ctx) {
  const { openDate } = ctx.view();
  const g = ganttOf(todos, now, openDate);
  const allOpen = g.groups.every((x) => ctx.ui.openGroups.includes(x.category));
  return [
    h('div', { class: 'gantt-tools' },
      h('p', { class: 'legend' }, [['is-must', '必須'], ['', 'その他'], ['is-late', '遅れ'], ['is-now', '今']].map(([c, label]) => h('span', null, h('i', { class: c }), label))),
      h('button', { type: 'button', class: 'link', onclick: () => ctx.setUi({ openGroups: allOpen ? [] : g.groups.map((x) => x.category) }) }, allOpen ? '全部閉じる' : '全部開く')),
    withVars(h('div', { class: 'gantt' },
      h('div', { class: 'gantt-months' }, g.months.map((m, i) => monthButton(m, i, openDate, ctx))),
      h('div', { class: 'gantt-body' },
        column(g.now, 1, 'is-now'), column(g.opening, 3, 'is-opening'),
        g.groups.map((x) => group(x, now, ctx)))), { count: g.count, months: g.months.length }),
    g.undated.length > 0 && h('section', { class: 'gantt-undated' },
      h('div', { class: 'section-head' }, h('h2', null, '時期未定'), h('span', null, `${g.undated.length}件`)),
      h('ul', { class: 'todos' }, g.undated.map((t) => todoRow(t, now, ctx)))),
  ];
}
