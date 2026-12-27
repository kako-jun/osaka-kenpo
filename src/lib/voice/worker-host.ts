// Worker 側の共通の受け口。合成は1つずつ順に行う。
import type { FromWorker, SynthesizedAudio, ToWorker } from './engine-protocol';

export type Synthesize = (text: string) => SynthesizedAudio | Promise<SynthesizedAudio>;

export function hostEngine(
  create: (files: Record<string, ArrayBuffer>) => Promise<Synthesize>
): void {
  const scope = self as unknown as {
    postMessage(message: FromWorker, transfer?: Transferable[]): void;
    onmessage: ((event: MessageEvent<ToWorker>) => void) | null;
  };
  let synthesize: Synthesize | null = null;
  let chain: Promise<void> = Promise.resolve();

  scope.onmessage = (event) => {
    const message = event.data;
    if (message.type === 'init') {
      create(message.files).then(
        (fn) => {
          synthesize = fn;
          scope.postMessage({ type: 'ready' });
        },
        (error) => scope.postMessage({ type: 'initError', message: String(error) })
      );
      return;
    }
    chain = chain.then(async () => {
      try {
        if (!synthesize) throw new Error('not ready');
        const { samples, sampleRate } = await synthesize(message.text);
        // wasm のメモリを指していても渡せるように、コピーしてから転送する
        const copy = new Float32Array(samples);
        scope.postMessage({ type: 'result', id: message.id, samples: copy, sampleRate }, [
          copy.buffer,
        ]);
      } catch (error) {
        scope.postMessage({ type: 'synthError', id: message.id, message: String(error) });
      }
    });
  };
}
