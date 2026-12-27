// 見積の操作。iPhoneでは記録だけして、反映はMacが行う。届くまでは、ここで重ねて見せる。
const newId = () => crypto.randomUUID();
const MAX_YEN = 10_000_000_000;

const entry = (item, category, change, now = new Date()) =>
  ({ kind: 'estimate', id: newId(), at: now.toISOString(), requestId: item.id, title: item.title, category, note: '', ...change });

export const adoptEntry = (item, category, quoteId) => entry(item, category, { op: 'adopt', quoteId });
export const excludeEntry = (item, category, excluded) => entry(item, category, { op: 'exclude', excluded });
export const requestEntry = ({ title, category, note }) => entry({ id: `est-${newId()}`, title: title.trim() }, category, { op: 'request', note: note.trim() });
export const quoteEntry = (item, category, q) => entry(item, category, { op: 'quote', quoteId: `q-${newId()}`, ...q });

/** 「1,234,000」「１２０万」「120万円」を円にする。読めなければ null */
export function parseYen(text) {
  const m = /^(\d+(?:\.\d+)?)(万)?円?$/.exec(text.normalize('NFKC').replace(/[,\s]/g, ''));
  if (!m) return null;
  const yen = Math.round(Number(m[1]) * (m[2] ? 10_000 : 1));
  return yen <= MAX_YEN ? yen : null;
}

export const withTax = (amount, taxIncluded) => (taxIncluded ? amount : Math.round(amount * 1.1));

/** 入力欄の内容を確かめる。{ error } か { value } を返す */
export function readQuoteForm(f) {
  if (f.vendor.trim() === '') return { error: '業者名を入れてください' };
  const amount = f.amount.trim() === '' ? 0 : parseYen(f.amount);
  if (amount === null) return { error: '金額が読み取れません。例：1,200,000 または 120万' };
  const monthly = f.monthly.trim() === '' ? null : parseYen(f.monthly);
  if (monthly === null && f.monthly.trim() !== '') return { error: '月額が読み取れません。例：5,000' };
  return { value: { vendor: f.vendor.trim(), model: f.model.trim(), amount, taxIncluded: f.taxIncluded, monthly, note: f.note.trim() } };
}

/** 採用と「導入しない」は、同じ品目なら最後の操作だけ残す */
export function addEstimateEntry(outbox, next) {
  const isSingle = next.op === 'adopt' || next.op === 'exclude';
  return [...outbox.filter((e) => !(isSingle && e.kind === 'estimate' && e.op === next.op && e.requestId === next.requestId)), next];
}

/** Macに届く前の追加を取り消す。それを前提にした操作も一緒に消す */
export function withdraw(outbox, target) {
  return outbox.filter((e) => {
    if (e.kind !== 'estimate' || e.requestId !== target.requestId) return true;
    if (target.op === 'request') return false;
    return e.id !== target.id && !(e.op === 'adopt' && e.quoteId === target.quoteId);
  });
}

/** Mac（clinic-planner/src/domain/estimates.ts）と同じ順：導入しない → 契約額 → 採用見積 → 仮の額 */
function settle(item) {
  const adopted = item.quotes.find((q) => q.adopted);
  // 契約額は、それを決めた見積を採用している間だけ使う
  const isFinal = (adopted?.id ?? null) === item.finalFor;
  const final = isFinal ? item.final : null;
  const isFixed = item.excluded || final !== null || Boolean(adopted);
  return {
    ...item,
    vendor: adopted?.vendor ?? '',
    amount: item.excluded ? 0 : final ?? adopted?.amount ?? item.provisional,
    monthly: item.excluded ? 0 : (isFinal ? item.finalMonthly : null) ?? adopted?.monthly ?? 0,
    status: item.excluded ? '導入しない' : isFixed ? '決定' : item.quotes.length === 0 ? '見積なし' : '検討中',
    isPending: true,
  };
}

const newItem = (e) => ({ id: e.requestId, title: e.title, excluded: false, linked: false, final: null, finalFor: null, finalMonthly: null, provisional: 0, quotes: [], pendingEntry: e.op === 'request' ? e : undefined });

function change(item, e) {
  if (e.op === 'exclude') return { ...item, excluded: e.excluded };
  if (e.op === 'adopt') return { ...item, quotes: item.quotes.map((q) => ({ ...q, adopted: q.id === e.quoteId })) };
  if (e.op === 'quote' && !item.quotes.some((q) => q.id === e.quoteId)) {
    return { ...item, quotes: [...item.quotes, { id: e.quoteId, vendor: e.vendor, model: e.model, amount: withTax(e.amount, e.taxIncluded), monthly: e.monthly, note: e.note, adopted: false, pendingEntry: e }] };
  }
  return item;
}

/** Macの内容に、まだ反映されていない操作を重ねる。触っていない品目はMacの計算をそのまま使う */
export function overlayEstimates(view, outbox) {
  const changes = outbox.filter((e) => e.kind === 'estimate');
  if (!view.categories || changes.length === 0) return view.estimates;
  const groups = view.categories.map(({ key, label }) => ({ key, category: label, items: view.estimates.find((g) => g.key === key)?.items ?? [] }));
  return changes.reduce((list, e) => {
    const exists = list.some((g) => g.items.some((i) => i.id === e.requestId));
    if (!exists && e.op !== 'request' && e.op !== 'quote') return list;
    return list.map((g) => {
      const items = !exists && g.key === e.category ? [...g.items, newItem(e)] : g.items;
      return { ...g, items: items.map((i) => (i.id === e.requestId ? settle(change(i, e)) : i)) };
    });
  }, groups).filter((g) => g.items.length > 0);
}

export const pendingEstimateCount = (outbox) => outbox.filter((e) => e.kind === 'estimate').length;
