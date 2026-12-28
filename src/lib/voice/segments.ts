// 読み上げる文章の整形・区切り(DOM に触れない純粋なロジック)。
import { PARAGRAPH_PAUSE_MS, SENTENCE_PAUSE_MS } from './manifest';

export interface Segment {
  text: string;
  /** この片の前に足す無音(ms)。先頭と、長い文を分けた2片目以降は 0 */
  pauseMs: number;
}

/** 1回の合成に渡す長さの上限。超える文は読点か長さで分ける */
export const MAX_SEGMENT_CHARS = 60;
/** 最初の片だけは短くして、音が出るまでの待ちを減らす */
export const FIRST_SEGMENT_CHARS = 20;

const hasLetter = (t: string) => /[\p{L}\p{N}]/u.test(t);

function splitLong(sentence: string, firstMax: number): string[] {
  const parts: string[] = [];
  let rest = [...sentence];
  let cap = firstMax;
  while (rest.length > cap) {
    let cut = -1;
    for (let i = cap - 1; i >= Math.floor(cap / 2); i--) {
      if ('、，,'.includes(rest[i])) {
        cut = i + 1;
        break;
      }
    }
    if (cut < 0) cut = cap;
    const part = rest.slice(0, cut).join('').trim();
    if (hasLetter(part)) {
      parts.push(part);
      cap = MAX_SEGMENT_CHARS;
    }
    rest = rest.slice(cut);
  }
  const tail = rest.join('').trim();
  if (hasLetter(tail)) parts.push(tail);
  return parts;
}

/** 段落の配列を、文ごとの片に分ける。配列の要素の切れ目が段落の切れ目 */
export function toSegments(paragraphs: string[]): Segment[] {
  const segments: Segment[] = [];
  for (const paragraph of paragraphs) {
    let firstInParagraph = true;
    // 閉じかっこは直前の文に含める
    for (const raw of paragraph.split(
      /(?<=[。！？!?\n](?![」』）)。！？!?]))|(?<=[。！？!?][」』）)])/
    )) {
      const sentence = raw.trim();
      if (!hasLetter(sentence)) continue;
      const max = segments.length === 0 ? FIRST_SEGMENT_CHARS : MAX_SEGMENT_CHARS;
      splitLong(sentence, max).forEach((text, i) => {
        let pauseMs = 0;
        if (segments.length > 0 && i === 0) {
          pauseMs = firstInParagraph ? PARAGRAPH_PAUSE_MS : SENTENCE_PAUSE_MS;
        }
        segments.push({ text, pauseMs });
      });
      firstInParagraph = false;
    }
  }
  return segments;
}

/**
 * 日本語の文字をほぼ含まない(外国語の)原文かどうか。内蔵の声は日本語専用なので使わない。
 * かなが 5% 以上なら日本語。かなが無くても「削除」のような短い漢字だけの文は日本語とみなす
 * (長い漢字だけの文と、簡体字を含む文は中国語)。
 */
export function isForeignText(paragraphs: string[]): boolean {
  const letters = [...withoutTags(paragraphs)].filter((c) => /\p{L}/u.test(c));
  if (letters.length === 0) return false;
  const kana = letters.filter((c) => /[ぁ-ゖァ-ヺｦ-ﾟ]/.test(c)).length;
  if (kana / letters.length >= 0.05) return false;
  const allHan = letters.every((c) => /[\p{Script=Han}々]/u.test(c));
  return !(allHan && letters.length <= 12 && !letters.some((c) => SIMPLIFIED_ONLY.test(c)));
}

// 日本語では使わない簡体字(短い中国語の条文を日本語と取り違えないため)
const SIMPLIFIED_ONLY = /[华这们为产应实务组织设经济关级员议书]/;

/** ルビの読みとタグを除いた文章 */
function withoutTags(paragraphs: string[]): string {
  return paragraphs.join('\n').replace(/<rt>[^<]*<\/rt>|<[^>]*>/g, '');
}

export type SpeechLang = 'ja-JP' | 'de-DE' | 'en-US' | 'zh-CN';

// ドイツ語と英語で綴りが重ならない頻出語
const GERMAN_WORDS = new Set(
  'der die das den dem des und ist sind nicht ein eine einer von mit zu zur zum auf für durch bei nach werden wird kann oder auch sich über'.split(
    ' '
  )
);
const ENGLISH_WORDS = new Set(
  'the of and to is are be been shall may not or by for with that this which any all no their'.split(
    ' '
  )
);

// 頻出語を含まない短いドイツ語の文は、長い語の語尾で見分ける
const GERMAN_ENDING = /^\p{L}{3,}(recht|ung|keit|heit|schaft|lich)$/u;

/** 読み上げる文章の言語。ラテン文字はドイツ語と英語のどちらかに分ける */
export function detectLang(paragraphs: string[]): SpeechLang {
  if (!isForeignText(paragraphs)) return 'ja-JP';
  const text = withoutTags(paragraphs);
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const latin = text.match(/\p{Script=Latin}/gu)?.length ?? 0;
  if (han > latin) return 'zh-CN';
  const words = text.toLowerCase().match(/\p{L}+/gu) ?? [];
  const german =
    words.filter((w) => GERMAN_WORDS.has(w) || GERMAN_ENDING.test(w)).length +
    (text.match(/[äöüß]/gi)?.length ?? 0);
  const english = words.filter((w) => ENGLISH_WORDS.has(w)).length;
  return german > english ? 'de-DE' : 'en-US';
}
