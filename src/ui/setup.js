import { h } from './dom.js';

const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

/** 最初の1回だけの設定。ホーム画面のアプリとSafariは保管場所が別なので、先に追加してもらう */
export function setupView(ctx) {
  const error = h('p', { class: 'alert-box', role: 'alert', hidden: true });
  const input = h('textarea', { rows: 4, placeholder: 'KAIGYO1.…', 'aria-label': '接続コード', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false' });
  const submit = async (e) => {
    e.preventDefault();
    error.hidden = true;
    try {
      await ctx.connect(input.value);
    } catch (err) {
      error.textContent = err.message;
      error.hidden = false;
    }
  };
  return [
    h('header', { class: 'head' }, h('h1', null, '開業ノート'), h('p', null, '最初の1回だけ、Macとつなぎます')),
    !isStandalone() && h('section', { class: 'step is-first' }, h('h2', null, '先にホーム画面へ追加'), h('p', null, '共有ボタン →「ホーム画面に追加」。追加したアイコンから開き直して、下のコードを貼り付けてください。')),
    h('form', { class: 'step', onsubmit: submit },
      h('h2', null, '接続コードを貼り付ける'),
      h('p', null, 'Macの開業支援アプリで「何でもメモ・iPhone」→「接続コードをコピー」を押し、ここに貼り付けます。'),
      input, error,
      h('button', { type: 'submit', class: 'send' }, 'つなぐ'),
      ctx.snapshot && h('button', { type: 'button', class: 'quiet', onclick: () => ctx.go('home') }, 'やめる')),
  ];
}

export function settingsView(ctx) {
  return [
    h('header', { class: 'head' }, h('h1', null, '接続'), h('p', null, ctx.statusText())),
    ctx.error && h('p', { class: 'alert-box', role: 'alert' }, ctx.error),
    h('div', { class: 'step' },
      h('h2', null, '同期'),
      h('p', null, 'Macで最後に保存した内容が届きます。圏外で書いたメモは、次につながったときに送ります。'),
      h('button', { type: 'button', class: 'send', onclick: () => void ctx.sync() }, 'いま同期する')),
    h('div', { class: 'step' },
      h('h2', null, 'コードを貼り直す'),
      h('p', null, 'トークンを入れ替えたときに使います。書いたメモはそのまま残ります。'),
      h('button', { type: 'button', class: 'quiet', onclick: () => ctx.go('setup') }, '貼り直す')),
  ];
}
