import type { CategoryEntry, LawEntry } from '@/data/lawsMetadata';

/**
 * 分類ページに並べる法律を返す。
 * 「できたてホカホカやで」(shinchaku) は分類の欄との重複掲載なので、path で1件にまとめる。
 * 分類の欄の並びを優先するため、shinchaku は最後に回す。
 */
export function getLawsByCategory(categories: CategoryEntry[], lawCategory: string): LawEntry[] {
  const ordered = [
    ...categories.filter((c) => c.id !== 'shinchaku'),
    ...categories.filter((c) => c.id === 'shinchaku'),
  ];
  const byPath = new Map<string, LawEntry>();
  for (const law of ordered.flatMap((c) => c.laws)) {
    if (law.path.startsWith(`/law/${lawCategory}/`) && !byPath.has(law.path)) {
      byPath.set(law.path, law);
    }
  }
  return [...byPath.values()];
}
