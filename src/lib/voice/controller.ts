// 読み上げ全体の状態(サイトで1つ)。声の選択・取得・削除と、読み上げ・停止をまとめる。
import { logger } from '@/lib/logger';
import { normalizeTextForBuiltin } from '@/hooks/speech/text-normalizer';
import { browserVoiceSupported, speakWithBrowser, stopBrowserVoice } from './browser-voice';
import { createEngine, type Engine } from './engine-client';
import { SYNTH_PARAMS, type BuiltinVoiceId } from './manifest';
import { Player } from './player';
import { isForeignText, toSegments } from './segments';
import {
  chooseEngine,
  loadChoice,
  saveChoice,
  type VoiceChoice,
  type VoiceStatus,
} from './selection';
import { browserDeps, install, isInstalled, readAssets, remove } from './store';

export interface VoiceState {
  choice: VoiceChoice;
  voices: Record<BuiltinVoiceId, VoiceStatus>;
  /** 内蔵の声が使える環境か */
  builtinSupported: boolean;
  /** いま読み上げているボタン */
  speaker: string | null;
}

const IDS: BuiltinVoiceId[] = ['female', 'male'];

export const SERVER_STATE: VoiceState = {
  choice: 'browser',
  voices: { female: { kind: 'unknown' }, male: { kind: 'unknown' } },
  builtinSupported: false,
  speaker: null,
};

// WASM SIMD の命令を1つ含む最小のモジュール
const SIMD_PROBE = new Uint8Array([
  0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15,
  253, 98, 11,
]);

function supportsBuiltin(): boolean {
  try {
    return (
      'caches' in window &&
      !!window.crypto?.subtle &&
      typeof Worker !== 'undefined' &&
      typeof AudioContext !== 'undefined' &&
      WebAssembly.validate(SIMD_PROBE)
    );
  } catch {
    return false;
  }
}

let state: VoiceState = SERVER_STATE;
const listeners = new Set<() => void>();
const player = new Player();
let context: AudioContext | null = null;
let engine: { id: BuiltinVoiceId; promise: Promise<Engine> } | null = null;
const downloads = new Map<BuiltinVoiceId, AbortController>();
let session = 0;
let started = false;

function update(patch: Partial<VoiceState>): void {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}

const setStatus = (id: BuiltinVoiceId, status: VoiceStatus) =>
  update({ voices: { ...state.voices, [id]: status } });

export const getState = (): VoiceState => state;

/** 最初の購読で、保存した選択と端末内の資産を読む */
function start(): void {
  if (started) return;
  started = true;
  const builtinSupported = supportsBuiltin();
  update({ choice: loadChoice(), builtinSupported });
  if (!builtinSupported) return;
  for (const id of IDS) {
    isInstalled(browserDeps(), id).then(
      (installed) => {
        if (state.voices[id].kind === 'unknown') {
          setStatus(id, { kind: installed ? 'installed' : 'none' });
        }
      },
      () => setStatus(id, { kind: 'none' })
    );
  }
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  start();
  return () => listeners.delete(listener);
}

export async function download(id: BuiltinVoiceId): Promise<void> {
  if (downloads.has(id)) return;
  const controller = new AbortController();
  downloads.set(id, controller);
  const deps = browserDeps();
  let shown = -1;
  setStatus(id, { kind: 'downloading', doneBytes: 0, totalBytes: 1 });
  try {
    void navigator.storage?.persist?.().catch(() => {});
    await install(
      deps,
      id,
      (doneBytes, totalBytes) => {
        const percent = Math.floor((doneBytes / totalBytes) * 100);
        if (percent === shown || controller.signal.aborted) return;
        shown = percent;
        setStatus(id, { kind: 'downloading', doneBytes, totalBytes });
      },
      controller.signal
    );
    if (!controller.signal.aborted) setStatus(id, { kind: 'installed' });
  } catch (error) {
    if (!controller.signal.aborted) {
      logger.warn('Voice download failed', { id, error: String(error) });
      setStatus(id, { kind: 'error', message: '取得できませんでした', installed: false });
    }
  } finally {
    if (downloads.get(id) === controller) downloads.delete(id);
  }
}

export function select(choice: VoiceChoice): void {
  stop();
  saveChoice(choice);
  update({ choice });
  if (choice === 'browser' || !state.builtinSupported) return;
  const status = state.voices[choice];
  if (status.kind === 'none' || status.kind === 'error') void download(choice);
}

function disposeEngine(): void {
  engine?.promise.then(
    (e) => e.dispose(),
    () => {}
  );
  engine = null;
}

/** 取得済み(または取得中)の声のデータを消す。選んでいた声ならブラウザの声に戻す */
export async function removeVoice(id: BuiltinVoiceId): Promise<void> {
  downloads.get(id)?.abort();
  downloads.delete(id);
  if (state.choice === id) select('browser');
  else stop();
  if (engine?.id === id) disposeEngine();
  setStatus(id, { kind: 'none' });
  await remove(browserDeps(), id);
}

function getEngine(id: BuiltinVoiceId): Promise<Engine> {
  if (engine?.id !== id) {
    disposeEngine();
    const promise = readAssets(browserDeps(), id).then((files) => createEngine(id, files));
    engine = { id, promise };
    // 準備に失敗したものは残さない(停止した後に失敗しても、次の操作で作り直せる)
    promise.catch(() => {
      if (engine?.promise === promise) engine = null;
    });
  }
  return engine.promise;
}

export function stop(): void {
  session++;
  player.stop();
  stopBrowserVoice();
  if (state.speaker !== null) update({ speaker: null });
}

/** クリックの処理の中から呼ぶ(iOS は、ユーザー操作の中で AudioContext を起こす必要がある) */
export function speak(speaker: string, paragraphs: string[]): void {
  stop();
  const current = session;
  const done = () => {
    if (current === session) update({ speaker: null });
  };
  const id = chooseEngine(
    state.choice,
    state.choice === 'browser' ? undefined : state.voices[state.choice],
    isForeignText(paragraphs)
  );
  if (id === 'browser') {
    if (!browserVoiceSupported()) return;
    update({ speaker });
    speakWithBrowser(paragraphs, done);
    return;
  }

  context ??= new AudioContext();
  const audio = context;
  const resumed = audio.resume();
  update({ speaker });
  void speakBuiltin(id, audio, resumed, paragraphs, current).then((rest) => {
    if (current !== session) return;
    if (rest) speakWithBrowser(rest, done);
    else done();
  });
}

/** 内蔵の声で読む。ブラウザの声で読み直す残りがあれば返す */
async function speakBuiltin(
  id: BuiltinVoiceId,
  audio: AudioContext,
  resumed: Promise<void>,
  paragraphs: string[],
  current: number
): Promise<string[] | null> {
  try {
    const running = await Promise.race([
      resumed.then(() => true),
      new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1500)),
    ]);
    // 音を出せないだけなら、声は失敗にしない(次の操作でまた試す)
    if (!running) return paragraphs;
    const target = await getEngine(id);
    if (current !== session) return null;
    const result = await player.play({
      segments: toSegments(paragraphs.map(normalizeTextForBuiltin)),
      playbackRate: SYNTH_PARAMS[id].playbackRate,
      context: audio,
      synthesize: (text) => target.synthesize(text),
    });
    if (result.kind !== 'failed') return null;
    throw Object.assign(new Error(String(result.error)), {
      rest: result.rest.map((s) => s.text),
    });
  } catch (error) {
    if (current !== session) return null;
    logger.warn('Built-in voice failed', { id, error: String(error) });
    disposeEngine();
    setStatus(id, { kind: 'error', message: '読み上げに失敗しました', installed: true });
    return (error as { rest?: string[] }).rest ?? paragraphs;
  }
}
