import { describe, expect, it } from 'vitest';
import robots from '@/app/robots';
import { platforms } from '@/app/components/share/sharePlatforms';
import {
  charUnits,
  getShareCardImagePath,
  layoutShareCard,
  pickShareCardBody,
  wrapLines,
} from './share_card';

const units = (line: string) => Array.from(line).reduce((sum, c) => sum + charUnits(c), 0);

describe('wrapLines', () => {
  it('短い本文はそのまま段落ごとの行になる', () => {
    expect(wrapLines(['<p>ええやん。</p>', '', 'ほんまに。'], 27, 5)).toEqual([
      'ええやん。',
      'ほんまに。',
    ]);
  });

  it('長い本文は行数と幅に収めて省略記号で終える', () => {
    const lines = wrapLines(['あ'.repeat(1000)], 27, 5);
    expect(lines).toHaveLength(5);
    expect(lines[4].endsWith('…')).toBe(true);
    lines.forEach((line) => expect(units(line)).toBeLessThanOrEqual(27));
  });

  it('段落が多くて入りきらないときも省略記号を付ける', () => {
    expect(wrapLines(['一', '二', '三'], 27, 2)).toEqual(['一', '二…']);
  });

  it('ちょうど収まるときは省略しない', () => {
    expect(wrapLines(['あ'.repeat(10)], 5, 2)).toEqual(['あ'.repeat(5), 'あ'.repeat(5)]);
  });

  it('句点を行頭に置かない', () => {
    expect(wrapLines(['あいうえお。'], 5, 3)).toEqual(['あいうえ', 'お。']);
  });
});

describe('layoutShareCard', () => {
  it('見出しが1行なら本文5行、2行なら4行', () => {
    const body = ['あ'.repeat(1000)];
    expect(layoutShareCard({ lawName: '憲法', heading: '第9条', body }).bodyLines).toHaveLength(5);
    const long = layoutShareCard({ lawName: '法'.repeat(100), heading: '条'.repeat(100), body });
    expect(long.headingLines).toHaveLength(2);
    expect(long.bodyLines).toHaveLength(4);
    expect(units(long.lawName)).toBeLessThanOrEqual(30);
    expect(long.lawName.endsWith('…')).toBe(true);
  });
});

describe('pickShareCardBody', () => {
  const texts = { osaka: ['訳'], commentaryOsaka: ['解説'], original: ['原文'] };

  it('訳、解説、原文の順で選び、原文のときだけ印を付ける', () => {
    expect(pickShareCardBody(texts)).toEqual({ body: ['訳'], isOriginal: false });
    expect(pickShareCardBody({ ...texts, osaka: [] })).toEqual({
      body: ['解説'],
      isOriginal: false,
    });
    expect(pickShareCardBody({ ...texts, osaka: [], commentaryOsaka: [] })).toEqual({
      body: ['原文'],
      isOriginal: true,
    });
    expect(pickShareCardBody({ osaka: [], commentaryOsaka: [], original: [] })).toEqual({
      body: [],
      isOriginal: false,
    });
  });
});

describe('X の共有カード', () => {
  it('og:image の URL は card=1 を持つ', () => {
    expect(getShareCardImagePath('jp', 'constitution', '9')).toBe(
      '/api/article-image?category=jp&law=constitution&article=9&card=1'
    );
  });

  it('X にだけハッシュタグを付ける', () => {
    for (const platform of platforms) {
      const url = new URL(platform.getUrl('題', 'https://example.com/a'));
      expect(url.searchParams.get('hashtags')).toBe(
        platform.id === 'x' ? 'おおさかけんぽう' : null
      );
    }
  });

  it('robots はカード画像だけ /api/ の例外にする', () => {
    expect(robots().rules).toEqual({
      userAgent: '*',
      allow: ['/', '/api/article-image'],
      disallow: ['/api/', '/_next/'],
    });
  });
});
