// 声の選択。サイト全体で1つ、localStorage に保存する。
import type { BuiltinVoiceId } from './manifest';

export type VoiceChoice = 'browser' | BuiltinVoiceId;

export const STORAGE_KEY = 'osaka-kenpo-voice';

export const parseChoice = (value: unknown): VoiceChoice =>
  value === 'female' || value === 'male' ? value : 'browser';

export function loadChoice(): VoiceChoice {
  try {
    return parseChoice(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return 'browser';
  }
}

export function saveChoice(choice: VoiceChoice): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // 保存できない環境では、このページの間だけ有効
  }
}

export type VoiceStatus =
  | { kind: 'unknown' }
  /** stored: 取得途中や古い版のデータが端末に残っている */
  | { kind: 'none'; stored?: boolean }
  | { kind: 'downloading'; doneBytes: number; totalBytes: number }
  | { kind: 'installed' }
  | { kind: 'error'; message: string; installed: boolean };

/** この読み上げに使う声。内蔵の声は、取得済みで日本語のときだけ。それ以外はブラウザの声 */
export function chooseEngine(
  choice: VoiceChoice,
  status: VoiceStatus | undefined,
  foreign: boolean
): VoiceChoice {
  if (choice === 'browser' || foreign || status?.kind !== 'installed') return 'browser';
  return choice;
}
