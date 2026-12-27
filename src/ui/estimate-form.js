import { parseYen, withTax } from '../estimates.js';
import { h } from './dom.js';

const yen = (v) => `${v.toLocaleString('ja-JP')}円`;

/** 打った文字は ctx.form に残す。途中で閉じても、開き直せば続きから書ける */
const field = (ctx, name, label, props = {}, hint = null) =>
  h('label', { class: 'field' }, h('span', null, label), h(props.rows ? 'textarea' : 'input', {
    type: props.rows ? undefined : 'text', autocomplete: 'off', value: ctx.form[name], ...props,
    oninput: (e) => { ctx.patchForm({ [name]: e.target.value }); props.onread?.(); },
  }), hint);

const choice = (ctx, name, options) =>
  h('div', { class: 'segment', role: 'group' }, options.map(([value, label]) =>
    h('button', { type: 'button', 'aria-pressed': String(ctx.form[name] === value), onclick: (e) => {
      ctx.patchForm({ [name]: value });
      e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
      e.currentTarget.dispatchEvent(new CustomEvent('choose', { bubbles: true }));
    } }, label)));

const frame = (ctx, title, lead, fields) => [
  h('header', { class: 'head' }, h('h1', null, title), h('p', null, lead)),
  ctx.form.error && h('p', { class: 'alert-box', role: 'alert' }, ctx.form.error),
  h('form', { class: 'step', onsubmit: (e) => { e.preventDefault(); void ctx.saveForm(); } },
    fields,
    h('div', { class: 'form-foot' },
      h('button', { type: 'button', class: 'quiet', onclick: () => ctx.closeForm() }, 'やめる'),
      h('button', { type: 'submit', class: 'send' }, '追加する'))),
];

function quoteForm(ctx) {
  const readout = h('small', { class: 'readout', 'aria-live': 'polite' });
  const read = () => {
    const amount = parseYen(ctx.form.amount);
    readout.textContent = ctx.form.amount.trim() === '' ? '空欄なら、金額は未確認として残します' : amount === null ? '例：1,200,000 または 120万' : `税込 ${yen(withTax(amount, ctx.form.taxIncluded))}`;
  };
  read();
  const tax = choice(ctx, 'taxIncluded', [[true, '税込'], [false, '税別']]);
  tax.addEventListener('choose', read);
  return frame(ctx, '見積を追加', ctx.form.title, [
    field(ctx, 'vendor', '業者名'),
    field(ctx, 'model', '機種・プラン（なくても可）'),
    field(ctx, 'amount', '金額（円）', { onread: read }, readout),
    tax,
    field(ctx, 'monthly', '保守・利用料の月額（税込・わかれば）'),
    field(ctx, 'note', 'メモ', { rows: 2, maxlength: 2000 }),
    choice(ctx, 'adopt', [[false, '比較に追加'], [true, 'これを採用する']]),
  ]);
}

const requestForm = (ctx) => frame(ctx, '品目を追加', '追加したあと、見積を足せます', [
  field(ctx, 'title', '品目名', { maxlength: 200 }),
  h('label', { class: 'field' }, h('span', null, '区分'),
    h('select', { onchange: (e) => ctx.patchForm({ category: e.target.value }) },
      ctx.view().categories.map(({ key, label }) => h('option', { value: key, selected: key === ctx.form.category }, label)))),
  field(ctx, 'note', 'メモ', { rows: 2, maxlength: 2000 }),
]);

export const formView = (ctx) => (ctx.form.kind === 'quote' ? quoteForm(ctx) : requestForm(ctx));
