import { afterEach, describe, expect, it, vi } from 'vitest';
import { lawsMetadata } from '@/data/lawsMetadata';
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
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response())
    );
    const failed = await Promise.allSettled([
      batchSumByPrefix('/like', 'a-', 1000),
      batchSumByPrefix('/like', 'b-', 1000),
    ]);
    expect(failed.map((r) => r.status)).toEqual(['rejected', 'rejected']);

    vi.stubGlobal('fetch', okFetch());
    await expect(batchSumByPrefix('/like', 'a-', 1000)).resolves.toBe(2);
  });
});

describe('トップの法律カードの prefix', () => {
  // API は互いに前方一致する組や128文字超を 400 にするため、全カードの表示が止まる
  const prefixes = [
    ...new Set(
      lawsMetadata.categories
        .flatMap((c) => c.laws)
        .filter((law) => law.status === 'available')
        .map((law) => {
          const [, , category, lawName] = law.path.split('/');
          return `osaka-kenpo-${category}-${lawName}-`;
        })
    ),
  ];

  it('互いに前方一致せず、128文字以内', () => {
    const overlaps = prefixes.filter((a) => prefixes.some((b) => a !== b && b.startsWith(a)));
    expect(overlaps).toEqual([]);
    expect(prefixes.filter((p) => p.length > 128)).toEqual([]);
  });
});
