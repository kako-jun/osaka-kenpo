import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BuiltinVoiceId } from './manifest';

const mocks = vi.hoisted(() => ({
  createEngine: vi.fn(),
  install: vi.fn(),
  remove: vi.fn(),
  isInstalled: vi.fn(),
  hasStored: vi.fn(),
  speakWithBrowser: vi.fn(),
  stopBrowserVoice: vi.fn(),
}));

vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn() } }));
vi.mock('./engine-client', () => ({ createEngine: mocks.createEngine }));
vi.mock('./browser-voice', () => ({
  browserVoiceSupported: () => true,
  speakWithBrowser: mocks.speakWithBrowser,
  stopBrowserVoice: mocks.stopBrowserVoice,
}));
vi.mock('./store', () => ({
  browserDeps: () => ({}),
  install: mocks.install,
  remove: mocks.remove,
  isInstalled: mocks.isInstalled,
  hasStored: mocks.hasStored,
  readAssets: async () => ({}),
}));

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** 鳴らし続ける(終わらない)偽の AudioContext */
class FakeAudioContext {
  currentTime = 0;
  destination = {};
  resume = async () => {};
  createBuffer = (_c: number, length: number) => ({
    duration: 1,
    getChannelData: () => new Float32Array(length),
  });
  createBufferSource = () => ({
    playbackRate: { value: 1 },
    onended: null,
    connect() {},
    disconnect() {},
    start() {},
    stop() {},
  });
}

const engine = () => ({
  synthesize: vi.fn(async () => ({ samples: new Float32Array(10), sampleRate: 10 })),
  dispose: vi.fn(),
});

async function load(choice: string) {
  vi.resetModules();
  const saved = new Map([['osaka-kenpo-voice', choice]]);
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => saved.get(k) ?? null,
      setItem: (k: string, v: string) => void saved.set(k, v),
    },
    caches: {},
    crypto: { subtle: {} },
  });
  vi.stubGlobal('Worker', class {});
  vi.stubGlobal('AudioContext', FakeAudioContext);
  const controller = await import('./controller');
  controller.subscribe(() => {});
  await flush();
  return controller;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.isInstalled.mockResolvedValue(true);
  mocks.hasStored.mockResolvedValue(false);
  mocks.remove.mockResolvedValue(undefined);
  mocks.install.mockResolvedValue(undefined);
  mocks.createEngine.mockImplementation(async () => engine());
});

describe('controller', () => {
  it('停止した後に Worker が落ちたら、次の読み上げでエンジンを作り直す', async () => {
    const c = await load('female');
    c.speak('a', ['あいう。']);
    await flush();
    const die = mocks.createEngine.mock.calls[0][2] as () => void;
    c.stop();
    die();
    c.speak('a', ['あいう。']);
    await flush();
    expect(mocks.createEngine).toHaveBeenCalledTimes(2);
    expect(c.getState().voices.female.kind).toBe('installed');
  });

  it('生きているエンジンは使い回し、準備中の表示は最初の音で消える', async () => {
    const c = await load('male');
    c.speak('a', ['あいう。']);
    expect(c.getState().preparing).toBe(true);
    await flush();
    expect(c.getState().preparing).toBe(false);
    c.stop();
    c.speak('a', ['あいう。']);
    await flush();
    expect(mocks.createEngine).toHaveBeenCalledTimes(1);
  });

  it('準備に失敗している間に停止しても、壊れたエンジンを残さない', async () => {
    let fail: (e: Error) => void = () => {};
    mocks.createEngine.mockImplementationOnce(() => new Promise((_, reject) => (fail = reject)));
    const c = await load('female');
    c.speak('a', ['あいう。']);
    await flush();
    c.stop();
    fail(new Error('x'));
    await flush();
    c.speak('a', ['あいう。']);
    await flush();
    expect(mocks.createEngine).toHaveBeenCalledTimes(2);
  });

  it('別の声を削除しても、読み上げは止まらない', async () => {
    const c = await load('female');
    c.speak('a', ['あいう。']);
    await flush();
    mocks.stopBrowserVoice.mockClear();
    await c.removeVoice('male');
    expect(c.getState().speaker).toBe('a');
    expect(mocks.stopBrowserVoice).not.toHaveBeenCalled();
    await c.removeVoice('female');
    expect(c.getState().speaker).toBeNull();
    expect(c.getState().choice).toBe('browser');
  });

  it('削除の直後の再取得は、削除が終わってから始める', async () => {
    const order: string[] = [];
    let finish: () => void = () => {};
    mocks.remove.mockImplementation(
      (_d: unknown, id: BuiltinVoiceId) =>
        new Promise<void>((resolve) => {
          finish = () => {
            order.push(`removed ${id}`);
            resolve();
          };
        })
    );
    mocks.install.mockImplementation(async () => void order.push('install'));
    const c = await load('browser');
    const removal = c.removeVoice('female');
    const again = c.download('female');
    await flush();
    expect(order).toEqual([]);
    finish();
    await Promise.all([removal, again]);
    expect(order).toEqual(['removed female', 'install']);
    expect(c.getState().voices.female.kind).toBe('installed');
  });

  it('取得の中止は、取得が止まってから消し、完了扱いにしない', async () => {
    mocks.isInstalled.mockResolvedValue(false);
    let finish: () => void = () => {};
    mocks.install.mockImplementation(() => new Promise<void>((resolve) => (finish = resolve)));
    const c = await load('browser');
    const downloading = c.download('male');
    await flush();
    const removal = c.removeVoice('male');
    await flush();
    expect(mocks.remove).not.toHaveBeenCalled();
    finish();
    await Promise.all([downloading, removal]);
    expect(mocks.remove).toHaveBeenCalledTimes(1);
    expect(c.getState().voices.male.kind).toBe('none');
  });

  it('削除に失敗したら表示する', async () => {
    mocks.remove.mockRejectedValue(new Error('x'));
    const c = await load('browser');
    await c.removeVoice('female');
    expect(c.getState().voices.female).toMatchObject({ kind: 'error' });
  });

  it('途中のデータがあれば stored になる', async () => {
    mocks.isInstalled.mockResolvedValue(false);
    mocks.hasStored.mockResolvedValue(true);
    const c = await load('browser');
    expect(c.getState().voices.female).toEqual({ kind: 'none', stored: true });
  });
});
