// 内蔵の声の資産の取得・検証・保持・削除(Cache API)。声ごとに別のキャッシュに持つ。
// 取得した資産はサイズと SHA-256 を確かめ、通ったものだけ保存する。
import { VOICE_ASSETS, VOICE_BASE_URL, totalBytes } from './manifest';
import type { BuiltinVoiceId, VoiceAsset } from './manifest';

const HASH_HEADER = 'x-voice-sha256';
export const cacheName = (id: BuiltinVoiceId): string => `osaka-kenpo-voice-${id}-v1`;

export interface CacheLike {
  match(url: string): Promise<Response | undefined>;
  put(url: string, response: Response): Promise<void>;
  delete(url: string | Request): Promise<boolean>;
  keys(): Promise<readonly { url: string }[]>;
}

export interface StoreDeps {
  caches: { open(name: string): Promise<CacheLike>; delete(name: string): Promise<boolean> };
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  sha256: (data: ArrayBuffer) => Promise<string>;
  baseUrl: string;
  assets: Record<BuiltinVoiceId, VoiceAsset[]>;
}

export async function sha256Hex(data: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const browserDeps = (): StoreDeps => ({
  caches: window.caches,
  // HTTP キャッシュとの二重保存を避ける
  fetch: (url, init) => window.fetch(url, { ...init, cache: 'no-store' }),
  sha256: sha256Hex,
  baseUrl: VOICE_BASE_URL,
  assets: VOICE_ASSETS,
});

const urlOf = (deps: StoreDeps, asset: VoiceAsset) => `${deps.baseUrl}/${asset.path}`;

async function has(cache: CacheLike, deps: StoreDeps, asset: VoiceAsset): Promise<boolean> {
  const hit = await cache.match(urlOf(deps, asset));
  return hit?.headers.get(HASH_HEADER) === asset.sha256;
}

export async function isInstalled(deps: StoreDeps, id: BuiltinVoiceId): Promise<boolean> {
  const cache = await deps.caches.open(cacheName(id));
  for (const asset of deps.assets[id]) {
    if (!(await has(cache, deps, asset))) return false;
  }
  return true;
}

/** 端末にこの声のデータが何か残っているか(取得途中・古い版を含む) */
export async function hasStored(deps: StoreDeps, id: BuiltinVoiceId): Promise<boolean> {
  const cache = await deps.caches.open(cacheName(id));
  return (await cache.keys()).length > 0;
}

async function download(
  deps: StoreDeps,
  asset: VoiceAsset,
  onBytes: (received: number) => void,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  const response = await deps.fetch(urlOf(deps, asset), { signal });
  if (!response.ok || !response.body) {
    throw new Error(`取得に失敗しました(${response.status}): ${asset.path}`);
  }
  const reader = response.body.getReader();
  const merged = new Uint8Array(asset.bytes);
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (received + value.length > asset.bytes) {
      await reader.cancel();
      throw new Error(`サイズが一致しません: ${asset.path}`);
    }
    merged.set(value, received);
    received += value.length;
    onBytes(received);
  }
  if (received !== asset.bytes) throw new Error(`サイズが一致しません: ${asset.path}`);
  if ((await deps.sha256(merged.buffer)) !== asset.sha256) {
    throw new Error(`SHA-256 が一致しません: ${asset.path}`);
  }
  return merged.buffer;
}

/** 足りない資産を取得する。途中で失敗しても取得済みの分は残り、次回は続きから */
export async function install(
  deps: StoreDeps,
  id: BuiltinVoiceId,
  onProgress?: (doneBytes: number, totalBytes: number) => void,
  signal?: AbortSignal
): Promise<void> {
  const assets = deps.assets[id];
  const total = totalBytes(assets);
  const cache = await deps.caches.open(cacheName(id));
  let done = 0;
  for (const asset of assets) {
    signal?.throwIfAborted();
    if (!(await has(cache, deps, asset))) {
      const buffer = await download(deps, asset, (n) => onProgress?.(done + n, total), signal);
      signal?.throwIfAborted();
      await cache.put(
        urlOf(deps, asset),
        new Response(buffer, {
          headers: { 'content-type': asset.contentType, [HASH_HEADER]: asset.sha256 },
        })
      );
    }
    done += asset.bytes;
    onProgress?.(done, total);
  }
  // 版が上がって使わなくなった資産を消す
  const keep = new Set(assets.map((asset) => urlOf(deps, asset)));
  for (const request of await cache.keys()) {
    if (!keep.has(request.url)) await cache.delete(request.url);
  }
}

export async function remove(deps: StoreDeps, id: BuiltinVoiceId): Promise<void> {
  await deps.caches.delete(cacheName(id));
}

/** 保存済みの資産を、ファイル名をキーに読み出す */
export async function readAssets(
  deps: StoreDeps,
  id: BuiltinVoiceId
): Promise<Record<string, ArrayBuffer>> {
  const cache = await deps.caches.open(cacheName(id));
  const out: Record<string, ArrayBuffer> = {};
  for (const asset of deps.assets[id]) {
    const hit = await cache.match(urlOf(deps, asset));
    if (hit?.headers.get(HASH_HEADER) !== asset.sha256) {
      throw new Error(`端末内に資産がありません: ${asset.path}`);
    }
    out[asset.path.split('/').pop() as string] = await hit.arrayBuffer();
  }
  return out;
}
