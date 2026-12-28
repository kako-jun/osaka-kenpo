// 読み上げ全体の状態(サイトで1つ)。声の選択・取得・削除と、読み上げ・停止をまとめる。
import { logger } from '@/lib/logger';
import { normalizeTextForBuiltin } from '@/hooks/speech/text-normalizer';
import { browserVoiceSupported, speakWithBrowser, stopBrowserVoice } from './browser-voice';
import { createEngine, type Engine } from './engine-client';
import { SYNTH_PARAMS, type BuiltinVoiceId } from './manifest';
import { Player } from './player';
import { detectLang, isForeignText, toSegments } from './segments';
import {
  chooseEngine,
  loadChoice,
  saveChoice,
  type VoiceChoice,
  type VoiceStatus,
} from './selection';
import { browserDeps, hasStored, install, isInstalled, readAssets, remove } from './store';

export interface VoiceState {
  choice: VoiceChoice;
  voices: Record<BuiltinVoiceId, VoiceStatus>;
  /** ブラウザの声が使える環境か */
  browserSupported: boolean;
  /** 内蔵の声が使える環境か */
  builtinSupported: boolean;
  /** いま読み上げているボタン */
  speaker: string | null;
  /** 内蔵の声の最初の音が出るまで */
  preparing: boolean;
}

const IDS: BuiltinVoiceId[] = ['female', 'male'];

export const SERVER_STATE: VoiceState = {
  choice: 'browser',
  voices: { female: { kind: 'unknown' }, male: { kind: 'unknown' } },
  // サーバーとハイドレーションの間は、使えるものとして表示する
  browserSupported: true,
  builtinSupported: false,
  speaker: null,
  preparing: false,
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
const downloads = new Map<BuiltinVoiceId, { controller: AbortController; done: Promise<void> }>();
const removals = new Map<BuiltinVoiceId, Promise<void>>();
/** いま音を出している(出そうとしている)声 */
let playing: VoiceChoice | null = null;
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
  update({
    choice: loadChoice(),
    browserSupported: browserVoiceSupported(),
    builtinSupported,
  });
  if (!builtinSupported) return;
  for (const id of IDS) void check(id);
}

/** 端末内のデータの状態を読む */
async function check(id: BuiltinVoiceId): Promise<void> {
  let status: VoiceStatus = { kind: 'none' };
  try {
    const deps = browserDeps();
    status = (await isInstalled(deps, id))
      ? { kind: 'installed' }
      : { kind: 'none', stored: await hasStored(deps, id) };
  } catch {
    // 読めなければ未取得として扱う
  }
  // 調べている間に取得や削除が始まっていたら、そちらを優先する
  if (state.voices[id].kind === 'unknown') setStatus(id, status);
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  start();
  return () => listeners.delete(listener);
}

export function download(id: BuiltinVoiceId): Promise<void> {
  const running = downloads.get(id);
  if (running) return running.done;
  const controller = new AbortController();
  const entry = { controller, done: Promise.resolve() };
  downloads.set(id, entry);
  setStatus(id, { kind: 'downloading', doneBytes: 0, totalBytes: 1 });
  entry.done = runDownload(id, controller.signal).finally(() => {
    if (downloads.get(id) === entry) downloads.delete(id);
  });
  return entry.done;
}

async function runDownload(id: BuiltinVoiceId, signal: AbortSignal): Promise<void> {
  let shown = -1;
  try {
    // 直前の削除が終わってから書き始める
    await removals.get(id);
    if (signal.aborted) return;
    void navigator.storage?.persist?.().catch(() => {});
    await install(
      browserDeps(),
      id,
      (doneBytes, totalBytes) => {
        const percent = Math.floor((doneBytes / totalBytes) * 100);
        if (percent === shown || signal.aborted) return;
        shown = percent;
        setStatus(id, { kind: 'downloading', doneBytes, totalBytes });
      },
      signal
    );
    if (!signal.aborted) setStatus(id, { kind: 'installed' });
  } catch (error) {
    if (signal.aborted) return;
    logger.warn('Voice download failed', { id, error: String(error) });
    setStatus(id, { kind: 'error', message: '取得できへんかったわ', installed: false });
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
export function removeVoice(id: BuiltinVoiceId): Promise<void> {
  const running = downloads.get(id);
  running?.controller.abort();
  downloads.delete(id);
  // 別の声やブラウザの声で読んでいる間は、止めない
  if (playing === id) stop();
  if (state.choice === id) {
    saveChoice('browser');
    update({ choice: 'browser' });
  }
  if (engine?.id === id) disposeEngine();
  setStatus(id, { kind: 'none' });

  const removal = Promise.all([removals.get(id), running?.done])
    .then(() => remove(browserDeps(), id))
    .catch((error) => {
      logger.warn('Voice removal failed', { id, error: String(error) });
      if (!downloads.has(id)) {
        setStatus(id, { kind: 'error', message: '削除できへんかったわ', installed: true });
      }
    });
  removals.set(id, removal);
  return removal;
}

function getEngine(id: BuiltinVoiceId): Promise<Engine> {
  if (engine?.id === id) return engine.promise;
  disposeEngine();
  const entry = { id } as { id: BuiltinVoiceId; promise: Promise<Engine> };
  engine = entry;
  // 使えなくなったエンジンは残さない(停止した後に Worker が落ちても、次の操作で作り直す)
  const forget = () => {
    if (engine === entry) engine = null;
  };
  entry.promise = readAssets(browserDeps(), id).then((files) => createEngine(id, files, forget));
  entry.promise.catch(forget);
  return entry.promise;
}

export function stop(): void {
  session++;
  playing = null;
  player.stop();
  stopBrowserVoice();
  if (state.speaker !== null || state.preparing) update({ speaker: null, preparing: false });
}

/** クリックの処理の中から呼ぶ(iOS は、ユーザー操作の中で AudioContext を起こす必要がある) */
export function speak(speaker: string, paragraphs: string[]): void {
  stop();
  const current = session;
  const done = () => {
    if (current !== session) return;
    playing = null;
    update({ speaker: null, preparing: false });
  };
  const id = chooseEngine(
    state.choice,
    state.choice === 'browser' ? undefined : state.voices[state.choice],
    isForeignText(paragraphs)
  );
  if (id === 'browser') {
    if (!browserVoiceSupported()) return;
    playing = 'browser';
    update({ speaker });
    speakWithBrowser(paragraphs, done);
    return;
  }

  context ??= new AudioContext();
  const audio = context;
  const resumed = audio.resume();
  playing = id;
  update({ speaker, preparing: true });
  void speakBuiltin(id, audio, resumed, paragraphs, current).then((rest) => {
    if (current !== session) return;
    if (!rest) return done();
    playing = 'browser';
    update({ preparing: false });
    // 残りだけでは言語を取り違えることがあるので、全体で判定する
    speakWithBrowser(rest, done, detectLang(paragraphs));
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
      onStart: () => {
        if (current === session) update({ preparing: false });
      },
    });
    if (result.kind !== 'failed') return null;
    throw Object.assign(new Error(String(result.error)), {
      rest: result.rest.map((s) => s.text),
    });
  } catch (error) {
    if (current !== session) return null;
    logger.warn('Built-in voice failed', { id, error: String(error) });
    disposeEngine();
    setStatus(id, { kind: 'error', message: '読み上げがうまくいかへんかったわ', installed: true });
    return (error as { rest?: string[] }).rest ?? paragraphs;
  }
}
