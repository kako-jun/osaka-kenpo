// 合成 Worker とメインスレッドの間のメッセージ。
export interface SynthesizedAudio {
  samples: Float32Array;
  sampleRate: number;
}

export type ToWorker =
  | { type: 'init'; files: Record<string, ArrayBuffer> }
  | { type: 'synth'; id: number; text: string };

export type FromWorker =
  | { type: 'ready' }
  | { type: 'initError'; message: string }
  | ({ type: 'result'; id: number } & SynthesizedAudio)
  | { type: 'synthError'; id: number; message: string };
