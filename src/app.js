import { agoLabel } from './derive.js';
import { bundleEntries, overlayBundles } from './bundles.js';
import { addEstimateEntry, adoptEntry, excludeEntry, overlayEstimates, pendingEstimateCount, quoteEntry, readQuoteForm, requestEntry, withdraw } from './estimates.js';
import { createFiles, OfflineError } from './github.js';
import { addEntry, dropAcked, memoEntry, overlayTodos, todoEntry } from './outbox.js';
import { importKey, parseCode } from './sealed.js';
import { newDevice, syncOnce } from './sync.js';
import { h } from './ui/dom.js';
import { estimatesView } from './ui/estimates.js';
import { homeView } from './ui/home.js';
import { memoView } from './ui/memo.js';
import { moneyView } from './ui/money.js';
import { settingsView, setupView } from './ui/setup.js';
import { todoView } from './ui/todo.js';
import * as vault from './vault.js';

const VIEWS = { home: homeView, todo: todoView, memo: memoView, estimates: estimatesView, money: moneyView, settings: settingsView, setup: setupView };
const EMPTY_DRAFT = { text: '', tag: '' };
const EMPTY_FORM = { error: '', vendor: '', model: '', amount: '', taxIncluded: true, monthly: '', note: '', adopt: false };
const RESYNC_MS = 60_000;
const SEND_DELAY_MS = 1_500;
const WAIT_MAC_MS = 10_000;

const app = document.getElementById('app');
const tabs = document.getElementById('tabs');

let key = null;
let connection = null;
let meta = { etag: '', sentKey: '' };
/** 端末ごとの番号。iPhoneとiPadで別のファイルに書くために使う */
let device = null;
let syncing = null;
let sendTimer = 0;
let waitTimer = 0;
let lastSync = 0;

const ctx = {
  tab: 'home',
  ui: { todoView: 'now', month: null, query: '', openGroups: [], openTodo: null },
  snapshot: null,
  outbox: [],
  draft: EMPTY_DRAFT,
  /** 見積・品目の入力中の内容。null なら一覧を見せる */
  form: null,
  openItems: new Set(),
  setup: { text: '', busy: false, error: '' },
  error: '',
  state: 'idle',

  view: () => ctx.snapshot.view,
  estimates: () => overlayBundles(overlayEstimates(ctx.snapshot.view, ctx.outbox), ctx.snapshot.view.bundles),
  pendingEstimates: () => pendingEstimateCount(ctx.outbox),
  /** Macが新しい形の内容を送ってくるまでは、見るだけにする */
  canEdit: () => Boolean(ctx.snapshot.view.categories),
  todos: () => overlayTodos(ctx.snapshot.view.todos, ctx.outbox),

  go(tab) {
    ctx.tab = tab;
    render();
    scrollTo(0, 0);
  },
  setUi(changes) {
    ctx.ui = { ...ctx.ui, ...changes };
    render();
  },

  setDraft(changes) {
    ctx.draft = { ...ctx.draft, ...changes };
    void vault.put(key, 'draft', ctx.draft);
  },
  async addMemo() {
    if (ctx.draft.text.trim() === '') return;
    await setOutbox(addEntry(ctx.outbox, memoEntry(ctx.draft.text, ctx.draft.tag)));
    ctx.setDraft(EMPTY_DRAFT);
    document.activeElement?.blur();
    render();
    toast('メモを残しました');
    void ctx.sync();
  },
  async editMemo(memo) {
    if (ctx.draft.text.trim() !== '') return toast('書きかけのメモを残してから直してください');
    await setOutbox(ctx.outbox.filter((e) => e.id !== memo.id));
    ctx.setDraft({ text: memo.text, tag: memo.tag });
    render();
    app.querySelector('textarea')?.focus();
  },
  checkTodo: (id, done) => record(addEntry(ctx.outbox, todoEntry(id, done))),

  adopt: (category, item, quoteId) => record(addEstimateEntry(ctx.outbox, adoptEntry(item, category, quoteId))),
  adoptBundle: (bundle) => record(bundleEntries(ctx.estimates(), bundle).reduce(addEstimateEntry, ctx.outbox)),
  exclude: (category, item, excluded) => record(addEstimateEntry(ctx.outbox, excludeEntry(item, category, excluded))),
  withdrawEntry: (target) => record(withdraw(ctx.outbox, target)),

  openQuoteForm: (category, item) => openForm({ kind: 'quote', category, requestId: item.id, title: item.title }),
  openRequestForm: () => openForm({ kind: 'request', category: 'clinical', title: '' }),
  patchForm(changes) {
    ctx.form = { ...ctx.form, ...changes };
    void vault.put(key, 'form', ctx.form);
  },
  closeForm() {
    ctx.form = null;
    void vault.put(key, 'form', null);
    render();
    scrollTo(0, formScroll);
  },
  async saveForm() {
    const { form } = ctx;
    const { error, entries } = form.kind === 'quote' ? quoteFormEntries(form) : requestFormEntries(form);
    if (error) {
      ctx.patchForm({ error });
      render();
      scrollTo(0, 0);
      return;
    }
    // 先に閉じる。続けて2回押しても、二重に追加しない
    ctx.closeForm();
    ctx.openItems.add(entries[0].requestId);
    await record(entries.reduce(addEstimateEntry, ctx.outbox));
    toast('追加しました');
  },

  /** 結果は ctx.setup に残す。同期のたびに画面を描き直すので、部品に直接書くと消える */
  async connect() {
    document.activeElement?.blur();
    setSetup({ busy: true, error: '' });
    try {
      await saveConnection(parseCode(ctx.setup.text));
      // コードにはトークンが入っている。読み終えたら画面に残さない
      ctx.setup = { ...ctx.setup, text: '' };
      await ctx.sync();
      if (ctx.error) throw new Error(ctx.error);
      if (ctx.state === 'offline') throw new Error('圏外です。つながる場所で開き直すと、自動で続きを行います');
      setSetup({ busy: false });
      if (ctx.snapshot) ctx.go('home');
    } catch (e) {
      setSetup({ busy: false, error: e.message });
    }
  },
  isConnected: () => connection !== null,

  sync() {
    if (!connection) return Promise.resolve();
    // 同期中に書いたものは、終わってからもう一度送る
    syncing ??= runSync().finally(() => {
      syncing = null;
      const waiting = ctx.outbox.map((e) => e.id).join(',');
      if (ctx.state === 'ok' && waiting !== meta.sentKey) void ctx.sync();
    });
    return syncing;
  },

  statusText() {
    if (ctx.state === 'syncing') return '同期中';
    const age = ctx.snapshot?.sentAt ? `Macの内容は${agoLabel(ctx.snapshot.sentAt, Date.now())}のもの` : 'Macの内容はまだ届いていません';
    const waiting = ctx.outbox.length > 0 ? `・Macの受け取り待ち ${ctx.outbox.length}件` : '';
    return ctx.state === 'offline' ? `圏外です。${age}${waiting}` : `${age}${waiting}`;
  },
};

let formScroll = 0;
function openForm(values) {
  formScroll = scrollY;
  ctx.patchForm({ ...EMPTY_FORM, ...values });
  render();
  scrollTo(0, 0);
}

function quoteFormEntries(form) {
  const { error, value } = readQuoteForm(form);
  if (error) return { error };
  const item = { id: form.requestId, title: form.title };
  const quote = quoteEntry(item, form.category, value);
  return { entries: form.adopt ? [quote, adoptEntry(item, form.category, quote.quoteId)] : [quote] };
}

function requestFormEntries(form) {
  return form.title.trim() === '' ? { error: '品目名を入れてください' } : { entries: [requestEntry(form)] };
}

/** 端末に残してから描き直す。続けて操作することが多いので、送るのは少し待ってまとめて行う */
async function record(outbox) {
  await setOutbox(outbox);
  render();
  clearTimeout(sendTimer);
  sendTimer = setTimeout(() => void ctx.sync(), SEND_DELAY_MS);
}

function setSetup(changes) {
  ctx.setup = { ...ctx.setup, ...changes };
  render();
}

async function saveConnection(code) {
  const nextKey = await importKey(code.key);
  await vault.saveKey(nextKey);
  key = nextKey;
  connection = { repo: code.repo, token: code.token };
  meta = { etag: '', sentKey: '' };
  await setDevice(device ?? { id: newDevice(), hasOldFile: false });
  // 鍵が替わっても、書いたメモはそのまま新しい鍵で残し直す
  await Promise.all([vault.put(key, 'connection', connection), vault.put(key, 'outbox', ctx.outbox), vault.put(key, 'draft', ctx.draft), vault.put(key, 'form', ctx.form), vault.put(key, 'meta', meta)]);
  void navigator.storage?.persist?.();
}

async function setDevice(next) {
  device = next;
  await vault.put(key, 'device', next);
}

async function setOutbox(next) {
  ctx.outbox = next;
  await vault.put(key, 'outbox', next);
}

async function runSync() {
  ctx.state = 'syncing';
  renderStatus();
  try {
    const files = createFiles(connection);
    const result = await syncOnce({ files, key, device: device.id, hasOldFile: device.hasOldFile, etag: meta.etag, sentKey: meta.sentKey, getOutbox: () => ctx.outbox });
    if (result.acked.length > 0) await setOutbox(dropAcked(ctx.outbox, result.acked));
    if (result.snapshot) {
      ctx.snapshot = result.snapshot;
      await vault.put(key, 'snapshot', result.snapshot);
    }
    if (device.hasOldFile) await setDevice({ id: device.id, hasOldFile: false });
    meta = { etag: result.etag ?? meta.etag, sentKey: result.sentKey ?? meta.sentKey };
    await vault.put(key, 'meta', meta);
    ctx.state = 'ok';
    ctx.error = '';
    lastSync = Date.now();
    // 文字を打っている途中で描き直すと、変換中の文字が消える
    if (!isTyping()) render();
  } catch (e) {
    ctx.state = e instanceof OfflineError ? 'offline' : 'error';
    ctx.error = ctx.state === 'offline' ? '' : e.message;
    if (!ctx.snapshot && !isTyping()) render();
  }
  renderStatus();
  // 初回は、Macから届くまで見に行き続ける
  clearTimeout(waitTimer);
  if (!ctx.snapshot && ctx.state !== 'error' && document.visibilityState === 'visible') waitTimer = setTimeout(() => void ctx.sync(), WAIT_MAC_MS);
}

const isTyping = () => document.activeElement?.matches('textarea, select, input:not([type=checkbox])') ?? false;

function render() {
  const tab = ctx.snapshot || ctx.tab === 'setup' ? ctx.tab : 'setup';
  const scrolls = new Map([...app.querySelectorAll('[data-keep-scroll]')].map((el) => [el.dataset.keepScroll, el.scrollLeft]));
  const isMain = tab !== 'setup';
  app.replaceChildren(...[isMain && statusButton(), ...VIEWS[tab](ctx)].flat().filter(Boolean));
  app.querySelectorAll('[data-keep-scroll]').forEach((el) => {
    if (scrolls.has(el.dataset.keepScroll)) el.scrollLeft = scrolls.get(el.dataset.keepScroll);
    else el.querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  });
  tabs.hidden = !isMain;
  tabs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
}

function statusButton() {
  return h('button', { type: 'button', id: 'status', class: `status is-${ctx.state}`, onclick: () => ctx.go('settings') }, statusLabel());
}
function statusLabel() {
  if (ctx.state === 'syncing') return '同期中';
  if (ctx.state === 'error') return '同期できません';
  const age = ctx.snapshot?.sentAt ? agoLabel(ctx.snapshot.sentAt, Date.now()) : '';
  return `${ctx.state === 'offline' ? '圏外・' : ''}更新 ${age}${ctx.outbox.length > 0 ? `・待ち${ctx.outbox.length}` : ''}`;
}
function renderStatus() {
  const el = document.getElementById('status');
  if (!el) return;
  el.className = `status is-${ctx.state}`;
  el.textContent = statusLabel();
}

let toastTimer = 0;
function toast(text) {
  document.querySelector('.toast')?.remove();
  document.body.append(h('p', { class: 'toast', role: 'status' }, text));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => document.querySelector('.toast')?.remove(), 2_400);
}

tabs.addEventListener('click', (e) => {
  const tab = e.target.closest('button')?.dataset.tab;
  if (tab) ctx.go(tab);
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (!isTyping()) render();
  if (Date.now() - lastSync > RESYNC_MS || ctx.outbox.length > 0 || !ctx.snapshot) void ctx.sync();
});
addEventListener('online', () => void ctx.sync());

async function start() {
  key = (await vault.loadKey()) ?? null;
  if (key) {
    [connection, ctx.snapshot, ctx.outbox, ctx.draft, ctx.form, meta, device] = await Promise.all([
      vault.get(key, 'connection', null), vault.get(key, 'snapshot', null), vault.get(key, 'outbox', []), vault.get(key, 'draft', EMPTY_DRAFT), vault.get(key, 'form', null), vault.get(key, 'meta', meta), vault.get(key, 'device', null),
    ]);
    // 端末を分ける前の版から使っているときは、前のファイルを片付ける
    if (connection && !device) await setDevice({ id: newDevice(), hasOldFile: true });
    // 内容が消えて印だけ残っていると「変わっていない」と返され、いつまでも表示できない
    if (!ctx.snapshot) meta = { ...meta, etag: '' };
  }
  render();
  void ctx.sync();
}

if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller);
  // 新しい版に替わったら読み直す。書きかけの文字は残してあるので消えない
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController && !isTyping()) location.reload(); });
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
start().catch((e) => app.replaceChildren(h('p', { class: 'alert-box' }, `開けませんでした：${e.message}`)));
