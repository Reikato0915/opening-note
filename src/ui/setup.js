import { h } from './dom.js';

const isStandalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;

/** 最初の1回だけの設定。ホーム画面のアプリとSafariは保管場所が別なので、先に追加してもらう */
export function setupView(ctx) {
  const { text, busy, error } = ctx.setup;
  const isWaiting = ctx.isConnected() && !ctx.snapshot && !busy && !error;
  return [
    h('header', { class: 'head' }, h('h1', null, '開業ノート'), h('p', null, '最初の1回だけ、Macとつなぎます')),
    (error || ctx.error) && h('p', { class: 'alert-box', role: 'alert' }, error || ctx.error),
    isWaiting && h('section', { class: 'step is-first', role: 'status' }, h('h2', null, 'つながりました'), h('p', null, 'Macから内容が届くのを待っています。Macで開業支援アプリを開いてください。届くと自動で切り替わります。')),
    !isStandalone() && h('section', { class: 'step is-first' }, h('h2', null, '先にホーム画面へ追加'), h('p', null, '共有ボタン →「ホーム画面に追加」。追加したアイコンから開き直して、下のコードを貼り付けてください。')),
    h('form', { class: 'step', onsubmit: (e) => { e.preventDefault(); void ctx.connect(); } },
      h('h2', null, '接続コードを貼り付ける'),
      h('p', null, 'Macの開業支援アプリで「何でもメモ・iPhone」→「接続コードをコピー」を押し、ここに貼り付けます。'),
      h('textarea', {
        rows: 4, value: text, disabled: busy, placeholder: 'KAIGYO1.…', 'aria-label': '接続コード', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
        oninput: (e) => { ctx.setup = { ...ctx.setup, text: e.target.value }; },
      }),
      h('button', { type: 'submit', class: 'send', disabled: busy }, busy ? 'つないでいます' : 'つなぐ'),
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
