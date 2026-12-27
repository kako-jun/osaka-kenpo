// 初期化の間だけ、指定した URL の fetch をメモリ上のデータに向ける(Worker の中でだけ使う)。
export async function withLocalFetch<T>(
  files: Map<string, ArrayBuffer>,
  run: () => Promise<T>
): Promise<T> {
  const original = globalThis.fetch;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const hit = files.get(url);
    return hit ? Promise.resolve(new Response(hit.slice(0))) : original(input, init);
  }) as typeof fetch;
  try {
    return await run();
  } finally {
    globalThis.fetch = original;
  }
}
