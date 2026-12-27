// メインスレッド側の合成エンジン。声ごとの Worker に資産を渡し、合成を依頼する。
// Worker が止まった・応答しないときは、保留中をすべて失敗にする(呼び出し側はブラウザの声で読む)。
import type { BuiltinVoiceId } from './manifest';
import type { FromWorker, SynthesizedAudio, ToWorker } from './engine-protocol';

export interface Engine {
  synthesize(text: string): Promise<SynthesizedAudio>;
  dispose(): void;
}

const INIT_TIMEOUT_MS = 90000;
const SYNTH_TIMEOUT_MS = 40000;

function createWorker(id: BuiltinVoiceId): Worker {
  // サーバー側のビルドに Worker を含めない(含めると Edge のビルドが壊れる)
  if (typeof window !== 'undefined') {
    return id === 'female'
      ? new Worker(new URL('./female.worker.ts', import.meta.url))
      : new Worker(new URL('./male.worker.ts', import.meta.url));
  }
  throw new Error('Worker はブラウザでだけ使える');
}

export async function createEngine(
  id: BuiltinVoiceId,
  files: Record<string, ArrayBuffer>,
  /** 準備できた後でも、Worker が使えなくなったら1回呼ぶ(呼び出し側は作り直す) */
  onDeath?: () => void,
  makeWorker: (id: BuiltinVoiceId) => Worker = createWorker
): Promise<Engine> {
  const worker = makeWorker(id);
  const pending = new Map<
    number,
    { resolve: (a: SynthesizedAudio) => void; reject: (e: Error) => void }
  >();
  let nextId = 1;
  let dead: Error | null = null;
  let ready: () => void = () => {};
  let failed: (e: Error) => void = () => {};
  const initialized = new Promise<void>((resolve, reject) => {
    ready = resolve;
    failed = reject;
  });
  let timer: ReturnType<typeof setTimeout> | undefined;

  const die = (error: Error) => {
    if (dead) return;
    dead = error;
    clearTimeout(timer);
    worker.terminate();
    failed(error);
    pending.forEach((p) => p.reject(error));
    pending.clear();
    onDeath?.();
  };
  /** 応答が無いまま時間が過ぎたら止める。結果が届くたびに張り直す */
  const arm = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => die(new Error('合成エンジンが応答しません')), ms);
  };

  worker.onmessage = (event: MessageEvent<FromWorker>) => {
    const message = event.data;
    if (message.type === 'ready') {
      clearTimeout(timer);
      ready();
    } else if (message.type === 'initError') {
      die(new Error(message.message));
    } else {
      const entry = pending.get(message.id);
      pending.delete(message.id);
      if (pending.size > 0) arm(SYNTH_TIMEOUT_MS);
      else clearTimeout(timer);
      if (message.type === 'result') {
        entry?.resolve({ samples: message.samples, sampleRate: message.sampleRate });
      } else {
        entry?.reject(new Error(message.message));
      }
    }
  };
  worker.onerror = (event) => die(new Error(event.message || 'Worker のエラー'));
  worker.onmessageerror = () => die(new Error('Worker のメッセージを読めません'));

  const send = (message: ToWorker, transfer: Transferable[] = []) =>
    worker.postMessage(message, transfer);
  arm(INIT_TIMEOUT_MS);
  send({ type: 'init', files }, Object.values(files));
  await initialized;

  return {
    synthesize(text) {
      if (dead) return Promise.reject(dead);
      return new Promise((resolve, reject) => {
        const requestId = nextId++;
        if (pending.size === 0) arm(SYNTH_TIMEOUT_MS);
        pending.set(requestId, { resolve, reject });
        send({ type: 'synth', id: requestId, text });
      });
    },
    dispose() {
      die(new Error('終了しました'));
    },
  };
}
