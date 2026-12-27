import { man } from '../derive.js';
import { bundlesView } from './bundles.js';
import { amount, h } from './dom.js';
import { formView } from './estimate-form.js';

const yen = (v) => `${v.toLocaleString('ja-JP')}円`;
const small = (v) => (Math.abs(v) >= 1_000_000 ? man(v) : `${(Math.round(v / 1_000) / 10).toLocaleString('ja-JP')}万円`);
const sum = (items, key) => items.reduce((s, i) => s + i[key], 0);
const joined = (...parts) => parts.filter(Boolean).join('・');
const matches = (i, query) => query === '' || [i.title, i.vendor, ...i.quotes.flatMap((q) => [q.vendor, q.model])].join(' ').normalize('NFKC').toLowerCase().includes(query);

function quoteRow(ctx, group, item, q) {
  const canAdopt = ctx.canEdit() && !item.excluded;
  return h('li', { class: q.adopted ? 'is-adopted' : '' },
    h('div', { class: 'quote-body' },
      h('span', null, q.vendor || '業者名なし', h('small', null, joined(q.model, q.monthly > 0 && `月 ${small(q.monthly)}`)), q.note && h('small', { class: 'quote-note' }, q.note)),
      h('b', null, q.amount === 0 ? '金額未確認' : yen(q.amount))),
    h('div', { class: 'quote-foot' },
      q.pendingEntry && h('button', { type: 'button', class: 'link', onclick: () => ctx.withdrawEntry(q.pendingEntry) }, '追加を取り消す'),
      canAdopt ? h('button', { type: 'button', class: 'adopt', 'aria-pressed': String(q.adopted), onclick: () => ctx.adopt(group.key, item, q.adopted ? null : q.id) }, q.adopted ? '採用中' : '採用する')
        : q.adopted && h('small', null, '採用')));
}

/** 契約額が、採用した見積の額と違うときだけ知らせる */
function showsFinal(item) {
  const adopted = item.quotes.find((q) => q.adopted);
  return typeof item.final === 'number' && !item.excluded && (adopted?.id ?? null) === item.finalFor && item.final !== adopted?.amount;
}

function itemBody(ctx, group, item) {
  return [
    item.single !== undefined && h('p', { class: 'hint' }, `セット価格を割り振った額です（単品では${item.single === 0 ? '不明' : yen(item.single)}）。別の見積を採用すると、セットは外れます。`),
    item.single === undefined && showsFinal(item) && h('p', { class: 'hint' }, `契約額 ${yen(item.final)}で計上しています。別の見積を採用すると、その見積の金額に変わります。`),
    item.linked === false && !item.excluded && h('p', { class: 'hint' }, '採用しても、開業までの総額には入りません。入れるには、Macの「編集する」で計上先を選びます。'),
    item.quotes.length === 0 ? h('p', { class: 'hint' }, '見積はまだありません。') : h('ul', { class: 'quotes' }, item.quotes.map((q) => quoteRow(ctx, group, item, q))),
    ctx.canEdit() && h('div', { class: 'item-foot' },
      item.pendingEntry ? h('button', { type: 'button', class: 'link', onclick: () => ctx.withdrawEntry(item.pendingEntry) }, '品目の追加を取り消す')
        : h('button', { type: 'button', class: 'link', onclick: () => ctx.exclude(group.key, item, !item.excluded) }, item.excluded ? '導入する候補に戻す' : '導入しない'),
      !item.excluded && h('button', { type: 'button', class: 'quiet', onclick: () => ctx.openQuoteForm(group.key, item) }, '見積を追加')),
  ];
}

const itemRow = (ctx, group, item) =>
  h('details', {
    class: `estimate${item.excluded || item.status === '導入しない' ? ' is-out' : ''}`, open: ctx.openItems.has(item.id),
    ontoggle: (e) => { if (e.target.open) ctx.openItems.add(item.id); else ctx.openItems.delete(item.id); },
  },
  h('summary', null,
    h('span', { class: 'estimate-name' }, item.title, h('small', null, joined(item.vendor, item.status)), item.isPending && h('small', { class: 'pending' }, 'Mac反映待ち')),
    h('span', { class: 'estimate-amount' }, item.amount === 0 ? (item.status === '導入しない' ? '—' : '未定') : small(item.amount), item.monthly > 0 && h('small', null, `月 ${small(item.monthly)}`))),
  itemBody(ctx, group, item));

export function estimatesView(ctx) {
  if (ctx.form) return formView(ctx);
  const groups = ctx.estimates();
  const all = groups.flatMap((g) => g.items);
  const list = h('div');
  const fillList = () => {
    const query = ctx.ui.query.normalize('NFKC').toLowerCase().trim();
    const shown = groups.map((g) => ({ ...g, items: g.items.filter((i) => matches(i, query)) })).filter((g) => g.items.length > 0);
    list.replaceChildren(...(shown.length === 0 ? [h('p', { class: 'empty' }, '見つかりません。')] : shown.map((g) =>
      h('section', { class: 'group' },
        h('div', { class: 'section-head' }, h('h2', null, g.category), h('span', null, small(sum(g.items, 'amount')))),
        g.items.map((i) => itemRow(ctx, g, i))))));
  };
  // 検索は一覧だけを描き直す。入力欄ごと描き直すと、日本語の変換が途切れる
  const input = h('input', { type: 'search', class: 'search', placeholder: '品目・業者で探す', 'aria-label': '見積を探す', value: ctx.ui.query, oninput: (e) => { ctx.ui.query = e.target.value; fillList(); } });
  fillList();

  return [
    h('header', { class: 'head has-action' }, h('div', null, h('h1', null, '見積・機器'), h('p', null, '税込。押すと各社の見積が出ます')),
      ctx.canEdit() && h('button', { type: 'button', class: 'quiet', onclick: () => ctx.openRequestForm() }, '品目を追加')),
    h('section', { class: 'total' }, h('span', null, '初期費用', amount(man(sum(all, 'amount')))), h('span', null, '保守・利用料', amount(`${small(sum(all, 'monthly'))}/月`))),
    bundlesView(groups, ctx),
    input,
    list,
  ];
}
