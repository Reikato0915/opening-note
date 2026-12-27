import { inMonth, isLate, isNow, isOpen, monthsOf, periodOf, rangeLabel, sortTodos } from '../derive.js';
import { h } from './dom.js';
import { ganttView } from './gantt.js';

const VAULT = 'Obsidian';
const noteUrl = (note) => `obsidian://open?vault=${VAULT}&file=${encodeURIComponent(note)}`;

export function todoRow(t, now, ctx) {
  const finished = !isOpen(t);
  const kind = finished ? 'done' : isLate(t, now) ? 'late' : t.important ? 'must' : 'other';
  return h('li', { class: `todo is-${kind}` },
    h('label', null,
      h('input', { type: 'checkbox', checked: t.status === 'done', disabled: t.status === 'skip', onchange: (e) => ctx.checkTodo(t.id, e.target.checked) }),
      h('span', { class: 'todo-body' },
        h('span', { class: 'todo-title' }, t.title),
        h('span', { class: 'todo-meta' }, `${rangeLabel(t)}・${t.category}${kind === 'late' ? '・時期を過ぎています' : t.important && !finished ? '・必須' : ''}${t.status === 'skip' ? '・やらない' : ''}`),
        t.note && h('span', { class: 'todo-note' }, t.note))),
    t.vaultNote && h('a', { class: 'note-link', href: noteUrl(t.vaultNote), 'aria-label': `${t.title}のノートを開く` }, 'ノート'));
}

const VIEWS = [['now', 'いま'], ['month', '月ごと'], ['gantt', '工程表'], ['all', '全部']];

export function todoView(ctx) {
  const { ui } = ctx;
  const todos = ctx.todos();
  const now = periodOf(new Date());
  const current = now.slice(0, 7);
  const month = ui.month ?? current;
  const active = todos.filter((t) => t.status !== 'skip');
  const done = active.filter((t) => t.status === 'done').length;

  const isGantt = ui.todoView === 'gantt';
  const items = ui.todoView === 'now' ? todos.filter((t) => isLate(t, now) || isNow(t, now))
    : ui.todoView === 'month' ? todos.filter((t) => inMonth(t, month)) : todos;

  return [
    h('header', { class: 'head' }, h('h1', null, 'ToDo・工程'), h('p', null, `${done} / ${active.length}件 済み`)),
    h('div', { class: 'segment', role: 'tablist' }, VIEWS.map(([key, label]) =>
      h('button', { type: 'button', role: 'tab', 'aria-selected': String(ui.todoView === key), onclick: () => ctx.setUi({ todoView: key }) }, label))),
    ui.todoView === 'month' && h('div', { class: 'months', 'data-keep-scroll': 'months' }, monthsOf(todos, current).map((m) => {
      const left = todos.filter((t) => isOpen(t) && inMonth(t, m)).length;
      return h('button', { type: 'button', class: m === ctx.view().openDate ? 'is-opening' : '', 'aria-pressed': String(m === month), onclick: () => ctx.setUi({ month: m }) },
        h('b', null, `${Number(m.slice(5))}月`), h('small', null, m === ctx.view().openDate ? '開業' : left > 0 ? `残り${left}` : '—'));
    })),
    isGantt ? ganttView(todos, now, ctx) : items.length === 0 ? h('p', { class: 'empty' }, 'この時期の項目はありません。') : h('ul', { class: 'todos' }, sortTodos(items, now).map((t) => todoRow(t, now, ctx))),
  ];
}
