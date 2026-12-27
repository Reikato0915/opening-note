// 暗号化の封。Mac側（clinic-planner/server/src/lib/phone/sealed.ts）と同じ形式。
const IV_BYTES = 12;
const KEY_BYTES = 32;

const toBase64 = (bytes) => {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const fromBase64Url = (text) => fromBase64(text.replace(/-/g, '+').replace(/_/g, '/'));

/** 取り出せない形で読み込む。端末に残しても、鍵の中身は読み出せない */
export async function importKey(text) {
  const raw = fromBase64Url(text);
  if (raw.length !== KEY_BYTES) throw new Error('鍵の長さが不正です');
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function seal(key, value) {
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value)));
  return JSON.stringify({ v: 1, iv: toBase64(iv), ct: toBase64(new Uint8Array(ct)) });
}

export async function unseal(key, text) {
  const { v, iv, ct } = JSON.parse(text);
  if (v !== 1) throw new Error('対応していない形式です');
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(iv) }, key, fromBase64(ct));
  return JSON.parse(new TextDecoder().decode(plain));
}

const CODE_PREFIX = 'KAIGYO1.';

/** Macでコピーした接続コードを読む */
export function parseCode(input) {
  const text = String(input ?? '').replace(/\s+/g, '');
  try {
    if (!text.startsWith(CODE_PREFIX)) throw new Error();
    const { repo, token, key } = JSON.parse(new TextDecoder().decode(fromBase64Url(text.slice(CODE_PREFIX.length))));
    if (!/^[A-Za-z0-9-]+\/(?!\.+$)[\w.-]+$/.test(repo) || !/^[A-Za-z0-9_]{20,255}$/.test(token) || fromBase64Url(key).length !== KEY_BYTES) throw new Error();
    return { repo, token, key };
  } catch {
    throw new Error('接続コードが正しくありません。Macの「接続コードをコピー」を押してから、もう一度貼り付けてください');
  }
}
