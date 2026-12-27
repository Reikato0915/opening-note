// 見積の組み合わせ（セット価格・一体見積）。計算の決まりは Mac の clinic-planner/src/domain/quoteBundles.ts と同じ。
import { adoptEntry, excludeEntry } from './estimates.js';

/** 対象の見積と、その品目・分類。消えた見積があれば null */
export function membersOf(groups, bundle) {
  const found = bundle.quoteIds.map((id) => {
    for (const group of groups) for (const item of group.items) {
      const quote = item.quotes.find((q) => q.id === id);
      if (quote) return { group, item, quote };
    }
    return null;
  });
  return found.length > 0 && found.every(Boolean) ? found : null;
}

const isAdopted = (members) => members !== null && members.every(({ item, quote }) => quote.adopted && !item.excluded);

/** 総額を単品の額の比で割り振る。端数は最後に寄せる */
export function allocate(total, weights) {
  const sum = weights.reduce((s, w) => s + w, 0);
  const shares = weights.slice(0, -1).map((w) => Math.round(sum === 0 ? total / weights.length : (total * w) / sum));
  return [...shares, total - shares.reduce((s, v) => s + v, 0)];
}

/** 対象をすべて採用しているセットの価格を、品目に割り振る。1つでも替えると、残りは単品の額に戻る */
export function overlayBundles(groups, bundles = []) {
  const active = bundles.map((bundle) => ({ bundle, members: membersOf(groups, bundle) }))
    .filter(({ bundle, members }) => bundle.price !== null && isAdopted(members))
    .sort((a, b) => b.members.length - a.members.length)
    .reduce((used, x) => (used.some((u) => u.bundle.quoteIds.some((id) => x.bundle.quoteIds.includes(id))) ? used : [...used, x]), []);
  if (active.length === 0) return groups;
  const amounts = new Map(active.flatMap(({ bundle, members }) => {
    const shares = allocate(bundle.price, members.map((m) => m.item.amount));
    return members.map((m, i) => [m.item.id, { amount: shares[i], single: m.item.amount }]);
  }));
  return groups.map((g) => ({ ...g, items: g.items.map((i) => (amounts.has(i.id) ? { ...i, ...amounts.get(i.id) } : i)) }));
}

/** 同じ範囲の品目にそろえて総額で比べる。対象外の品目は、いまの採用で足す */
export function compareBundles(groups, bundles = []) {
  const rows = bundles.map((bundle) => ({ bundle, members: membersOf(groups, bundle) })).filter((r) => r.members);
  const ids = new Set(rows.flatMap((r) => r.members.map((m) => m.item.id)));
  const scope = groups.flatMap((g) => g.items).filter((i) => ids.has(i.id));
  const current = scope.reduce((s, i) => s + i.amount, 0);
  const single = (i) => i.single ?? i.amount;
  return rows.map(({ bundle, members }) => {
    const amounts = members.map(({ item, quote }) => (quote.adopted && !item.excluded ? single(item) : quote.amount));
    const price = bundle.price ?? (amounts.includes(0) ? null : amounts.reduce((s, a) => s + a, 0));
    const rest = scope.filter((i) => !i.excluded && !members.some((m) => m.item.id === i.id));
    const total = price === null ? null : price + rest.reduce((s, i) => s + single(i), 0);
    return { bundle, members, total, difference: total === null ? null : total - current, filled: rest.map((i) => i.title), adopted: isAdopted(members) };
  });
}

/** まとめて採用する操作。すでに採用している品目には触れない */
export function bundleEntries(groups, bundle) {
  return (membersOf(groups, bundle) ?? []).flatMap(({ group, item, quote }) => [
    ...(item.excluded ? [excludeEntry(item, group.key, false)] : []),
    ...(quote.adopted ? [] : [adoptEntry(item, group.key, quote.id)]),
  ]);
}
