// ブラウザ(端末)の声での読み上げ。声は、読み上げる文章の言語のものを使う。
import { cleanHtmlTags, normalizeTextForSpeech } from '@/hooks/speech/text-normalizer';
import { detectLang, type SpeechLang } from './segments';

/** この時間が過ぎても始まらなければ、読み上げ中の表示をやめる */
export const START_TIMEOUT_MS = 5000;

// 端末に入っている効果音ふうの声(読み上げには向かない)
const NOVELTY =
  /eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley|albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|\borgan\b|superstar|trinoids|whisper|wobble|zarvox|\bfred\b|junior|kathy|ralph/i;
// 各 OS の定番の声。前にあるものを優先する
const STANDARD: Record<SpeechLang, RegExp[]> = {
  'ja-JP': [/kyoko/i, /o-?ren/i, /nanami/i, /haruka/i, /ayumi/i, /google/i, /otoya|hattori/i],
  'de-DE': [/anna/i, /katja/i, /hedda/i, /google/i],
  'en-US': [/samantha/i, /aria/i, /jenny/i, /zira/i, /google/i],
  'zh-CN': [/ting-?ting/i, /xiaoxiao/i, /huihui/i, /google/i],
};

export interface VoiceLike {
  name: string;
  lang: string;
  default?: boolean;
}

/**
 * その言語の声を1つ選ぶ。地域まで一致する声を先にし、その中で端末の既定、定番、そのほかの順。
 * 無ければ null(ほかの言語の声は使わない)
 */
export function pickVoice<T extends VoiceLike>(voices: T[], lang: SpeechLang): T | null {
  // Android は de_DE や zh_HK_#Hant の形で返す
  const tag = (v: T) => v.lang.toLowerCase().replace(/_/g, '-');
  const [language] = lang.split('-');
  // zh-HK は広東語なので、中国語(普通話)の条文には使わない
  const same = voices.filter(
    (v) => tag(v).split('-')[0] === language && !/^zh\b.*-hk\b/.test(tag(v))
  );
  const usual = same.filter((v) => !NOVELTY.test(v.name));
  const best = (list: T[]) =>
    list.find((v) => v.default) ??
    STANDARD[lang].map((name) => list.find((v) => name.test(v.name))).find(Boolean) ??
    list[0];
  return (
    best(usual.filter((v) => `${tag(v)}-`.startsWith(`${lang.toLowerCase()}-`))) ??
    best(usual) ??
    same[0] ??
    null
  );
}

let ticket = 0;
let watchdog: ReturnType<typeof setTimeout> | undefined;

export const browserVoiceSupported = (): boolean =>
  typeof window !== 'undefined' && 'speechSynthesis' in window;

export function stopBrowserVoice(): void {
  ticket++;
  clearTimeout(watchdog);
  if (browserVoiceSupported()) window.speechSynthesis.cancel();
}

/** lang は、文章の一部だけを読み直すときに、全体の言語を引き継ぐために渡す */
export function speakWithBrowser(
  paragraphs: string[],
  onEnd: () => void,
  lang: SpeechLang = detectLang(paragraphs)
): void {
  if (!browserVoiceSupported()) {
    onEnd();
    return;
  }
  stopBrowserVoice();
  const current = ticket;
  const synth = window.speechSynthesis;
  const text = paragraphs.join('\n\n');
  // 読みの置き換えは日本語向けなので、外国語はタグを除くだけにする
  const utterance = new SpeechSynthesisUtterance(
    lang === 'ja-JP' ? normalizeTextForSpeech(text) : cleanHtmlTags(text)
  );
  utterance.lang = lang;
  utterance.rate = 0.9;
  utterance.pitch = 1.0;
  utterance.volume = 0.8;
  const end = () => {
    if (current !== ticket) return;
    clearTimeout(watchdog);
    onEnd();
  };
  utterance.onstart = () => clearTimeout(watchdog);
  utterance.onend = end;
  utterance.onerror = end;

  const start = () => {
    if (current !== ticket) return;
    const voice = pickVoice(synth.getVoices(), lang);
    if (voice) utterance.voice = voice;
    synth.speak(utterance);
    // ユーザー操作の外(内蔵の声の失敗後など)では、iOS は何も言わずに始めないことがある
    watchdog = setTimeout(() => {
      if (current !== ticket || (synth.speaking && !synth.pending)) return;
      synth.cancel();
      end();
    }, START_TIMEOUT_MS);
  };

  if (synth.getVoices().length > 0) {
    start();
    return;
  }
  // 声の一覧がまだ無ければ少し待つ
  let started = false;
  const once = () => {
    if (started) return;
    started = true;
    start();
  };
  synth.addEventListener('voiceschanged', once, { once: true });
  setTimeout(once, 1000);
}
