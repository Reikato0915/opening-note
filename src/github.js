// 非公開リポジトリのファイル1つの読み書き。
const API = 'https://api.github.com';
const TIMEOUT_MS = 12_000;

const describe = (status) => {
  if (status === 401) return 'トークンの期限が切れています。Macでトークンを入れ替え、接続コードを貼り直してください';
  if (status === 403) return 'GitHubに断られました。トークンの権限か、時間あたりの回数の上限です';
  if (status === 404) return '置き場が見つかりません。Macの接続コードを貼り直してください';
  return `GitHubのエラーです（${status}）`;
};

export class OfflineError extends Error {}

export function createFiles({ repo, token }, fetcher = (...args) => fetch(...args)) {
  const call = async (path, init = {}) => {
    try {
      return await fetcher(`${API}/repos/${repo}${path}`, {
        ...init,
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...init.headers },
      });
    } catch {
      throw new OfflineError('つながっていません');
    }
  };

  const decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

  return {
    /** etag が前回と同じなら中身を取らない（変わっていないときの通信を減らす） */
    async read(file, etag = '') {
      const res = await call(`/contents/${file}`, etag ? { headers: { 'If-None-Match': etag } } : {});
      if (res.status === 304) return { unchanged: true };
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(describe(res.status));
      const meta = await res.json();
      return { text: decode(meta.content), sha: meta.sha, etag: res.headers.get('etag') ?? '' };
    },

    async write(file, text) {
      for (let attempt = 0; attempt < 2; attempt++) {
        const current = await this.read(file);
        const res = await call(`/contents/${file}`, {
          method: 'PUT',
          body: JSON.stringify({ message: 'sync', content: btoa(text), ...(current ? { sha: current.sha } : {}) }),
        });
        if (res.ok) return;
        if (res.status !== 409 && res.status !== 422) throw new Error(describe(res.status));
      }
      throw new Error('送れませんでした。もう一度お試しください');
    },
  };
}
