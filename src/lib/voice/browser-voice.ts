// ブラウザ(端末)の声での読み上げ。声は1つだけで、日本語の声を使う。
import { normalizeTextForSpeech } from '@/hooks/speech/text-normalizer';

/** この時間が過ぎても始まらなければ、読み上げ中の表示をやめる */
export const START_TIMEOUT_MS = 5000;

// 端末に入っている効果音ふうの声(読み上げには向かない)
const NOVELTY = /eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley/i;
// 各 OS の定番の日本語の声。前にあるものを優先する
const STANDARD = [/kyoko/i, /o-?ren/i, /nanami/i, /haruka/i, /ayumi/i, /google/i, /otoya|hattori/i];

export interface VoiceLike {
  name: string;
  lang: string;
  default?: boolean;
}

/** 日本語の声を1つ選ぶ。端末の既定、定番、そのほかの順 */
export function pickJapaneseVoice<T extends VoiceLike>(voices: T[]): T | null {
  const japanese = voices.filter((v) => v.lang.toLowerCase().startsWith('ja'));
  const usual = japanese.filter((v) => !NOVELTY.test(v.name));
  return (
    usual.find((v) => v.default) ??
    STANDARD.map((name) => usual.find((v) => name.test(v.name))).find(Boolean) ??
    usual[0] ??
    japanese[0] ??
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

export function speakWithBrowser(paragraphs: string[], onEnd: () => void): void {
  if (!browserVoiceSupported()) {
    onEnd();
    return;
  }
  stopBrowserVoice();
  const current = ticket;
  const synth = window.speechSynthesis;
  const utterance = new SpeechSynthesisUtterance(normalizeTextForSpeech(paragraphs.join('\n\n')));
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
    const voice = pickJapaneseVoice(synth.getVoices());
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
