import { agoLabel } from '../derive.js';
import { allMemos } from '../outbox.js';
import { h } from './dom.js';

const TAGS = [['', '目印なし'], ['todo', 'やること'], ['money', '見積・お金'], ['improve', 'アプリの改善']];
const STATUS = { waiting: '送信待ち', new: 'Macに届いています', todo: 'ToDoに追加', estimate: '見積に追加', improve: '改善要望', done: '済み' };

/** 書いた文字は打つたびに端末へ残す。途中で閉じても消えない */
export function composer(ctx, rows) {
  const { draft } = ctx;
  const send = h('button', { type: 'submit', class: 'send', disabled: draft.text.trim() === '' }, 'メモを残す');
  return h('form', { class: 'composer', onsubmit: (e) => { e.preventDefault(); void ctx.addMemo(); } },
    h('textarea', {
      rows, value: draft.text, placeholder: '思いついたことを何でも', 'aria-label': 'メモ',
      oninput: (e) => { ctx.setDraft({ text: e.target.value }); send.disabled = e.target.value.trim() === ''; },
    }),
    h('div', { class: 'composer-foot' },
      h('div', { class: 'chips', role: 'group', 'aria-label': '目印' }, TAGS.slice(1).map(([key, label]) =>
        h('button', {
          type: 'button', 'aria-pressed': String(draft.tag === key),
          onclick: (e) => {
            const tag = ctx.draft.tag === key ? '' : key;
            ctx.setDraft({ tag });
            e.currentTarget.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget && tag !== '')));
          },
        }, label))),
      send));
}

export function memoView(ctx) {
  const memos = allMemos(ctx.snapshot?.memos ?? [], ctx.outbox);
  return [
    h('header', { class: 'head' }, h('h1', null, '何でもメモ'), h('p', null, 'Macに届き、ToDoや見積に振り分けられます')),
    composer(ctx, 5),
    memos.length === 0 ? h('p', { class: 'empty' }, 'まだメモはありません。') : h('ul', { class: 'memos' }, memos.map((m) =>
      h('li', { class: `is-${m.status}` },
        h('p', null, m.text),
        h('div', { class: 'memo-meta' },
          h('span', null, `${agoLabel(m.at, Date.now())}${m.tag ? `・${TAGS.find(([k]) => k === m.tag)?.[1] ?? ''}` : ''}・${STATUS[m.status] ?? ''}${m.result ? `：${m.result}` : ''}`),
          m.status === 'waiting' && h('button', { type: 'button', onclick: () => ctx.editMemo(m) }, '直す'))))),
  ];
}
