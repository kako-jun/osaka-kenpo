// 内蔵の声の資産一覧(#689)。アプリにビルド時に固定で持たせ、資産とアプリの組を食い違わせない。
// 資産は版(/v1/ など)付きの不変 URL に置く。中身を差し替えるときは path の版を上げて、サイズと SHA-256 を直す。
// female は姉妹アプリ Esuna と同じ配信物を指す。male は chibi-tts(yamato)と chibi-yomi の公開ファイル。

export const DEFAULT_VOICE_BASE_URL = 'https://voice.llll-ll.com';

/** 開発・検証ではローカルの静的サーバーに差し替えられる(ビルド時に埋め込む) */
export const VOICE_BASE_URL = (
  process.env.NEXT_PUBLIC_VOICE_BASE_URL || DEFAULT_VOICE_BASE_URL
).replace(/\/+$/, '');

export type BuiltinVoiceId = 'female' | 'male';

export interface VoiceAsset {
  path: string;
  bytes: number;
  sha256: string;
  contentType: string;
}

export interface SynthParams {
  lengthScale: number;
  noiseScale: number;
  noiseW: number;
  playbackRate: number;
}

export const SYNTH_PARAMS: Record<BuiltinVoiceId, SynthParams> = {
  female: { lengthScale: 1.2473, noiseScale: 0.2, noiseW: 0.3, playbackRate: 0.8909 },
  // chibi-tts は既定値で合成する(lengthScale などは使わない)
  male: { lengthScale: 1, noiseScale: 0, noiseW: 0, playbackRate: 1 },
};

/** 文の間・段落の間に足す無音(ms)。合成音の前後は削らない */
export const SENTENCE_PAUSE_MS = 500;
export const PARAGRAPH_PAUSE_MS = 750;

export const VOICE_ASSETS: Record<BuiltinVoiceId, VoiceAsset[]> = {
  female: [
    {
      path: 'engine/v1/ort-wasm-simd-threaded.mjs',
      bytes: 20856,
      sha256: '30dd851d9c00622940500f71ddd2ff8820c5cb65270816080175b958705385a8',
      contentType: 'text/javascript',
    },
    {
      path: 'engine/v1/ort-wasm-simd-threaded.wasm',
      bytes: 11210254,
      sha256: '71aef04959c5c1b6de461b6538e2058e306610034a85aad2742d0c7fd4533fe4',
      contentType: 'application/wasm',
    },
    {
      path: 'engine/v1/piper_plus_wasm_bg.wasm',
      bytes: 60130163,
      sha256: 'd9454973ccd4e8e3ffe69faad4b4aa04331c94e8e0f6541904fd5e9d914494e6',
      contentType: 'application/wasm',
    },
    {
      path: 'voices/tsukuyomi-chan/v1/model.onnx',
      bytes: 39652717,
      sha256: '5289e9b6eaf21080803b7fe1c4dc85b5491d4c216121207a41df18dd5f68e5d7',
      contentType: 'application/octet-stream',
    },
    {
      path: 'voices/tsukuyomi-chan/v1/model.onnx.json',
      bytes: 2549,
      sha256: 'f943749e2995a8e75ff9d2f8daff1e5b701b3ef1a4c0f3dbe7bd51880b70b858',
      contentType: 'application/json',
    },
  ],
  male: [
    {
      path: 'voices/yamato/v1/chibi-tts-int4.gguf',
      bytes: 3100096,
      sha256: '1679d028b8a70e3fe5838b1b96be94ec3f97dd375dfd7122b038b9cdd1004fe2',
      contentType: 'application/octet-stream',
    },
    {
      path: 'voices/yamato/v1/chibi-yomi-int4.gguf',
      bytes: 6764960,
      sha256: 'a3257c28c7c8666c9918bcd59e9865098d94382af58bb515198816bade85a873',
      contentType: 'application/octet-stream',
    },
    {
      path: 'voices/yamato/v1/words.tsv',
      bytes: 193974,
      sha256: '81fe65501b38d1428b8b23b721163d4cd80a2add9789f30fa1b66f799c0e5c3e',
      contentType: 'text/tab-separated-values',
    },
    {
      path: 'voices/yamato/v1/LICENSE.txt',
      bytes: 11341,
      sha256: '36dbd4235ba07efde1f88e70f553403b04a0d964892d21afbcdb28f41bcd3bd8',
      contentType: 'text/plain',
    },
  ],
};

export const totalBytes = (assets: VoiceAsset[]): number =>
  assets.reduce((sum, asset) => sum + asset.bytes, 0);

/** 画面に出すサイズ(MB = 100万バイト) */
export const sizeLabel = (id: BuiltinVoiceId): string =>
  `約${Math.round(totalBytes(VOICE_ASSETS[id]) / 1e6)}MB`;
