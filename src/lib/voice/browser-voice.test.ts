import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  START_TIMEOUT_MS,
  pickJapaneseVoice,
  speakWithBrowser,
  stopBrowserVoice,
} from './browser-voice';

const voice = (name: string, lang = 'ja-JP', isDefault = false) => ({
  name,
  lang,
  default: isDefault,
});

describe('pickJapaneseVoice', () => {
  it('効果音ふうの声を避けて、定番を選ぶ', () => {
    const voices = [voice('Eddy (日本語)'), voice('Flo (日本語)'), voice('Kyoko')];
    expect(pickJapaneseVoice(voices)?.name).toBe('Kyoko');
  });

  it('端末の既定を優先する。日本語以外の既定は使わない', () => {
    const voices = [voice('Samantha', 'en-US', true), voice('Kyoko'), voice('X', 'ja-JP', true)];
    expect(pickJapaneseVoice(voices)?.name).toBe('X');
  });

  it('日本語の声が無ければ null、効果音ふうしか無ければそれ', () => {
    expect(pickJapaneseVoice([voice('Samantha', 'en-US')])).toBeNull();
    expect(pickJapaneseVoice([voice('Eddy')])?.name).toBe('Eddy');
  });
});

describe('speakWithBrowser', () => {
  afterEach(() => {
    stopBrowserVoice();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function setup(speaking: boolean) {
    vi.useFakeTimers();
    const synth = {
      speaking,
      pending: false,
      getVoices: () => [voice('Kyoko')],
      speak: vi.fn(),
      cancel: vi.fn(),
    };
    vi.stubGlobal('window', { speechSynthesis: synth });
    vi.stubGlobal('SpeechSynthesisUtterance', class {});
    return synth;
  }

  it('始まらなければ、終わったことにして状態を戻す', async () => {
    setup(false);
    const onEnd = vi.fn();
    speakWithBrowser(['あ'], onEnd);
    await vi.advanceTimersByTimeAsync(START_TIMEOUT_MS);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('話していれば打ち切らない', async () => {
    setup(true);
    const onEnd = vi.fn();
    speakWithBrowser(['あ'], onEnd);
    await vi.advanceTimersByTimeAsync(START_TIMEOUT_MS * 2);
    expect(onEnd).not.toHaveBeenCalled();
  });
});
