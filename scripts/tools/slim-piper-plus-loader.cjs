/**
 * piper-plus のうち、ビルドの出力に入れないものを外す webpack ローダー。
 * - 辞書入りの音素化 WASM(60MB)は端末内のキャッシュから渡す(Cloudflare Pages の上限は1ファイル25MiB)
 * - 中国語・英語の辞書は日本語専用では使わない
 * 置換の対象が見つからないときはビルドを失敗させる(piper-plus の更新で黙って取り込まないため)。
 */
const REJECT = 'Promise.reject(new Error("日本語専用の構成では、この辞書を含めません"))';

/** [対象のファイルの末尾, 置換の元, 置換後] */
const TARGETS = [
  [
    '/piper-plus/dist/rust-wasm/piper_plus_wasm.js',
    "new URL('piper_plus_wasm_bg.wasm', import.meta.url)",
    'undefined',
  ],
  [
    '/piper-plus/src/phonemizer/rust-wasm-adapter.js',
    'new URL("../../assets/", import.meta.url).href',
    '""',
  ],
  [
    '/@piper-plus/g2p/src/zh/pinyin-dict.js',
    /import\("\.\.\/\.\.\/data\/(?:pinyin_single|pinyin_phrases)\.json", \{ with: \{ type: "json" \} \}\)/g,
    REJECT,
  ],
  [
    '/@piper-plus/g2p/src/en/cmudict.js',
    /import\("\.\.\/\.\.\/data\/cmudict_data\.json", \{ with: \{ type: "json" \} \}\)/g,
    REJECT,
  ],
];

function transformPiperPlus(code, id) {
  const file = id.split('?')[0].replace(/\\/g, '/');
  let out = code;
  for (const [suffix, from, to] of TARGETS) {
    if (!file.endsWith(suffix)) continue;
    const next = out.replace(from, to);
    if (next === out) {
      throw new Error(`slim-piper-plus: ${suffix} に置換の対象が見つかりません`);
    }
    out = next;
  }
  return out;
}

module.exports = function slimPiperPlusLoader(code) {
  return transformPiperPlus(code, this.resourcePath);
};
module.exports.transformPiperPlus = transformPiperPlus;
module.exports.TARGETS = TARGETS;
