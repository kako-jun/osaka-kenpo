/**
 * X の共有に付けるハッシュタグの定義（# なし）。順は
 * おおさかけんぽう, 法律, (憲法), (国), (分野)
 */
import { lawsMetadata } from '@/data/lawsMetadata';

const BASE = ['おおさかけんぽう', '法律'];
const CONSTITUTION = '憲法';

/** 分野のタグ。現行の日本法(jp)は付けない */
const FIELD_TAGS: Record<string, string> = {
  jp_hist: '日本史',
  world_hist: '世界史',
  treaty: '条約',
};

/**
 * 海外の法令(world / world_hist)の国のタグ。法令を公開するときはここに必ず足す
 * （国のタグを付けない場合も null と書く。無いとテストが落ちる）
 */
export const LAW_COUNTRY_TAGS: Record<string, string | null> = {
  german_basic_law: 'ドイツ',
  weimarer_verfassung: 'ドイツ',
  us_constitution: 'アメリカ',
  prc_constitution: '中国',
  napoleonic_code: 'フランス',
  magna_carta: 'イギリス',
  bill_of_rights: 'イギリス',
  corpus_iuris_civilis: 'ローマ',
  hammurabi_code: null,
};

// 名前に「憲法」が無いが憲法として扱う法令
const CONSTITUTION_LAW_IDS = ['german_basic_law'];

const lawEntries = lawsMetadata.categories.flatMap((c) => c.laws);

function isConstitution(law: { id: string; shortName: string }): boolean {
  return CONSTITUTION_LAW_IDS.includes(law.id) || law.shortName.includes(CONSTITUTION);
}

/** 共有するページの URL から決める（トップ、法令の一覧・条のページ、その他） */
export function getXHashtags(pageUrl: string): string[] {
  const path = pageUrl ? new URL(pageUrl, 'https://osaka-kenpo.llll-ll.com').pathname : '';
  if (path === '/') return [...BASE, CONSTITUTION];

  // 法令の一覧(/law/分類/法令)か条のページ(その下の1段)で、実在する法令のときだけ足す
  const [, root, category, lawId, , ...rest] = path.split('/');
  const law = lawEntries.find((l) => l.path === `/law/${category}/${lawId}`);
  if (root !== 'law' || !law || rest.length > 0) return BASE;

  return [
    ...BASE,
    isConstitution(law) ? CONSTITUTION : null,
    LAW_COUNTRY_TAGS[lawId],
    FIELD_TAGS[category],
  ].filter((tag): tag is string => Boolean(tag));
}
