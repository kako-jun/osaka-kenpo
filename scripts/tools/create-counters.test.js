import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { collectArticleIds } from './create-counters.cjs';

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
