/**
 * X などの共有カード用画像（1200×630 固定）の文字組み。
 * ImageResponse は枠からはみ出した分を切り落とすので、折り返しと省略をここで確定させる。
 */
import { stripHtml } from '@/lib/utils';

export const SHARE_CARD_WIDTH = 1200;
export const SHARE_CARD_HEIGHT = 630;

/** 条ページの og:image / twitter:image に使う画像の URL */
export function getShareCardImagePath(category: string, law: string, article: string): string {
  return `/api/article-image?category=${category}&law=${law}&article=${article}&card=1`;
}

// 行頭に置かない文字（簡易禁則）
const NO_LINE_START = /^[、。，．」』）】〉》・！？ー…]$/;

/** 全角を 1 とした文字幅の目安（はみ出さないよう広めに見積もる） */
export function charUnits(ch: string): number {
  if (/[MWmw@%]/.test(ch)) return 1;
  if (/[A-Z0-9]/.test(ch)) return 0.75;
  if (/[\u0020-\u007e]/.test(ch)) return 0.6;
  return 1;
}

/**
 * 段落を1行 maxUnits 幅・最大 maxLines 行に折り返す。
 * 入りきらないときは最後の行の末尾を「…」にする
 */
export function wrapLines(paragraphs: string[], maxUnits: number, maxLines: number): string[] {
  const lines: string[] = [];
  for (const paragraph of paragraphs) {
    const text = stripHtml(paragraph).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    let line: string[] = [];
    let units = 0;
    for (const ch of Array.from(text)) {
      if (line.length > 0 && units + charUnits(ch) > maxUnits) {
        // 次の行が句読点などで始まるときは、直前の1文字も一緒に送る
        const carried = NO_LINE_START.test(ch) && line.length > 1 ? [line.pop()!] : [];
        lines.push(line.join('').trimEnd());
        line = carried;
        units = carried.reduce((sum, c) => sum + charUnits(c), 0);
        if (lines.length > maxLines) break;
      }
      line.push(ch);
      units += charUnits(ch);
    }
    lines.push(line.join('').trimEnd());
    if (lines.length > maxLines) break;
  }

  if (lines.length <= maxLines) return lines;

  const kept = lines.slice(0, maxLines);
  const last = Array.from(kept[maxLines - 1]);
  while (last.length > 0 && last.reduce((sum, c) => sum + charUnits(c), 0) + 1 > maxUnits) {
    last.pop();
  }
  kept[maxLines - 1] = `${last.join('')}…`;
  return kept;
}

/** カードに出す本文。おおさか弁訳 → おおさか弁解説 → 原文の順で、最初にあるものを使う */
export function pickShareCardBody(texts: {
  osaka: string[];
  commentaryOsaka: string[];
  original: string[];
}): { body: string[]; isOriginal: boolean } {
  if (texts.osaka.length > 0) return { body: texts.osaka, isOriginal: false };
  if (texts.commentaryOsaka.length > 0) return { body: texts.commentaryOsaka, isOriginal: false };
  return { body: texts.original, isOriginal: texts.original.length > 0 };
}

export interface ShareCardText {
  /** 本文が原文のとき true（「原文」と表示する） */
  isOriginal?: boolean;
  lawName: string;
  headingLines: string[];
  bodyLines: string[];
}

export function layoutShareCard(input: {
  lawName: string;
  heading: string;
  body: string[];
}): ShareCardText {
  const headingLines = wrapLines([input.heading], 21, 2);
  return {
    lawName: wrapLines([input.lawName], 30, 1)[0] ?? '',
    headingLines,
    // 見出しが2行になる分、本文を1行減らして高さ 630 に収める
    bodyLines: wrapLines(input.body, 27, headingLines.length > 1 ? 4 : 5),
  };
}
