import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { collectArticleIds, main } from './create-counters.cjs';

describe('collectArticleIds', () => {
  it('D1 に入れる条文と同じものを集める', () => {
    const sql = execFileSync('node', [path.join(__dirname, 'generate-d1-seed.js')], {
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
    });
    const seeded = [
      ...sql.matchAll(/^INSERT INTO articles \([^)]*\) VALUES \('([^']+)', '([^']+)', '([^']+)'/gm),
    ].map((m) => `${m[1]}/${m[2]}/${m[3]}`);
    const collected = collectArticleIds().map((a) => `${a.category}/${a.law}/${a.article}`);

    expect(seeded.length).toBeGreaterThan(0);
    expect(collected.sort()).toEqual(seeded.sort());
  }, 60000);
});

describe('main', () => {
  // 150件 = 2バッチ x (visit, like) = 4リクエスト
  const loadArticles = () =>
    Array.from({ length: 150 }, (_, i) => ({ category: 'jp', law: 'x', article: String(i + 1) }));
  const ok = (created, skipped) => ({
    status: 200,
    json: async () => ({ success: true, created, skipped }),
  });
  const limited = { status: 429, json: async () => ({ error: 'Too many requests' }) };
  let log;
  let sleep;

  const run = () => main({ args: ['--token', 'dummy'], sleep, loadArticles });
  const output = () => log.mock.calls.flat().join('\n');

  beforeEach(() => {
    log = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    sleep = vi.fn(async () => {});
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('種類ごとに件数を集計し、リクエストの間を空ける', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(ok(90, 10))
      .mockResolvedValueOnce(ok(50, 0))
      .mockResolvedValueOnce(ok(0, 100))
      .mockResolvedValueOnce(ok(1, 49));
    vi.stubGlobal('fetch', fetch);

    expect(await run()).toBe(0);
    expect(fetch).toHaveBeenCalledTimes(4);
    expect(sleep.mock.calls).toEqual([[1100], [1100], [1100]]);
    expect(output()).toContain('閲覧数 (visit): created 140件, skipped 10件, エラー 0件');
    expect(output()).toContain('ええやん (like): created 1件, skipped 149件, エラー 0件');
  });

  it('429 は約60秒待って同じバッチを送り直す', async () => {
    const fetch = vi.fn().mockResolvedValue(ok(1, 0)).mockResolvedValueOnce(limited);
    vi.stubGlobal('fetch', fetch);

    expect(await run()).toBe(0);
    expect(fetch).toHaveBeenCalledTimes(5);
    expect(fetch.mock.calls[1]).toEqual(fetch.mock.calls[0]);
    expect(sleep.mock.calls[0]).toEqual([60000]);
    expect(output()).toContain('閲覧数 (visit): created 2件, skipped 0件, エラー 0件');
  });

  it('429 が続くバッチは上限で打ち切り、終了コード1にする', async () => {
    const fetch = vi.fn().mockResolvedValue(ok(1, 0));
    for (let i = 0; i < 6; i++) fetch.mockResolvedValueOnce(limited);
    vi.stubGlobal('fetch', fetch);

    expect(await run()).toBe(1);
    expect(fetch).toHaveBeenCalledTimes(9); // 1バッチ目は初回+再送5回
    expect(sleep.mock.calls.filter(([ms]) => ms === 60000)).toHaveLength(5);
    expect(output()).toContain('閲覧数 (visit): created 1件, skipped 0件, エラー 100件');
  });

  it('API のエラーと通信エラーは件数に数え、終了コード1にする', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(ok(1, 0))
      .mockResolvedValueOnce({ status: 400, json: async () => ({ error: 'bad' }) })
      .mockRejectedValueOnce(new Error('offline'));
    vi.stubGlobal('fetch', fetch);

    expect(await run()).toBe(1);
    expect(output()).toContain('閲覧数 (visit): created 0件, skipped 0件, エラー 150件');
    expect(output()).toContain('ええやん (like): created 2件, skipped 0件, エラー 0件');
  });
});
