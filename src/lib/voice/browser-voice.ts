// ブラウザ(端末)の声での読み上げ。声は1つだけで、日本語の声を使う。
import { normalizeTextForSpeech } from '@/hooks/speech/text-normalizer';

let cachedVoice: SpeechSynthesisVoice | null = null;
let ticket = 0;

export const browserVoiceSupported = (): boolean =>
  typeof window !== 'undefined' && 'speechSynthesis' in window;

export function stopBrowserVoice(): void {
  ticket++;
  if (browserVoiceSupported()) window.speechSynthesis.cancel();
}

export function speakWithBrowser(paragraphs: string[], onEnd: () => void): void {
  if (!browserVoiceSupported()) {
    onEnd();
    return;
  }
  stopBrowserVoice();
  const current = ticket;
  const utterance = new SpeechSynthesisUtterance(normalizeTextForSpeech(paragraphs.join('\n\n')));
  utterance.rate = 0.9;
  utterance.pitch = 1.0;
  utterance.volume = 0.8;
  const end = () => {
    if (current === ticket) onEnd();
  };
  utterance.onend = end;
  utterance.onerror = end;

  const start = () => {
    if (current !== ticket) return;
    cachedVoice ??= window.speechSynthesis.getVoices().find((v) => v.lang.startsWith('ja')) ?? null;
    if (cachedVoice) utterance.voice = cachedVoice;
    window.speechSynthesis.speak(utterance);
  };

  if (window.speechSynthesis.getVoices().length > 0) {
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
  window.speechSynthesis.addEventListener('voiceschanged', once, { once: true });
  setTimeout(once, 1000);
}
