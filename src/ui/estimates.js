import { man } from '../derive.js';
import { amount, h } from './dom.js';

const yen = (v) => `${v.toLocaleString('ja-JP')}円`;
const small = (v) => (Math.abs(v) >= 1_000_000 ? man(v) : `${(Math.round(v / 1_000) / 10).toLocaleString('ja-JP')}万円`);

export function estimatesView(ctx) {
  const groups = ctx.view().estimates;
  const matches = (i, query) => query === '' || [i.title, i.vendor, ...i.quotes.flatMap((q) => [q.vendor, q.model])].join(' ').normalize('NFKC').toLowerCase().includes(query);
  const sum = (items, key) => items.reduce((s, i) => s + i[key], 0);
  const all = groups.flatMap((g) => g.items);

  const list = h('div');
  const fillList = () => {
    const query = ctx.ui.query.normalize('NFKC').toLowerCase().trim();
    const shown = groups.map((g) => ({ ...g, items: g.items.filter((i) => matches(i, query)) })).filter((g) => g.items.length > 0);
    list.replaceChildren(...(shown.length === 0 ? [h('p', { class: 'empty' }, '見つかりません。')] : shown.map((g) =>
      h('section', { class: 'group' },
        h('div', { class: 'section-head' }, h('h2', null, g.category), h('span', null, small(sum(g.items, 'amount')))),
        g.items.map((i) => h('details', { class: `estimate${i.status === '導入しない' ? ' is-out' : ''}` },
          h('summary', null,
            h('span', { class: 'estimate-name' }, i.title, h('small', null, [i.vendor, i.status].filter(Boolean).join('・'))),
            h('span', { class: 'estimate-amount' }, i.amount === 0 ? '未定' : small(i.amount), i.monthly > 0 && h('small', null, `月 ${small(i.monthly)}`))),
          i.quotes.length === 0 ? h('p', { class: 'empty' }, '見積はまだありません。') : h('ul', { class: 'quotes' }, i.quotes.map((q) =>
            h('li', { class: q.adopted ? 'is-adopted' : '' }, h('span', null, q.vendor || '業者名なし', h('small', null, [q.model, q.adopted ? '採用' : ''].filter(Boolean).join('・'))), h('b', null, yen(q.amount)))))))))));
  };
  // 検索は一覧だけを描き直す。入力欄ごと描き直すと、日本語の変換が途切れる
  const input = h('input', { type: 'search', class: 'search', placeholder: '品目・業者で探す', 'aria-label': '見積を探す', value: ctx.ui.query, oninput: (e) => { ctx.ui.query = e.target.value; fillList(); } });
  fillList();

  return [
    h('header', { class: 'head' }, h('h1', null, '見積・機器'), h('p', null, '税込。押すと各社の見積が出ます')),
    h('section', { class: 'total' }, h('span', null, '初期費用', amount(man(sum(all, 'amount')))), h('span', null, '保守・利用料', amount(`${small(sum(all, 'monthly'))}/月`))),
    input,
    list,
  ];
}
