import { compareBundles } from '../bundles.js';
import { man } from '../derive.js';
import { h } from './dom.js';

function differenceText(value) {
  if (value === null) return '';
  if (value === 0) return 'いまと同額';
  return `いまより${man(Math.abs(value))}${value < 0 ? '安い' : '高い'}`;
}

function row(r, ctx) {
  const { bundle, members } = r;
  return h('li', { class: r.adopted ? 'is-adopted' : '' },
    h('div', { class: 'quote-body' },
      h('span', null, bundle.name || members.map((m) => m.item.title).join('＋'),
        h('small', null, `${members.map((m) => m.item.title).join('＋')}${bundle.price === null ? '・単品の合計' : ''}`),
        r.filled.length > 0 && h('small', null, `${r.filled.join('・')}は、いまの採用を足した額`),
        bundle.note && h('small', { class: 'quote-note' }, bundle.note)),
      h('b', null, r.total === null ? '金額不明' : man(r.total),
        h('small', { class: r.difference > 0 ? 'is-more' : r.difference < 0 ? 'is-less' : '' }, differenceText(r.difference)))),
    ctx.canEdit() && h('div', { class: 'quote-foot' },
      h('button', { type: 'button', class: 'adopt', 'aria-pressed': String(r.adopted), disabled: r.adopted, onclick: () => ctx.adoptBundle(bundle) }, r.adopted ? '採用中' : 'まとめて採用')));
}

/** セット価格の入力はMacで行う。ここでは比べて選ぶだけ */
export function bundlesView(groups, ctx) {
  const rows = compareBundles(groups, ctx.view().bundles);
  if (rows.length === 0) return null;
  return h('details', { class: 'estimate bundles', open: ctx.openItems.has('bundles'),
    ontoggle: (e) => { if (e.target.open) ctx.openItems.add('bundles'); else ctx.openItems.delete('bundles'); } },
  h('summary', null, h('span', { class: 'estimate-name' }, '組み合わせで比べる', h('small', null, 'セット価格・一体見積の総額')), h('span', { class: 'estimate-amount' }, `${rows.length}件`)),
  h('ul', { class: 'quotes' }, rows.map((r) => row(r, ctx))));
}
