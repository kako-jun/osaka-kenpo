import { describe, it, expect } from 'vitest';
import {
  formatArticleNumber,
  getArticleLabel,
  getArticleSortKey,
  parseAmendingSupplementary,
  isPreamble,
} from '@/lib/utils';
import { classifyArticles, getBaseArticleNumber } from '@/lib/article-classify';
import { sortArticles } from '@/lib/article-loader-core/article-sorter';
import { getNostalgicId } from '@/lib/eeyan';
import type { ArticleData } from '@/lib/schemas/article';

const rows = (...ids: string[]) => ids.map((article) => ({ article }));
const ids = (list: { article: string | number }[]) => list.map((a) => String(a.article));

describe('前文 preamble', () => {
  it('isPreamble は preamble だけ true', () => {
    expect(isPreamble('preamble')).toBe(true);
    expect(isPreamble('1')).toBe(false);
    expect(isPreamble(1)).toBe(false);
  });

  it('並びは第1条より前', () => {
    expect(getArticleSortKey('preamble')).toBeLessThan(getArticleSortKey('1'));
  });

  it('番号表示は「前文」', () => {
    expect(formatArticleNumber('preamble')).toBe('前文');
  });

  it('表示名は法律ごとの title（序言・Präambel 等）、空なら「前文」', () => {
    expect(getArticleLabel('preamble', '序言')).toBe('序言');
    expect(getArticleLabel('preamble', '<ruby>前文<rt>ぜんぶん</rt></ruby>')).toContain('前文');
    expect(getArticleLabel('preamble', '')).toBe('前文');
    expect(getArticleLabel('preamble', null)).toBe('前文');
  });

  it('前文以外は title があっても番号表示のまま', () => {
    expect(getArticleLabel('1', '天皇')).toBe('第1条');
    expect(getArticleLabel('suppl-1', '施行期日')).toBe('附則第1条');
  });

  it('classifyArticles: 本文区分の先頭に並ぶ（附則等には入らない）', () => {
    const r = classifyArticles(rows('2', 'preamble', '1', '1-2', 'suppl-1'));
    expect(ids(r.normal)).toEqual(['preamble', '1', '1-2', '2']);
    expect(ids(r.supplementary)).toEqual(['suppl-1']);
  });

  it('ページ分割では最初のページ（基本番号1）に入る', () => {
    expect(getBaseArticleNumber('preamble')).toBe(1);
    expect(getBaseArticleNumber('121-2')).toBe(121);
    expect(getBaseArticleNumber('suppl-1')).toBe(-1);
  });

  it('YAML ローダーの並びでも先頭', () => {
    const mk = (article: string | number) => ({ article }) as ArticleData;
    const sorted = sortArticles([mk(2), mk('preamble'), mk(1)]);
    expect(sorted.map((a) => a.article)).toEqual(['preamble', 1, 2]);
  });

  it('Nostalgic ID は条ファイル名からそのまま作られる', () => {
    expect(getNostalgicId('jp', 'constitution', 'preamble')).toBe(
      'osaka-kenpo-jp-constitution-preamble'
    );
  });
});

describe('附則（改正法を含む新形式 suppl-<元号><年>-<法律番号>-<条>）', () => {
  it('解析', () => {
    expect(parseAmendingSupplementary('suppl-r6-33-1')).toEqual({
      era: 'r',
      eraYear: 6,
      lawNumber: 33,
      articleNo: 1,
      branch: undefined,
    });
    expect(parseAmendingSupplementary('suppl-h29-44-1')?.era).toBe('h');
    expect(parseAmendingSupplementary('suppl-s22-222-3-2')?.branch).toBe(2);
  });

  it('従来形式や他の形式は新形式ではない', () => {
    expect(parseAmendingSupplementary('suppl-1')).toBeNull();
    expect(parseAmendingSupplementary('suppl-12')).toBeNull();
    expect(parseAmendingSupplementary('amend-1')).toBeNull();
    expect(parseAmendingSupplementary('r6-33-1')).toBeNull();
    expect(parseAmendingSupplementary('suppl-x6-33-1')).toBeNull();
  });

  it('表示名に改正法を出す', () => {
    expect(formatArticleNumber('suppl-r6-33-1')).toBe('附則（令和6年法律第33号）第1条');
    expect(formatArticleNumber('suppl-h29-44-1')).toBe('附則（平成29年法律第44号）第1条');
    expect(formatArticleNumber('suppl-s22-222-3')).toBe('附則（昭和22年法律第222号）第3条');
    expect(formatArticleNumber('suppl-t15-1-1')).toBe('附則（大正15年法律第1号）第1条');
    expect(formatArticleNumber('suppl-m29-89-2')).toBe('附則（明治29年法律第89号）第2条');
    expect(formatArticleNumber('suppl-r6-33-1-2')).toBe('附則（令和6年法律第33号）第1条の2');
  });

  it('既存の suppl-N の表示は変わらない', () => {
    expect(formatArticleNumber('suppl-1')).toBe('附則第1条');
    expect(formatArticleNumber('suppl-212')).toBe('附則第212条');
  });

  it('並び: 既存 suppl-N → 改正法の古い順 → 法律番号 → 条番号 → 枝番', () => {
    const sorted = [
      'suppl-r6-33-2',
      'suppl-r6-33-1',
      'suppl-h29-44-1',
      'suppl-10',
      'suppl-r6-9-5',
      'suppl-2',
      'suppl-s22-222-1',
      'suppl-r6-33-1-2',
      'suppl-m29-89-1',
    ].sort((a, b) => getArticleSortKey(a) - getArticleSortKey(b));
    expect(sorted).toEqual([
      'suppl-2',
      'suppl-10',
      'suppl-m29-89-1',
      'suppl-s22-222-1',
      'suppl-h29-44-1',
      'suppl-r6-9-5',
      'suppl-r6-33-1',
      'suppl-r6-33-1-2',
      'suppl-r6-33-2',
    ]);
  });

  it('suppl-N と新形式は同じ「附則」区分で、並びは正しい', () => {
    const r = classifyArticles(rows('suppl-r6-33-1', '5', 'suppl-3', 'suppl-h29-44-1', 'suppl-1'));
    expect(ids(r.normal)).toEqual(['5']);
    expect(ids(r.supplementary)).toEqual(['suppl-1', 'suppl-3', 'suppl-h29-44-1', 'suppl-r6-33-1']);
  });

  it('附則は本文・規則・経過規定より後ろ、従来の suppl-N より後', () => {
    expect(getArticleSortKey('suppl-r6-33-1')).toBeGreaterThan(getArticleSortKey('999'));
    expect(getArticleSortKey('suppl-r6-33-1')).toBeGreaterThan(getArticleSortKey('keika-6'));
    expect(getArticleSortKey('suppl-r6-33-1')).toBeGreaterThan(getArticleSortKey('suppl-999'));
  });

  it('Nostalgic ID は条ファイル名からそのまま作られる', () => {
    expect(getNostalgicId('jp', 'minpou', 'suppl-r6-33-1')).toBe(
      'osaka-kenpo-jp-minpou-suppl-r6-33-1'
    );
  });
});

describe('条番号なしの附則 suppl-<元号><年>-<法律番号>', () => {
  it('解析（articleNo なし）', () => {
    expect(parseAmendingSupplementary('suppl-s13-72')).toEqual({
      era: 's',
      eraYear: 13,
      lawNumber: 72,
      articleNo: undefined,
      branch: undefined,
    });
    expect(parseAmendingSupplementary('suppl-r6-33')?.articleNo).toBeUndefined();
  });

  it('表示は「第N条」を付けない', () => {
    expect(formatArticleNumber('suppl-s13-72')).toBe('附則（昭和13年法律第72号）');
    expect(formatArticleNumber('suppl-r6-33')).toBe('附則（令和6年法律第33号）');
    expect(formatArticleNumber('suppl-s13-72-1')).toBe('附則（昭和13年法律第72号）第1条');
  });

  it('同じ法律の …-1 より前、前の法律より後ろに並び、キーは衝突しない', () => {
    const expected = [
      'suppl-2',
      'suppl-s13-71-9999-999',
      'suppl-s13-72',
      'suppl-s13-72-1',
      'suppl-s13-72-1-2',
      'suppl-s13-72-2',
      'suppl-s13-73',
      'suppl-s14-1',
    ];
    const keys = expected.map(getArticleSortKey);
    expect(new Set(keys).size).toBe(expected.length);
    expect(
      [...expected].reverse().sort((a, b) => getArticleSortKey(a) - getArticleSortKey(b))
    ).toEqual(expected);
  });

  it('classifyArticles: 附則区分に入る', () => {
    const r = classifyArticles(rows('suppl-s13-72-1', 'suppl-s13-72', '1'));
    expect(ids(r.normal)).toEqual(['1']);
    expect(ids(r.supplementary)).toEqual(['suppl-s13-72', 'suppl-s13-72-1']);
  });

  it('Nostalgic ID はファイル名そのまま', () => {
    expect(getNostalgicId('jp', 'minpou', 'suppl-s13-72')).toBe(
      'osaka-kenpo-jp-minpou-suppl-s13-72'
    );
  });

  it('範囲外・不正は null', () => {
    for (const id of [
      'suppl-s13-0',
      'suppl-s13-10000',
      'suppl-s0-72',
      'suppl-s13-',
      'suppl-s13-72-',
    ]) {
      expect(parseAmendingSupplementary(id)).toBeNull();
    }
    expect(parseAmendingSupplementary('suppl-s13-72-1-1000')).toBeNull();
  });
});

describe('元年の表示', () => {
  it.each([
    ['suppl-h1-27', '附則（平成元年法律第27号）'],
    ['suppl-r1-3', '附則（令和元年法律第3号）'],
    ['suppl-s1-9', '附則（昭和元年法律第9号）'],
    ['suppl-t1-5', '附則（大正元年法律第5号）'],
    ['suppl-m1-5', '附則（明治元年法律第5号）'],
    ['suppl-h1-27-1', '附則（平成元年法律第27号）第1条'],
    ['suppl-r1-3-2-3', '附則（令和元年法律第3号）第2条の3'],
    ['suppl-h11-27', '附則（平成11年法律第27号）'],
    ['suppl-r10-3-1', '附則（令和10年法律第3号）第1条'],
  ])('%s は %s', (id, label) => {
    expect(formatArticleNumber(id)).toBe(label);
    expect(getArticleLabel(id, '施行期日')).toBe(label);
  });
});

describe('新形式の附則: 範囲外・不正な名前は新形式として扱わない', () => {
  it.each([
    'suppl-r6-10000-1',
    'suppl-r6-33-10000',
    'suppl-r6-1-1-1000',
    'suppl-r99999-1-1',
    'suppl-r0-33-1',
    'suppl-r6-0-1',
    'suppl-r6-33-0',
    'suppl-r6-33-1-0',
    'suppl-r6-33-1-',
  ])('%s は null', (id) => {
    expect(parseAmendingSupplementary(id)).toBeNull();
    expect(getArticleSortKey(id)).toBeLessThan(200000);
  });

  it('境界値は新形式', () => {
    expect(parseAmendingSupplementary('suppl-r99-9999-9999-999')).not.toBeNull();
    expect(parseAmendingSupplementary('suppl-m1-1-1-1')).not.toBeNull();
    expect(Number.isSafeInteger(getArticleSortKey('suppl-r99-9999-9999-999'))).toBe(true);
  });
});

describe('新形式の附則のキーは桁が衝突しない', () => {
  it('枝番・大きな法律番号・条番号でも全て別のキーで、順序が保たれる', () => {
    const expected = [
      'suppl-r6-33-1',
      'suppl-r6-33-1-2',
      'suppl-r6-33-1-3',
      'suppl-r6-33-1-10',
      'suppl-r6-33-2',
      'suppl-r6-33-10',
      'suppl-r6-33-999',
      'suppl-r6-34-1',
      'suppl-r6-9999-1',
      'suppl-r7-1-1',
    ];
    const keys = expected.map(getArticleSortKey);
    expect(new Set(keys).size).toBe(expected.length);
    expect(
      [...expected].reverse().sort((a, b) => getArticleSortKey(a) - getArticleSortKey(b))
    ).toEqual(expected);
    keys.forEach((k) => expect(Number.isSafeInteger(k)).toBe(true));
  });
});

describe('既存形式の挙動は変わらない', () => {
  it('並び・表示', () => {
    expect(getArticleSortKey('suppl-1')).toBe(100001);
    expect(getArticleSortKey('amend-1')).toBe(200001);
    expect(getArticleSortKey('kisoku-1')).toBe(50001);
    expect(getArticleSortKey('keika-1')).toBe(75001);
    expect(getArticleSortKey('121-2')).toBeCloseTo(121.002);
    expect(formatArticleNumber('amend-14')).toBe('修正第14条');
  });
});
