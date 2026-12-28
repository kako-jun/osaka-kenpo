import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { FamousArticlesSchema } from './schemas/famous_articles';

// 条文一覧の一言チップ（famous_articles.yaml）の付け忘れ検査。
// 公開済み = laws_metadata.yaml で status: available の法律（preparing は公開時に対象になる）。

// 公開済みなのにチップが未作成の法律と理由。減らすだけで、追加しない。
const KNOWN_MISSING: Record<string, string> = {
  'jp_hist/buke_shohatto': '#706 の対象10法令の外（歴史法）',
  'jp_hist/gokajou_no_goseimon': '#706 の対象10法令の外（歴史法）',
  'jp_hist/kinchu_kuge_shohatto': '#706 の対象10法令の外（歴史法）',
  'jp_hist/konden_einen_shizai_hou': '#706 の対象10法令の外（歴史法）',
  'treaty/metre_convention': '#706 の対象10法令の外（条約）',
  'treaty/outer_space_treaty': '#706 の対象10法令の外（条約）',
  'treaty/ramsar_convention': '#706 の対象10法令の外（条約）',
  'world_hist/bill_of_rights': '#706 の対象10法令の外（外国の歴史法）',
};

const DATA_DIR = path.join(process.cwd(), 'src', 'data');
const load = (file: string) => yaml.load(readFileSync(file, 'utf8'));
const lawDir = (law: string) => path.join(DATA_DIR, 'laws', law);
const famousPath = (law: string) => path.join(lawDir(law), 'famous_articles.yaml');

const metadata = load(path.join(DATA_DIR, 'laws_metadata.yaml')) as {
  categories: { laws: { path: string; status?: string }[] }[];
};
const published = [
  ...new Set(
    metadata.categories
      .flatMap((c) => c.laws)
      .filter((law) => law.status === 'available')
      .map((law) => law.path.replace(/^\/law\//, ''))
  ),
];

const withFamous = readdirSync(path.join(DATA_DIR, 'laws'), { withFileTypes: true })
  .filter((category) => category.isDirectory())
  .flatMap((category) => readdirSync(lawDir(category.name)).map((law) => `${category.name}/${law}`))
  .filter((law) => existsSync(famousPath(law)));

// D1 とページは条文 YAML の article の値でチップを引く。条文ファイル名は <article>.yaml
// 削除条はチップの対象外
const hasArticle = (law: string, key: string) => {
  const file = path.join(lawDir(law), `${key}.yaml`);
  if (!existsSync(file)) return false;
  const data = load(file) as { article?: unknown; isDeleted?: boolean };
  return String(data?.article) === key && data.isDeleted !== true;
};

describe('一言チップ（famous_articles.yaml）', () => {
  it('公開済みの法律には famous_articles.yaml がある', () => {
    expect(published.length).toBeGreaterThan(0);
    const missing = published.filter(
      (law) => !existsSync(famousPath(law)) && !(law in KNOWN_MISSING)
    );
    expect(missing).toEqual([]);
  });

  it('未作成リストに、作成済みや公開していない法律が残っていない', () => {
    const stale = Object.keys(KNOWN_MISSING).filter(
      (law) => !published.includes(law) || existsSync(famousPath(law))
    );
    expect(stale).toEqual([]);
  });

  it.each(withFamous)(
    '%s: 1件以上あり、削除されていない実在の条に空でない一言が付いている',
    (law) => {
      const entries = Object.entries((load(famousPath(law)) ?? {}) as Record<string, unknown>);
      expect(entries.length).toBeGreaterThan(0);
      expect(FamousArticlesSchema.safeParse(Object.fromEntries(entries)).error).toBeUndefined();

      expect(entries.map(([key]) => key).filter((key) => !hasArticle(law, key))).toEqual([]);
      expect(
        entries
          .filter(([, badge]) => typeof badge !== 'string' || badge.trim() === '')
          .map(([key]) => key)
      ).toEqual([]);
    }
  );
});
