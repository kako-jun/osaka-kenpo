// ええやんユーティリティ

export { getOrCreateEeyanUserId, getEeyanUserId, setEeyanUserId } from '@/lib/storage';

/** nostalgic API ベースURL (Like) */
export const NOSTALGIC_API_BASE = 'https://api.nostalgic.llll-ll.com/like';

/** nostalgic Counter API ベースURL (Visit) */
export const NOSTALGIC_COUNTER_API_BASE = 'https://api.nostalgic.llll-ll.com/visit';

/** nostalgic batchGet の1回あたり上限（大阪憲法側で安全に分割） */
export const NOSTALGIC_BATCH_LIMIT = 100;

/** nostalgic batchSumByPrefix の1回あたり上限（API 側の制限） */
export const NOSTALGIC_PREFIX_SUM_LIMIT = 1000;

/** 法律の全条文の ID に共通する prefix を `/law/{category}/{lawName}` から作る */
export function getLawPrefix(lawPath: string): string | null {
  const [, , category, lawName] = lawPath.split('/');
  if (!category || !lawName) return null;
  return getNostalgicId(category, lawName, '');
}

/** nostalgic用のIDを生成 */
export function getNostalgicId(category: string, lawName: string, article: string): string {
  return `osaka-kenpo-${category}-${lawName}-${article}`;
}
