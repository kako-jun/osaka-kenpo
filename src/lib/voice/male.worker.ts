// 男声(chibi-tts の yamato)。WASM SIMD だけで動き、資産は端末内のキャッシュから受け取る。
import { load as loadTts } from 'chibi-runtime/tts';
import { load as loadYomi } from 'chibi-runtime/yomi';
import { hostEngine } from './worker-host';

hostEngine(async (files) => {
  const reader = await loadYomi(new Uint8Array(files['chibi-yomi-int4.gguf']), {
    words: new TextDecoder().decode(files['words.tsv']),
  });
  const speaker = await loadTts(new Uint8Array(files['chibi-tts-int4.gguf']), { reader });
  return (text) => {
    // 読める音が無い片(記号だけなど)は、無音として飛ばす
    if (speaker.utterances(text).length === 0) {
      return { samples: new Float32Array(0), sampleRate: speaker.sampleRate };
    }
    const { audio, sampleRate } = speaker.speak(text, { voice: 'yamato' });
    return { samples: audio, sampleRate };
  };
});
