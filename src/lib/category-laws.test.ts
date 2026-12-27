import { describe, expect, it } from 'vitest';
import { lawsMetadata } from '@/data/lawsMetadata';
import { getLawsByCategory } from './category-laws';

const categoryOf = (path: string) => path.split('/')[2];
const allLaws = lawsMetadata.categories.flatMap((c) => c.laws);

describe('getLawsByCategory', () => {
  it.each([...new Set(allLaws.map((law) => categoryOf(law.path)))])(
    '%s の一覧は掲載中の法律を1件ずつ返す',
    (category) => {
      const paths = getLawsByCategory(lawsMetadata.categories, category).map((law) => law.path);
      const expected = new Set(
        allLaws.filter((law) => categoryOf(law.path) === category).map((law) => law.path)
      );
      expect(paths).toHaveLength(expected.size);
      expect(new Set(paths)).toEqual(expected);
    }
  );

  it('分類の欄の並びを保ち、shinchaku にしかない法律は末尾に置く', () => {
    const law = (id: string) => ({
      id,
      shortName: id,
      path: `/law/treaty/${id}`,
      status: 'available' as const,
    });
    const categories = [
      { id: 'shinchaku', title: '', icon: '', laws: [law('b'), law('only_new')] },
      { id: 'treaty', title: '', icon: '', laws: [law('a'), law('b')] },
    ];
    expect(getLawsByCategory(categories, 'treaty').map((l) => l.id)).toEqual([
      'a',
      'b',
      'only_new',
    ]);
  });
});
