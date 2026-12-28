import { describe, expect, it } from 'vitest';
import {
  DEFAULT_VOICE_BASE_URL,
  PARAGRAPH_PAUSE_MS,
  SENTENCE_PAUSE_MS,
  SYNTH_PARAMS,
  VOICE_ASSETS,
  sizeLabel,
} from './manifest';
import { Player, type AudioContextLike } from './player';
import {
  FIRST_SEGMENT_CHARS,
  MAX_SEGMENT_CHARS,
  detectLang,
  isForeignText,
  toSegments,
} from './segments';
import { chooseEngine, parseChoice } from './selection';
import { cacheName, install, isInstalled, readAssets, remove, type StoreDeps } from './store';
import { sha256Hex } from './store';

describe('toSegments', () => {
  it('文の間は 500ms、段落の間は 750ms。先頭には足さない', () => {
    expect(toSegments(['あいう。えお。', 'かき。'])).toEqual([
      { text: 'あいう。', pauseMs: 0 },
      { text: 'えお。', pauseMs: SENTENCE_PAUSE_MS },
      { text: 'かき。', pauseMs: PARAGRAPH_PAUSE_MS },
    ]);
  });

  it('閉じかっこは直前の文に含め、読む文字が無い片は捨てる', () => {
    expect(toSegments(['「はい。」と言う。', '――', '次。']).map((s) => s.text)).toEqual([
      '「はい。」',
      'と言う。',
      '次。',
    ]);
  });

  it('長い文は分けて、続きの片には無音を足さない。最初の片は短い', () => {
    const segments = toSegments([`${'あ'.repeat(15)}、${'い'.repeat(100)}。`]);
    expect(segments[0].text.length).toBeLessThanOrEqual(FIRST_SEGMENT_CHARS);
    expect(segments.every((s) => s.text.length <= MAX_SEGMENT_CHARS)).toBe(true);
    expect(segments.every((s) => s.pauseMs === 0)).toBe(true);
  });
});

describe('isForeignText', () => {
  it('英語・ドイツ語・中国語の原文は外国語', () => {
    expect(isForeignText(['The Congress shall make no law.'])).toBe(true);
    expect(isForeignText(['Die Würde des Menschen ist unantastbar.'])).toBe(true);
    expect(isForeignText(['全国人民代表大会和全国人民代表大会常务委员会的组织。'])).toBe(true);
  });

  it('日本語は、旧かな・カタカナ文・短い漢字だけの文・ルビ付きも内蔵の声の対象', () => {
    expect(isForeignText(['大日本帝国ハ万世一系ノ天皇之ヲ統治ス'])).toBe(false);
    expect(isForeignText(['削除'])).toBe(false);
    expect(isForeignText(['<ruby>和<rt>わ</rt></ruby>を以て貴しと為す'])).toBe(false);
  });
});

describe('detectLang', () => {
  it('日本語・ドイツ語・英語・中国語を分ける', () => {
    expect(detectLang(['<ruby>和<rt>わ</rt></ruby>を以て貴しと為す'])).toBe('ja-JP');
    expect(detectLang(['削除'])).toBe('ja-JP');
    expect(detectLang(['Die Würde des Menschen ist unantastbar.'])).toBe('de-DE');
    expect(detectLang(['Bundesrecht bricht Landesrecht.'])).toBe('de-DE');
    expect(detectLang(['The Congress shall make no law.'])).toBe('en-US');
    expect(detectLang(['中华人民共和国首都是北京。'])).toBe('zh-CN');
  });

  it('タグの文字は数えない', () => {
    expect(detectLang(['<span class="the of and">Die Würde ist unantastbar.</span>'])).toBe(
      'de-DE'
    );
  });
});

describe('声の選択', () => {
  it('保存値が不正ならブラウザ', () => {
    expect(parseChoice(null)).toBe('browser');
    expect(parseChoice('x')).toBe('browser');
    expect(parseChoice('male')).toBe('male');
  });

  it('内蔵の声は取得済みで日本語のときだけ', () => {
    expect(chooseEngine('female', { kind: 'installed' }, false)).toBe('female');
    expect(chooseEngine('female', { kind: 'installed' }, true)).toBe('browser');
    expect(chooseEngine('male', { kind: 'downloading', doneBytes: 1, totalBytes: 2 }, false)).toBe(
      'browser'
    );
    expect(chooseEngine('male', { kind: 'error', message: '', installed: true }, false)).toBe(
      'browser'
    );
    expect(chooseEngine('browser', undefined, false)).toBe('browser');
  });
});

describe('manifest', () => {
  it('合成値と配信元', () => {
    expect(SYNTH_PARAMS.female).toEqual({
      lengthScale: 1.2473,
      noiseScale: 0.2,
      noiseW: 0.3,
      playbackRate: 0.8909,
    });
    expect(SYNTH_PARAMS.male.playbackRate).toBe(1);
    expect(DEFAULT_VOICE_BASE_URL).toBe('https://voice.llll-ll.com');
  });

  it('資産は版付きの path と SHA-256 を持つ', () => {
    for (const asset of [...VOICE_ASSETS.female, ...VOICE_ASSETS.male]) {
      expect(asset.path).toMatch(/\/v\d+\//);
      expect(asset.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(asset.bytes).toBeGreaterThan(0);
    }
    expect(sizeLabel('female')).toBe('約111MB');
    expect(sizeLabel('male')).toBe('約10MB');
  });
});

describe('store', () => {
  async function setup(served = 'abc') {
    const entries = new Map<string, Response>();
    const fetched: string[] = [];
    const asset = {
      path: 'voices/x/v1/a.bin',
      bytes: 3,
      sha256: await sha256Hex(new TextEncoder().encode('abc').buffer),
      contentType: 'application/octet-stream',
    };
    const deps: StoreDeps = {
      baseUrl: 'https://example.test',
      assets: { female: [asset], male: [asset] },
      sha256: sha256Hex,
      fetch: async (url) => {
        fetched.push(url);
        return new Response(served);
      },
      caches: {
        open: async (name) => ({
          match: async (url) => entries.get(`${name} ${url}`)?.clone(),
          put: async (url, response) => void entries.set(`${name} ${url}`, response),
          delete: async (url) => entries.delete(`${name} ${String(url)}`),
          keys: async () => [],
        }),
        delete: async (name) => {
          for (const key of entries.keys()) if (key.startsWith(`${name} `)) entries.delete(key);
          return true;
        },
      },
    };
    return { deps, fetched, entries };
  }

  it('取得して検証し、2回目は取らない。削除は声ごと', async () => {
    const { deps, fetched } = await setup();
    await install(deps, 'female');
    await install(deps, 'female');
    await install(deps, 'male');
    expect(fetched).toHaveLength(2);
    expect(new TextDecoder().decode((await readAssets(deps, 'female'))['a.bin'])).toBe('abc');
    await remove(deps, 'female');
    expect(await isInstalled(deps, 'female')).toBe(false);
    expect(await isInstalled(deps, 'male')).toBe(true);
    expect(cacheName('female')).not.toBe(cacheName('male'));
  });

  it('SHA-256 かサイズが違えば保存しない', async () => {
    for (const served of ['abd', 'ab', 'abcd']) {
      const { deps, entries } = await setup(served);
      await expect(install(deps, 'female')).rejects.toThrow();
      expect(entries.size).toBe(0);
    }
  });
});

describe('Player', () => {
  /** 鳴らした瞬間に終わる偽の AudioContext */
  function fakeContext() {
    const starts: number[] = [];
    const context = {
      currentTime: 0,
      destination: {},
      createBuffer: (_c: number, length: number, rate: number) => ({
        duration: length / rate,
        getChannelData: () => new Float32Array(length),
      }),
      createBufferSource: () => {
        const source = {
          playbackRate: { value: 1 },
          onended: null as null | (() => void),
          connect() {},
          disconnect() {},
          stop() {},
          start(when: number) {
            starts.push(when);
            queueMicrotask(() => source.onended?.());
          },
        };
        return source;
      },
    };
    return { starts, context: context as unknown as AudioContextLike };
  }
  const audio = { samples: new Float32Array(1000), sampleRate: 1000 };
  const segments = toSegments(['あ。い。', 'う。']);

  it('前の音の終わりから無音の分だけ後に始める', async () => {
    const { starts, context } = fakeContext();
    const result = await new Player().play({
      segments,
      playbackRate: 0.5,
      context,
      synthesize: async () => audio,
    });
    expect(result).toEqual({ kind: 'done' });
    // 1秒の音を 0.5 倍で鳴らすと 2 秒
    expect(starts).toEqual([0, 2.5, 5.25]);
  });

  it('失敗したら、その片から後ろを返す', async () => {
    const result = await new Player().play({
      segments,
      playbackRate: 1,
      context: fakeContext().context,
      synthesize: async (text) => {
        if (text === 'い。') throw new Error('x');
        return audio;
      },
    });
    expect(result.kind === 'failed' && result.rest.map((s) => s.text)).toEqual(['い。', 'う。']);
  });

  it('停止した後に届いた合成は鳴らさない', async () => {
    const { starts, context } = fakeContext();
    const player = new Player();
    let finish: () => void = () => {};
    const playing = player.play({
      segments,
      playbackRate: 1,
      context,
      synthesize: () => new Promise((resolve) => (finish = () => resolve(audio))),
    });
    player.stop();
    finish();
    expect(await playing).toEqual({ kind: 'stopped' });
    expect(starts).toEqual([]);
  });
});
