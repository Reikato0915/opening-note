import { daysUntil, isLate, isNow, man, periodLabel, periodOf, sortTodos } from '../derive.js';
import { amount, h } from './dom.js';
import { composer } from './memo.js';
import { pendingNote } from './money.js';
import { todoRow } from './todo.js';

const figure = (label, value, note, alert, onclick) =>
  h('button', { type: 'button', class: `figure${alert ? ' is-alert' : ''}`, onclick }, h('span', null, label), amount(value), h('small', null, note));

export function homeView(ctx) {
  const view = ctx.view();
  const { money } = view;
  const today = new Date();
  const now = periodOf(today);
  const todos = ctx.todos();
  const due = sortTodos(todos.filter((t) => isLate(t, now) || isNow(t, now)), now);
  const active = todos.filter((t) => t.status !== 'skip');
  const percent = active.length === 0 ? 0 : Math.round((active.filter((t) => t.status === 'done').length / active.length) * 100);
  const days = daysUntil(view.openDate, today);
  const gap = money.funding - money.total;
  const bar = h('i');
  bar.style.width = `${percent}%`;

  return [
    h('section', { class: 'countdown' },
      h('p', null, `${Number(view.openDate.slice(0, 4))}年${Number(view.openDate.slice(5))}月 開業まで`),
      h('p', { class: 'days' }, h('b', null, String(Math.max(days, 0))), '日'),
      h('div', { class: 'progress', role: 'img', 'aria-label': `工程の${percent}%が済み` }, bar),
      h('p', { class: 'progress-label' }, `工程の${percent}%が済み`)),
    composer(ctx, 2),
    ctx.pendingEstimates() > 0 && pendingNote(ctx),
    h('section', { class: 'figures', 'aria-label': 'お金の要点' },
      figure('開業までの総額', man(money.total), gap >= 0 ? `調達に対し余裕 ${man(gap)}` : `調達に対し不足 ${man(-gap)}`, gap < 0, () => ctx.go('money')),
      figure('最低の現預金', man(money.minCash), `開業${money.minCashMonth}か月目`, money.minCash < 0, () => ctx.go('money')),
      figure('毎月の固定費', man(money.monthlyFixed), '人件費込み・軌道に乗った後', false, () => ctx.go('money')),
      figure('黒字になる月', money.breakEvenMonth ? `${money.breakEvenMonth}か月目` : '未達', money.breakEvenMonth ? '税引後' : '36か月以内に黒字化しません', !money.breakEvenMonth, () => ctx.go('money'))),
    h('section', null,
      h('div', { class: 'section-head' }, h('h2', null, 'いまやること'), h('span', null, `${periodLabel(now)}・${due.length}件`)),
      due.length === 0 ? h('p', { class: 'empty' }, 'この時期の項目は終わっています。') : h('ul', { class: 'todos' }, due.map((t) => todoRow(t, now, ctx)))),
  ];
}
