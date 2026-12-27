// Macが書く snapshot.json を読み、端末ごとのファイルを送る。書き手が別なので衝突しない。
import { dropAcked } from './outbox.js';
import { seal, unseal } from './sealed.js';

/** 端末を分ける前の版が書いていたファイル */
const OLD_FILE = 'phone.json';
export const newDevice = () => crypto.randomUUID().slice(0, 8);

/**
 * 1回分の同期。返り値は変わった分だけ。
 * getOutbox は送る直前に呼ぶ。通信中に書いたメモを取りこぼさないため。
 * hasOldFile なら、自分の分を送り終えてから前の版のファイルを空にする。取り消した操作が残らないようにするため。
 */
export async function syncOnce({ files, key, device, hasOldFile = false, etag, sentKey, getOutbox }) {
  const result = {};
  const remote = await files.read('snapshot.json', etag);
  let acked = [];
  if (remote && !remote.unchanged) {
    try {
      result.snapshot = await unseal(key, remote.text);
    } catch {
      throw new Error('Macの内容を開けません。Macの接続コードを貼り直してください');
    }
    result.etag = remote.etag;
    acked = result.snapshot.acked ?? [];
  }

  result.acked = acked;
  const outbox = dropAcked(getOutbox(), acked);
  const nextKey = outbox.map((e) => e.id).join(',');
  if (nextKey !== sentKey || hasOldFile) {
    await files.write(`phone-${device}.json`, await seal(key, { entries: outbox }));
    result.sentKey = nextKey;
  }
  if (hasOldFile) await files.write(OLD_FILE, await seal(key, { entries: [] }));
  return result;
}
