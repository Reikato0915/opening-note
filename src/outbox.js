// iPhoneで書いて、まだMacが受け取っていないもの。

const newId = () => crypto.randomUUID();

export const memoEntry = (text, tag, now = new Date()) => ({ kind: 'memo', id: newId(), text: text.trim(), tag, at: now.toISOString() });
export const todoEntry = (todoId, done, now = new Date()) => ({ kind: 'todo', id: newId(), todoId, done, at: now.toISOString() });

/** 同じToDoの操作は最後の1つだけ残す。行き来した途中の操作は送らない */
export function addEntry(outbox, entry) {
  const rest = entry.kind === 'todo' ? outbox.filter((e) => !(e.kind === 'todo' && e.todoId === entry.todoId)) : outbox;
  return [...rest, entry];
}

/** Macが受け取ったものを外す */
export const dropAcked = (outbox, acked) => {
  const done = new Set(acked);
  return outbox.filter((e) => !done.has(e.id));
};

/** Macの内容に、まだ届いていない済みを重ねる */
export function overlayTodos(todos, outbox) {
  const changes = new Map(outbox.filter((e) => e.kind === 'todo').map((e) => [e.todoId, e.done]));
  return todos.map((t) => {
    const done = changes.get(t.id);
    return done === undefined || done === (t.status === 'done') ? t : { ...t, status: done ? 'done' : 'todo' };
  });
}

/** Macに届いたメモと送信待ちのメモを、新しい順に1列にする */
export function allMemos(macMemos, outbox) {
  const arrived = new Set(macMemos.map((m) => m.id));
  const waiting = outbox.filter((e) => e.kind === 'memo' && !arrived.has(e.id)).map((e) => ({ ...e, status: 'waiting', result: '' }));
  return [...waiting, ...macMemos].sort((a, b) => b.at.localeCompare(a.at));
}
