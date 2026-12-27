// Macが書く snapshot.json を読み、iPhoneが書く phone.json を送る。書き手が別なので衝突しない。
import { dropAcked } from './outbox.js';
import { seal, unseal } from './sealed.js';

/**
 * 1回分の同期。返り値は変わった分だけ。
 * getOutbox は送る直前に呼ぶ。通信中に書いたメモを取りこぼさないため。
 */
export async function syncOnce({ files, key, etag, sentKey, getOutbox }) {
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
  if (nextKey !== sentKey) {
    await files.write('phone.json', await seal(key, { entries: outbox }));
    result.sentKey = nextKey;
  }
  return result;
}
