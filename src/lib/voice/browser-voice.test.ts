import { afterEach, describe, expect, it, vi } from 'vitest';
import { START_TIMEOUT_MS, pickVoice, speakWithBrowser, stopBrowserVoice } from './browser-voice';

const voice = (name: string, lang = 'ja-JP', isDefault = false) => ({
  name,
  lang,
  default: isDefault,
});

describe('pickVoice', () => {
  it('効果音ふうの声を避けて、定番を選ぶ', () => {
    const voices = [voice('Eddy (日本語)'), voice('Flo (日本語)'), voice('Kyoko')];
    expect(pickVoice(voices, 'ja-JP')?.name).toBe('Kyoko');
  });

  it('端末の既定を優先する。日本語以外の既定は使わない', () => {
    const voices = [voice('Samantha', 'en-US', true), voice('Kyoko'), voice('X', 'ja-JP', true)];
    expect(pickVoice(voices, 'ja-JP')?.name).toBe('X');
  });

  it('日本語の声が無ければ null、効果音ふうしか無ければそれ', () => {
    expect(pickVoice([voice('Samantha', 'en-US')], 'ja-JP')).toBeNull();
    expect(pickVoice([voice('Eddy')], 'ja-JP')?.name).toBe('Eddy');
  });

  it('外国語はその言語の声を、地域の一致を優先して選ぶ', () => {
    const voices = [
      voice('Kyoko', 'ja-JP', true),
      voice('Albert', 'en-US'),
      voice('Daniel', 'en-GB'),
      voice('Samantha', 'en_US'),
      voice('Eddy (Deutsch)', 'de-DE'),
      voice('Markus', 'de-AT'),
      voice('Sinji', 'zh-HK'),
      voice('Meijia', 'zh-TW'),
    ];
    expect(pickVoice(voices, 'en-US')?.name).toBe('Samantha');
    expect(pickVoice(voices, 'de-DE')?.name).toBe('Markus');
    expect(pickVoice(voices, 'zh-CN')?.name).toBe('Meijia');
    expect(pickVoice([voice('Sinji', 'zh-HK')], 'zh-CN')).toBeNull();
  });

  it('Android の形(アンダースコア)の lang も、地域と広東語を見分ける', () => {
    const german = [voice('A', 'de_AT'), voice('B', 'de_DE')];
    expect(pickVoice(german, 'de-DE')?.name).toBe('B');
    const chinese = [
      voice('HK', 'zh_HK_#Hant'),
      voice('TW', 'zh_TW_#Hant'),
      voice('CN', 'zh_CN_#Hans'),
    ];
    expect(pickVoice(chinese, 'zh-CN')?.name).toBe('CN');
    expect(pickVoice([chinese[0]], 'zh-CN')).toBeNull();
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
    vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
    return synth;
  }

  class Utterance {
    lang = '';
    voice: unknown;
    constructor(public text: string) {}
  }

  it('外国語は lang を指定し、その言語の声が無ければ日本語の声にしない', () => {
    const synth = setup(true);
    speakWithBrowser(['<b>Die Würde</b> des Menschen ist unantastbar.'], vi.fn());
    const utterance = synth.speak.mock.calls[0][0] as Utterance;
    expect(utterance.lang).toBe('de-DE');
    expect(utterance.voice).toBeUndefined();
    expect(utterance.text).toBe('Die Würde des Menschen ist unantastbar.');
  });

  it('渡された言語を使う(読み直す残りだけでは取り違えるとき)', () => {
    const synth = setup(true);
    speakWithBrowser(['NATO'], vi.fn(), 'ja-JP');
    const utterance = synth.speak.mock.calls[0][0] as Utterance;
    expect(utterance.lang).toBe('ja-JP');
    expect(utterance.voice).toMatchObject({ name: 'Kyoko' });
  });

  it.each(['voiceschanged', '時間切れ'])(
    '声の一覧が遅れて届いても、1回だけ読み上げる(%s)',
    async (trigger) => {
      const synth = setup(true);
      let voices: ReturnType<typeof voice>[] = [];
      let changed = () => {};
      synth.getVoices = () => voices;
      Object.assign(synth, {
        addEventListener: (_: string, listener: () => void) => {
          changed = listener;
        },
      });
      speakWithBrowser(['The Congress shall make no law.'], vi.fn());
      expect(synth.speak).not.toHaveBeenCalled();

      voices = [voice('Kyoko'), voice('Samantha', 'en-US')];
      if (trigger === 'voiceschanged') changed();
      await vi.advanceTimersByTimeAsync(1000);
      changed();

      expect(synth.speak).toHaveBeenCalledTimes(1);
      const utterance = synth.speak.mock.calls[0][0] as Utterance;
      expect(utterance.voice).toMatchObject({ name: 'Samantha' });
    }
  );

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
