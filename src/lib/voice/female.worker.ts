// 女声(piper-plus つくよみちゃん)。onnxruntime-web は WASM CPU の単スレッド。
// 資産(ONNX Runtime・辞書入りの音素化 WASM・モデル)は端末内のキャッシュから受け取る。
import * as ort from 'onnxruntime-web/wasm';
import { PiperPlus } from 'piper-plus';
import * as g2pModule from 'piper-plus/wasm/multilingual';
import { SYNTH_PARAMS } from './manifest';
import { withLocalFetch } from './local-fetch';
import { hostEngine } from './worker-host';

const MODEL_URL = 'https://voice.invalid/model.onnx';

hostEngine(async (files) => {
  const blobUrl = (name: string, type: string) =>
    URL.createObjectURL(new Blob([files[name]], { type }));
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  ort.env.wasm.wasmPaths = {
    mjs: blobUrl('ort-wasm-simd-threaded.mjs', 'text/javascript'),
    wasm: blobUrl('ort-wasm-simd-threaded.wasm', 'application/wasm'),
  };
  const local = new Map<string, ArrayBuffer>([
    [MODEL_URL, files['model.onnx']],
    [`${MODEL_URL}.json`, files['model.onnx.json']],
  ]);

  const tts = await withLocalFetch(local, () =>
    PiperPlus.initialize({
      model: MODEL_URL,
      ort,
      showModelNotice: false,
      // 中国語の辞書は読まない(日本語専用)
      wasmLoader: async () => {
        await g2pModule.default({
          module_or_path: new Response(files['piper_plus_wasm_bg.wasm'], {
            headers: { 'content-type': 'application/wasm' },
          }),
        });
        class JapaneseOnly extends g2pModule.WasmPhonemizer {
          constructor(config: string) {
            super(config);
            Object.defineProperty(this, 'setChineseDictionary', { value: undefined });
          }
        }
        return { ...g2pModule, WasmPhonemizer: JapaneseOnly, default: g2pModule.default };
      },
    } as never)
  );

  const { lengthScale, noiseScale, noiseW } = SYNTH_PARAMS.female;
  return async (text) => {
    const result = await tts.synthesize(text, {
      language: 'ja',
      lengthScale,
      noiseScale,
      noiseW,
    });
    return { samples: result.samples, sampleRate: result.sampleRate };
  };
});
