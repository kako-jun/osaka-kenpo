// 全条文の読み上げの言語が、法律ごとの期待どおりに判定されるかを確かめる。
// 外国語の原文を持つ法律を足したら、FOREIGN に追加する。
import { readdirSync, readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { detectLang, type SpeechLang } from './segments';

const ROOT = 'src/data/laws';

/** 原文が外国語の法律。files があれば、そのファイルだけが外国語で、残りは日本語 */
const FOREIGN: Record<string, { lang: SpeechLang; files?: RegExp }> = {
  'treaty/metre_convention': { lang: 'en-US', files: /^(keika|kisoku)-/ },
  'treaty/prime_meridian_conference': { lang: 'en-US' },
  'treaty/road_signs_convention': { lang: 'en-US' },
  'treaty/universal_postal_convention': { lang: 'en-US', files: /^kisoku-/ },
  'world/german_basic_law': { lang: 'de-DE' },
  'world/prc_constitution': { lang: 'zh-CN' },
  'world/us_constitution': { lang: 'en-US' },
  'world_hist/bill_of_rights': { lang: 'en-US' },
  'world_hist/weimarer_verfassung': { lang: 'de-DE' },
};

const laws = readdirSync(ROOT).flatMap((category) =>
  readdirSync(`${ROOT}/${category}`).map((law) => `${category}/${law}`)
);

describe('全条文の読み上げの言語', () => {
  it('表の法律は実在する', () => {
    expect(laws).toEqual(expect.arrayContaining(Object.keys(FOREIGN)));
  });

  it.each(laws)('%s', (law) => {
    const foreign = FOREIGN[law];
    const mismatches: string[] = [];
    for (const file of readdirSync(`${ROOT}/${law}`)) {
      if (!file.endsWith('.yaml')) continue;
      const data = yaml.load(readFileSync(`${ROOT}/${law}/${file}`, 'utf8')) as Record<
        string,
        string | string[] | undefined
      >;
      // 読み上げボタンに渡る欄のすべて
      for (const key of ['originalText', 'osakaText', 'commentary', 'commentaryOsaka'] as const) {
        const paragraphs = [data?.[key] ?? []].flat().map(String);
        // 読む文字が無いものは判定しない
        if (!/\p{L}/u.test(paragraphs.join(''))) continue;
        const expected =
          key === 'originalText' && foreign && (foreign.files?.test(file) ?? true)
            ? foreign.lang
            : 'ja-JP';
        const actual = detectLang(paragraphs);
        if (actual !== expected) mismatches.push(`${file} ${key}: ${actual} (期待 ${expected})`);
      }
    }
    expect(mismatches).toEqual([]);
  });
});
