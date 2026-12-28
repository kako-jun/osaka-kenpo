// ユーティリティ関数

import { logger } from './logger';

/**
 * 文字列の配列を数値でソートする
 */
export function sortArticleNumbers(articles: string[]): string[] {
  return articles.sort((a, b) => {
    const numA = parseInt(a);
    const numB = parseInt(b);

    // 数値として解釈できない場合は文字列ソート
    if (isNaN(numA) || isNaN(numB)) {
      return a.localeCompare(b);
    }

    return numA - numB;
  });
}

/** 前文のファイル名（条番号）。法律ごとの公式の呼び名（序言・Präambel 等）は YAML の title で持つ */
export const PREAMBLE_ID = 'preamble';

export function isPreamble(article: number | string): boolean {
  return article === PREAMBLE_ID;
}

/** 元号略号 → 元号名・西暦の開始年（元年の西暦） */
const ERAS: Record<string, { name: string; startYear: number }> = {
  m: { name: '明治', startYear: 1868 },
  t: { name: '大正', startYear: 1912 },
  s: { name: '昭和', startYear: 1926 },
  h: { name: '平成', startYear: 1989 },
  r: { name: '令和', startYear: 2019 },
};

export interface AmendingSupplementary {
  era: string; // m / t / s / h / r
  eraYear: number; // 元号の年
  lawNumber: number; // 改正法の法律番号
  articleNo?: number; // 附則の条番号（条番号のない附則は undefined）
  branch?: number; // 枝番（附則第1条の2 → 2）
}

/**
 * 改正法を含む新形式の附則 `suppl-<元号略号><年>-<法律番号>[-<条番号>[-<枝番>]]` を解析する。
 * 条番号を持たない附則（附則の本文だけのもの）は `suppl-<元号略号><年>-<法律番号>`（articleNo なし）。
 * 従来形式（suppl-N）や他の形式は null
 */
export function parseAmendingSupplementary(article: string): AmendingSupplementary | null {
  const m = article.match(/^suppl-([mtshr])(\d+)-(\d+)(?:-(\d+)(?:-(\d+))?)?$/);
  if (!m) return null;
  const eraYear = parseInt(m[2], 10);
  const lawNumber = parseInt(m[3], 10);
  const articleNo = m[4] !== undefined ? parseInt(m[4], 10) : undefined;
  const branch = m[5] !== undefined ? parseInt(m[5], 10) : undefined;
  // 並びキーを整数に詰めるための範囲（範囲外は新形式とみなさず、従来形式の扱いに落とす）
  if (eraYear < 1 || eraYear > 99) return null;
  if (lawNumber < 1 || lawNumber > 9999) return null;
  if (articleNo !== undefined && (articleNo < 1 || articleNo > 9999)) return null;
  if (branch !== undefined && (branch < 1 || branch > 999)) return null;
  return { era: m[1], eraYear, lawNumber, articleNo, branch };
}

/**
 * 条文番号を整形する（例: "1" -> "第1条", "suppl-1" -> "附則第1条", "kisoku-1" -> "規則第1条",
 * "preamble" -> "前文", "suppl-r6-33-1" -> "附則（令和6年法律第33号）第1条"）
 * 正規形式のみ受け付ける（preamble, suppl-N, suppl-<元号><年>-<法律番号>-<条>, amend-N, kisoku-N, keika-N）。旧形式（fusoku_, amendment_, アンダースコア）は不正データ
 */
export function formatArticleNumber(article: number | string): string {
  if (typeof article === 'number') return `第${article}条`;
  const s = String(article);
  if (s === PREAMBLE_ID) return '前文';
  const amending = parseAmendingSupplementary(s);
  if (amending) {
    const era = ERAS[amending.era];
    // 元年は「元年」と表示する（平成元年・令和元年 など）
    const year = amending.eraYear === 1 ? '元' : String(amending.eraYear);
    const law = `附則（${era.name}${year}年法律第${amending.lawNumber}号）`;
    if (amending.articleNo === undefined) return law;
    const branch = amending.branch !== undefined ? `の${amending.branch}` : '';
    return `${law}第${amending.articleNo}条${branch}`;
  }
  const supplMatch = s.match(/^suppl-(.+)$/);
  if (supplMatch) return `附則第${supplMatch[1]}条`;
  const amendMatch = s.match(/^amend-(.+)$/);
  if (amendMatch) return `修正第${amendMatch[1]}条`;
  const kisokuMatch = s.match(/^kisoku-(.+)$/);
  if (kisokuMatch) return `規則第${kisokuMatch[1]}条`;
  const keikaMatch = s.match(/^keika-(.+)$/);
  if (keikaMatch) return `経過規定第${keikaMatch[1]}条`;
  const branchMatch = s.match(/^(\d+)-(\d+)$/);
  if (branchMatch) return `第${branchMatch[1]}条の${branchMatch[2]}`;
  return `第${article}条`;
}

// 文書独自の番号の呼び方（規則N・第N決議・第N令・D. N）。「第N条」に置き換えると呼び方が失われる
const OWN_LABEL = /^(?:規則\s*(\d+)|第\s*(\d+)\s*(?:決議|令)|D\.\s*(\d+))(?=\s|$)/;

// オリンピック憲章の付属細則（規則20　付属細則・規則7～14　付属細則）。本則の「規則20」と区別するため全体を呼び方にする
const BY_LAW_LABEL = /^規則\s*((\d+)(?:\s*[～〜、]\s*\d+)*)\s*付属細則$/;

/** title が条番号と同じ番号の独自の呼び方で始まれば、その呼び方と残りに分ける */
function splitOwnLabel(article: number | string, title: string) {
  const byLaw = BY_LAW_LABEL.exec(title);
  if (byLaw && String(article) === `kisoku-${byLaw[2]}`) {
    return { label: `規則${byLaw[1]}付属細則`, rest: '' };
  }
  const m = OWN_LABEL.exec(title);
  // 付属細則は kisoku-N のファイルなので、番号は N と比べる
  if (!m || (m[1] ?? m[2] ?? m[3]) !== String(article).replace(/^kisoku-/, '')) return null;
  return { label: m[0], rest: title.slice(m[0].length).trim() };
}

/**
 * 本則の外にある部分（条約の前文・署名・附属書・付表・交換公文、古い法典の断片・結文）の呼び名。
 * これらは suppl-N のファイルに収め、title に名前を持つ。国内法の附則の title は見出し（施行期日 等）。
 * 前文・署名・付表・交換公文・結文は title 全体が一致するものだけ、附属書は「附属書II 第1条」まで、
 * 断片は「断片X」までが呼び名で残りは見出し
 */
const TREATY_PARTS: { kind: string; pattern: RegExp }[] = [
  { kind: '前文', pattern: /^前文$/ },
  { kind: '署名', pattern: /^(?:条約の)?署名$/ },
  {
    kind: '附属書',
    pattern:
      /^附属書(?:\s*[IVXLⅠ-Ⅻ0-9０-９一二三四五六七八九十]+)?(?:\s*第\s*[0-9０-９一二三四五六七八九十百]+\s*条)?(?=\s|$)/,
  },
  { kind: '付表', pattern: /^付表$/ },
  { kind: '交換公文', pattern: /^交換公文(?:（[^（）]*）)?$/ },
  { kind: '断片', pattern: /^断片[A-Z](?=\s|$)/ },
  { kind: '結文', pattern: /^結文$/ },
];

function splitTreatyPart(article: number | string, title: string) {
  if (!/^suppl-\d+$/.test(String(article))) return null;
  for (const { kind, pattern } of TREATY_PARTS) {
    const m = pattern.exec(title);
    if (m) return { kind, label: m[0], rest: title.slice(m[0].length).trim() };
  }
  return null;
}

/**
 * suppl/amend の区分の見出し。すべてが本則の外の部分なら、含まれる種類を並べる
 * （「前文・署名・附属書」等）。それ以外は「附則」
 */
export function getSupplementarySectionLabel(
  articles: { article: number | string; title?: string | null }[]
): string {
  const kinds = new Set<string>();
  for (const { article, title } of articles) {
    const part = splitTreatyPart(article, title?.trim() ?? '');
    if (!part) return '附則';
    kinds.add(part.kind);
  }
  const ordered = TREATY_PARTS.map((p) => p.kind).filter((k) => kinds.has(k));
  return ordered.join('・') || '附則';
}

/**
 * 一覧・見出し用の表示名。前文は、その法律の公式の呼び名（YAML の title。序言・前文 等）を
 * 番号の代わりに使う（title が空なら「前文」）。title が独自の呼び方（規則N 等）や
 * 条約の本則外の部分の名前（附属書II 第1条・署名 等）で始まればそれを使う。それ以外は formatArticleNumber と同じ
 */
export function getArticleLabel(article: number | string, title?: string | null): string {
  if (isPreamble(article)) {
    const name = title ? stripHtml(title).trim() : '';
    return name || formatArticleNumber(article);
  }
  const trimmed = title?.trim() ?? '';
  const own = splitOwnLabel(article, trimmed) ?? splitTreatyPart(article, trimmed);
  return own ? own.label : formatArticleNumber(article);
}

/** 漢数字（零・〇を含む）またはアラビア数字（全角可）を数値にする。読めなければ NaN */
function parseArticleDigits(s: string): number {
  const normalized = s.normalize('NFKC');
  if (/^\d+$/.test(normalized)) return parseInt(normalized, 10);
  const digits = '一二三四五六七八九';
  const units: Record<string, number> = { 十: 10, 百: 100, 千: 1000 };
  let total = 0;
  let pending = 0;
  for (const ch of normalized) {
    if (ch === '〇' || ch === '零') continue;
    if (units[ch]) {
      total += (pending || 1) * units[ch];
      pending = 0;
    } else {
      const d = digits.indexOf(ch);
      if (d < 0) return NaN;
      pending = d + 1;
    }
  }
  return total + pending;
}

function parseRoman(s: string): number {
  const values: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
  const chars = s.toUpperCase().split('');
  return chars.reduce((sum, ch, i) => {
    const v = values[ch];
    return sum + (v < (values[chars[i + 1]] ?? 0) ? -v : v);
  }, 0);
}

const NUM = '[0-9０-９〇零一二三四五六七八九十百千]+';
// 第N条[のM] / 附則・規則・経過規定・修正 第N条
const JA_LABEL = new RegExp(
  `^(附則|規則|経過規定|修正)?第\\s*(${NUM}[a-z]?)\\s*[条條](?:の(${NUM}))?`
);
// Art 1 / Article. IV. / Amendment XIII
const EN_LABEL = /^(Art(?:icle)?|Amendment)\b\.?\s*(\d+[a-z]?|[IVXLC]+)\b\.?/i;

/** title の先頭にある条番号表記を、formatArticleNumber と同じ形の候補に直す */
function parseLeadingLabel(title: string): { labels: string[]; length: number } | null {
  const toNumber = (s: string) => {
    const suffix = /[a-z]$/.exec(s)?.[0] ?? '';
    return `${parseArticleDigits(suffix ? s.slice(0, -1) : s)}${suffix}`;
  };

  const ja = JA_LABEL.exec(title);
  if (ja) {
    const branch = ja[3] ? `の${toNumber(ja[3])}` : '';
    return { labels: [`${ja[1] ?? ''}第${toNumber(ja[2])}条${branch}`], length: ja[0].length };
  }
  const en = EN_LABEL.exec(title);
  if (en) {
    const n = /^\d/.test(en[2]) ? en[2] : String(parseRoman(en[2]));
    const prefix = en[1].toLowerCase() === 'amendment' ? '修正' : '';
    return { labels: [`${prefix}第${n}条`], length: en[0].length };
  }
  return null;
}

/**
 * 条番号の表示名（getArticleLabel）の後ろに添える見出し。
 * title が表示名と同じ意味（「第109条」「第一百条」「Article. I.」等）なら空文字、
 * 「第1条 誣告の罪」のように表示名が先頭に付いていれば残り（誣告の罪）を返す。
 * 前文は title 自体を表示名に使う（getArticleLabel）ので常に空文字
 */
export function getDisplayTitle(article: number | string, title?: string | null): string {
  if (isPreamble(article)) return '';
  const trimmed = title?.trim() ?? '';
  const own = splitOwnLabel(article, trimmed) ?? splitTreatyPart(article, trimmed);
  if (own) return own.rest;
  const leading = parseLeadingLabel(trimmed);
  if (!leading || !leading.labels.includes(formatArticleNumber(article))) return trimmed;
  const rest = trimmed.slice(leading.length);
  if (!rest) return '';
  // 「第1条の規定…」のように文の一部なら見出しをそのまま残す
  return /^\s/.test(rest) ? rest.trim() : trimmed;
}

/**
 * URL用のslugを生成する
 */
export function generateSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u3040-\u309f\u30a0-\u30ff\u4e00-\u9faf]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '');
}

/**
 * 安全なJSONパース
 */
export function safeJsonParse<T>(jsonString: string): T | null {
  try {
    return JSON.parse(jsonString) as T;
  } catch (error) {
    logger.error('JSON parse error', error, { jsonString: jsonString.substring(0, 100) });
    return null;
  }
}

/**
 * 条文データのバリデーション（レガシー関数）
 * 注: 現在はZodスキーマ（src/lib/schemas/article.ts）を使用することを推奨
 */
export function validateArticleData(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false;

  const article = data as Record<string, unknown>;
  return (
    typeof article.article === 'number' &&
    typeof article.title === 'string' &&
    typeof article.original === 'string' &&
    typeof article.osaka === 'string' &&
    typeof article.commentary === 'string'
  );
}

/**
 * HTMLタグを除去する
 */
export function stripHtml(html: string): string {
  return html.replace(/<[^>]*>/g, '');
}

/**
 * テキストの冒頭を取得（指定文字数で省略）
 */
export function getExcerpt(text: string, maxLength: number = 50): string {
  if (!text) return '';
  const cleaned = stripHtml(text).replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLength) return cleaned;
  return cleaned.slice(0, maxLength) + '...';
}

/**
 * JSON配列文字列の先頭断片（substr で切れている可能性あり）から
 * 最初の要素（先頭段落）の文字列を復元する。切断されていても壊れない。
 * 後処理（whitespace正規化・trim・切り詰め）は呼び出し側に委ねる。
 */
export function extractFirstParagraphFromHead(head: string | null | undefined): string {
  if (!head) return '';
  // 先頭の `[`・空白・開き `"` を剥がして第一要素の本文開始位置へ
  const m = /^\s*\[\s*"/.exec(head);
  if (!m) return '';
  let i = m[0].length;
  let out = '';
  while (i < head.length) {
    const ch = head[i];
    if (ch === '"') break; // 未エスケープの閉じ引用 = 第一要素の終端
    if (ch === '\\') {
      const next = head[i + 1];
      if (next === undefined) break; // 断片末尾でエスケープが切れている
      switch (next) {
        case 'n':
          out += '\n';
          break;
        case 't':
          out += '\t';
          break;
        case 'r':
          out += '\r';
          break;
        case 'b':
          out += '\b';
          break;
        case 'f':
          out += '\f';
          break;
        case '"':
          out += '"';
          break;
        case '\\':
          out += '\\';
          break;
        case '/':
          out += '/';
          break;
        case 'u': {
          const hex = head.slice(i + 2, i + 6);
          if (/^[0-9a-fA-F]{4}$/.test(hex)) {
            out += String.fromCharCode(parseInt(hex, 16));
            i += 6;
            continue;
          }
          out += next; // 不完全な \u はそのまま
          break;
        }
        default:
          out += next;
          break;
      }
      i += 2;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

/** ナビ用: 原文headから見出し無し条文のフォールバック抜粋（先頭段落をHTML除去・空白正規化してN字に切る） */
export function navExcerptFromHead(head: string | null | undefined, maxLength = 12): string {
  const parsed = extractFirstParagraphFromHead(head);
  if (!parsed) return '';
  // 一覧(getExcerpt)・eeyan と同様に HTML を除去して3面の抜粋整形を揃える
  const firstLine = stripHtml(parsed).replace(/\s+/g, ' ').trim();
  return firstLine.length > maxLength ? firstLine.slice(0, maxLength) + '...' : firstLine;
}

/**
 * 条文番号のソートキーを返す（前文・枝番・附則・改正対応）
 */
export function getArticleSortKey(article: string): number {
  // 前文はその法律の先頭（条番号は 1 から始まるので 0）
  if (article === PREAMBLE_ID) return 0;
  const kisokuMatch = article.match(/^kisoku-(.+)$/);
  if (kisokuMatch) return 50000 + (parseInt(kisokuMatch[1], 10) || 0);
  const keikaMatch = article.match(/^keika-(.+)$/);
  if (keikaMatch) return 75000 + (parseInt(keikaMatch[1], 10) || 0);
  // 改正法を含む新形式の附則（条番号なしは 0 として同じ法律の第1条より前）: 公布年→法律番号→条番号→枝番 を1つの整数に詰める（浮動小数の桁落ちを避ける）。
  // 範囲: 法律番号・条番号 < 10000、枝番 < 1000。値は 1e11 超で、従来の suppl-N・amend-N より大きい
  // （同じ法律で suppl-N と新形式は同じ区分、amend とは共存しない）
  const amending = parseAmendingSupplementary(article);
  if (amending) {
    const year = ERAS[amending.era].startYear + amending.eraYear - 1;
    return (
      (((year - 1800) * 1e4 + amending.lawNumber) * 1e4 + (amending.articleNo ?? 0)) * 1e3 +
      (amending.branch ?? 0)
    );
  }
  const supplMatch = article.match(/^suppl-(.+)$/);
  if (supplMatch) return 100000 + (parseInt(supplMatch[1], 10) || 0);
  const amendMatch = article.match(/^amend-(.+)$/);
  if (amendMatch) return 200000 + (parseInt(amendMatch[1], 10) || 0);
  const match = article.match(/^(\d+)-(\d+)$/);
  if (match) return parseInt(match[1], 10) + parseInt(match[2], 10) * 0.001;
  const num = parseInt(article, 10);
  return isNaN(num) ? 999999 : num;
}

/**
 * エラーメッセージの標準化
 */
export function createErrorResponse(message: string, status: number = 400) {
  return {
    error: message,
    status,
    timestamp: new Date().toISOString(),
  };
}

/**
 * 成功レスポンスの標準化
 */
export function createSuccessResponse<T>(data: T, message?: string) {
  return {
    data,
    message,
    timestamp: new Date().toISOString(),
  };
}
