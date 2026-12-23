import { getArticleSortKey, PREAMBLE_ID } from './utils';

/** 分類に必要な最小の行（ArticleNavRow 互換） */
export interface ClassifiableArticle {
  article: string | number;
}

/**
 * 条文番号から基本番号を抽出（1-2 → 1, 876-5 → 876）。前文は最初のページに入れるため 1
 * suppl-/amend-/kisoku-/keika- は classifyArticles() で別配列に振り分け済みのため normal には来ない。
 * 万一渡された場合は非数値プレフィックスとして -1
 */
export function getBaseArticleNumber(article: string): number {
  if (article === PREAMBLE_ID) return 1;
  if (/^(?:suppl|amend|kisoku|keika)-/.test(article)) {
    return -1;
  }
  const match = article.match(/^(\d+)/);
  if (match) {
    return parseInt(match[1], 10);
  }
  return -1;
}

/**
 * 条文を区分（本文＋前文／付属規則／経過規定／附則）に分けて並べる。
 * 前文（preamble）は本文の先頭。既存の suppl-N と新形式の附則（suppl-r6-33-1 等）は同じ「附則」区分
 */
export function classifyArticles<T extends ClassifiableArticle>(articles: T[]) {
  const normal: T[] = [];
  const kisoku: T[] = [];
  const keika: T[] = [];
  const supplementary: T[] = [];

  for (const article of articles) {
    const articleStr = String(article.article);
    if (/^kisoku-/.test(articleStr)) {
      kisoku.push(article);
    } else if (/^keika-/.test(articleStr)) {
      keika.push(article);
    } else if (/^(?:suppl|amend)-/.test(articleStr)) {
      supplementary.push(article);
    } else {
      normal.push(article);
    }
  }

  const byKey = (a: T, b: T) =>
    getArticleSortKey(String(a.article)) - getArticleSortKey(String(b.article));
  normal.sort(byKey);
  kisoku.sort(byKey);
  keika.sort(byKey);
  supplementary.sort(byKey);

  return { normal, kisoku, keika, supplementary };
}
