import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getLawPrefix } from './eeyan';
import { batchSumByPrefix } from './nostalgicBatch';

const okFetch = () =>
  vi.fn(async (_url: string, init: RequestInit) => {
    const { prefixes } = JSON.parse(init.body as string) as { prefixes: string[] };
    return Response.json({
      success: true,
      data: Object.fromEntries(prefixes.map((p) => [p, p.length])),
    });
  });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('batchSumByPrefix', () => {
  it('同時の要求を baseUrl ごとに1回へまとめ、同じ prefix は1件にする', async () => {
    const fetchMock = okFetch();
    vi.stubGlobal('fetch', fetchMock);

    const results = await Promise.all([
      batchSumByPrefix('/like', 'a-', 1000),
      batchSumByPrefix('/like', 'bb-', 1000),
      batchSumByPrefix('/like', 'a-', 1000),
      batchSumByPrefix('/visit', 'a-', 1000),
    ]);

    expect(results).toEqual([2, 3, 2, 2]);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/like?action=batchSumByPrefix',
      '/visit?action=batchSumByPrefix',
    ]);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body as string)).toEqual({
      prefixes: ['a-', 'bb-'],
    });
  });

  it('上限を超える分は分割する', async () => {
    const fetchMock = okFetch();
    vi.stubGlobal('fetch', fetchMock);

    await Promise.all(['a-', 'b-', 'c-'].map((p) => batchSumByPrefix('/like', p, 2)));

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['HTTP エラー', () => new Response('', { status: 429 })],
    ['success: false', () => Response.json({ success: false })],
  ])('%s なら全件を失敗にし、次の要求は改めて取得する', async (_name, response) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response())
    );
    const failed = await Promise.allSettled([
      batchSumByPrefix('/like', 'a-', 1000),
      batchSumByPrefix('/like', 'b-', 1000),
    ]);
    expect(failed.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    expect(warn).toHaveBeenCalledTimes(1);

    vi.stubGlobal('fetch', okFetch());
    await expect(batchSumByPrefix('/like', 'a-', 1000)).resolves.toBe(2);
  });

  it('後の要求より遅れて返った古い応答は null にする', async () => {
    const responses: Array<(total: number) => void> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            responses.push((total) =>
              resolve(Response.json({ success: true, data: { 'a-': total } }))
            );
          })
      )
    );

    const older = batchSumByPrefix('/like', 'a-', 1000);
    await vi.waitFor(() => expect(responses).toHaveLength(1));
    const newer = batchSumByPrefix('/like', 'a-', 1000);
    await vi.waitFor(() => expect(responses).toHaveLength(2));
    responses[1](2);
    await expect(newer).resolves.toBe(2);
    responses[0](1);
    await expect(older).resolves.toBeNull();
  });
});

describe('法律カードの prefix', () => {
  // API は互いに前方一致する組、使えない文字、128文字超を 400 にするため、全カードの表示が止まる。
  // コミット時にも走るので、生成物の lawsMetadata.ts ではなく元の YAML を読む。
  const { categories } = yaml.load(readFileSync('src/data/laws_metadata.yaml', 'utf8')) as {
    categories: Array<{ laws: Array<{ path: string }> }>;
  };
  const prefixes = [
    ...new Set(categories.flatMap((c) => c.laws).map((law) => getLawPrefix(law.path) ?? law.path)),
  ];

  it('使える文字だけで128文字以内、互いに前方一致しない', () => {
    expect(prefixes.length).toBeGreaterThan(0);
    expect(prefixes.filter((p) => !/^[a-zA-Z0-9_-]+$/.test(p) || p.length > 128)).toEqual([]);
    expect(prefixes.filter((a) => prefixes.some((b) => a !== b && b.startsWith(a)))).toEqual([]);
  });
});
