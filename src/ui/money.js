import { man } from '../derive.js';
import { amount, h, s } from './dom.js';

const W = 340;
const H = 150;
const PAD = 6;

/** 現預金の推移。0円の線と、いちばん減る月に印を付ける */
function cashChart({ cash, minCash, minCashMonth }) {
  const top = Math.max(...cash, 0);
  const bottom = Math.min(...cash, 0);
  const x = (i) => PAD + (i / (cash.length - 1)) * (W - PAD * 2);
  const y = (v) => PAD + ((top - v) / (top - bottom || 1)) * (H - PAD * 2);
  const line = cash.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('');
  return h('figure', { class: 'chart' },
    h('figcaption', null, '現預金の推移（開業から36か月）'),
    s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `最低は${minCashMonth}か月目の${man(minCash)}、36か月目は${man(cash[cash.length - 1])}` },
      s('path', { d: `${line}L${x(cash.length - 1)} ${y(0)}L${x(0)} ${y(0)}Z`, class: 'chart-area' }),
      s('line', { x1: PAD, x2: W - PAD, y1: y(0), y2: y(0), class: 'chart-zero' }),
      s('path', { d: line, class: 'chart-line' }),
      s('circle', { cx: x(minCashMonth - 1), cy: y(minCash), r: 5, class: minCash < 0 ? 'chart-min is-alert' : 'chart-min' })),
    h('div', { class: 'chart-foot' }, [[1, cash[0]], [minCashMonth, minCash], [cash.length, cash[cash.length - 1]]].map(([month, value]) =>
      h('span', { class: value < 0 ? 'alert' : '' }, `${month}か月目`, h('b', null, man(value))))));
}

const line = (label, value, note) => h('div', { class: 'line' }, h('dt', null, label, note && h('small', null, note)), h('dd', null, value));

/** 収支の計算はMacで行うので、iPhoneで変えた見積はすぐには入らない */
export const pendingNote = (ctx) => h('p', { class: 'hint pending' }, `見積の変更${ctx.pendingEstimates()}件は、Macで反映するまで入っていません。`);

export function moneyView(ctx) {
  const { money, property } = ctx.view();
  const gap = money.funding - money.total;
  const largest = money.investments[0]?.amount ?? 1;
  return [
    h('header', { class: 'head' }, h('h1', null, 'お金'), h('p', null, '実際の費用での試算。直すのはMacで')),
    h('section', { class: 'total' }, h('span', null, '開業までの総額', amount(man(money.total))), h('span', { class: gap < 0 ? 'alert' : '' }, gap >= 0 ? '調達との差（余裕）' : '調達の不足', amount(man(Math.abs(gap))))),
    ctx.pendingEstimates() > 0 && pendingNote(ctx),
    cashChart(money),
    h('dl', { class: 'lines' },
      line('調達', man(money.funding)),
      line('運転資金', man(money.working)),
      line('家賃（税込）', `月 ${man(property.rent)}`, property.freeRent),
      line('機器・システムの保守', `月 ${(money.maintenance / 10_000).toFixed(1)}万円`),
      line('毎月の固定費', `月 ${man(money.monthlyFixed)}`, '人件費込み・軌道に乗った後'),
      line('軌道に乗った後の売上', `月 ${man(money.matureRevenue)}`, `1日${money.maturePatients}人`)),
    h('section', null,
      h('div', { class: 'section-head' }, h('h2', null, '総額の内訳'), h('span', null, '大きい順')),
      h('ul', { class: 'bars' }, money.investments.map((i) => {
        const bar = h('i');
        bar.style.width = `${Math.max(2, (i.amount / largest) * 100)}%`;
        return h('li', null, h('span', null, i.name), h('b', null, man(i.amount)), bar);
      }))),
    money.unpriced.length > 0 && h('section', { class: 'unpriced' }, h('h2', null, `金額が未定で、総額に入っていないもの ${money.unpriced.length}件`), h('p', null, money.unpriced.join('、'))),
  ];
}
