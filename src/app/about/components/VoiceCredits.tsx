import { ContentSection } from '@/app/components/ContentSection';

const PROHIBITIONS = [
  '人を批判・攻撃すること。（「批判・攻撃」の定義は、つくよみちゃんキャラクターライセンス https://tyc.rei-yumesaki.net/about/terms/#condition3 に準じます）',
  '特定の政治的立場・宗教・思想への賛同または反対を呼びかけること。',
  '刺激の強い表現をゾーニングなしで公開すること。',
  '他者に対して二次利用を許可する形で公開すること。（出力した音声を素材として配布・販売する、出力した音声を用いて新たな音声合成ソフト類を作り他者に使用させるなど、つくよみちゃん（CV.夢前黎）の声質を他者が利用できるようにする行為全般を含みます）',
  'おおさかけんぽう本体の利用規約に違反すること。',
];

const linkClass = 'break-all underline';

const Link = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={linkClass}>
    {children}
  </a>
);

/** 読み上げの声のクレジット。つくよみちゃんの文面は公式のテンプレートの表記に合わせる */
export function VoiceCredits() {
  return (
    <ContentSection title="読み上げの声のクレジットやで">
      <p>
        下の枠の中は、公式のひな形に合わせた決まりの文やで。意味が変わったらあかんから、ここだけちょっとかたい言い方なんや。
      </p>
      <div className="mt-3 rounded-lg border border-gray-300 bg-gray-50 p-4">
        <p>
          本ソフトウェアの音声合成には、フリー素材キャラクター「つくよみちゃん」（© Rei
          Yumesaki）が無料公開している音声データを使用しています。
        </p>
        <p className="mt-3">
          <Link href="https://tyc.rei-yumesaki.net/material/corpus/">
            つくよみちゃんコーパス（CV.夢前黎）
          </Link>
          <br />
          <Link href="https://tyc.rei-yumesaki.net/material/corpus/">
            https://tyc.rei-yumesaki.net/material/corpus/
          </Link>
        </p>
        <h3 className="mt-4 font-bold">【禁止事項】</h3>
        <p className="mt-2">
          つくよみちゃんの声質を使用する場合は、出力した音声を次の目的で使用することを禁止します。
        </p>
        <ul className="mt-2 list-disc break-words pl-5 text-sm">
          {PROHIBITIONS.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <h3 className="mt-4 font-bold">【クレジット表記について】</h3>
        <p className="mt-2">ご利用の際には、次のようにクレジット表記をお願いいたします。</p>
        <p className="mt-3">おおさかけんぽう:つくよみちゃん</p>
        <p className="mt-3">
          音声だけでなく、つくよみちゃんのキャラクターデザインや商標をご利用になりたい場合は、つくよみちゃんキャラクターライセンスに従ってクレジット表記をお願いいたします。
          <br />
          <Link href="https://tyc.rei-yumesaki.net/about/terms/">
            https://tyc.rei-yumesaki.net/about/terms/
          </Link>
        </p>
        <h3 className="mt-4 font-bold">【商用利用について】</h3>
        <p className="mt-2">個人・法人問わず、商用利用に制限はありません。</p>
      </div>
      <p className="mt-3 text-sm">
        やさしくまとめるとな、つくよみちゃんの声質で出した音声は、人を批判・攻撃することや、特定の政治的立場・宗教・思想への賛成や反対を呼びかけることに使ったらあかんのやで。刺激の強い表現は、見ても大丈夫な人だけに届くように場所を分けんと公開したらあかんし、二次利用してええ形で公開するんもあかん（この声質をほかの人が使えるようにすること全部やで）。おおさかけんぽう本体の利用規約に違反するんもあかんよ。これはまとめやから、上の決まりの文の代わりにはならへん。ちゃんと上の文も読んでな。
      </p>
      <p className="mt-3">
        男声は <Link href="https://huggingface.co/simulacra-inc/chibi-tts">chibi-tts</Link>
        （yamato）・
        <Link href="https://huggingface.co/simulacra-inc/chibi-yomi">chibi-yomi</Link>・
        <Link href="https://github.com/simulacra-inc/chibi-runtime">chibi-runtime</Link>
        を使わせてもろてるで（
        <Link href="/licenses/chibi-tts-LICENSE.txt">Apache License 2.0</Link>）。
      </p>
      <p className="mt-3">
        読み上げエンジンのクレジットはこれやで。
        <br />
        Piper Plus:つくよみちゃん
      </p>
      <p className="mt-3">
        ライセンスはここで読めるで。
        <br />
        <Link href="/licenses/voice-third-party.txt">エンジン・辞書・ライブラリのライセンス</Link>・
        <Link href="/licenses/onnxruntime-licenses.txt">ONNX Runtime のライセンス</Link>
      </p>
      <h3 className="mt-4 font-bold">おおさかけんぽうの利用規約やで</h3>
      <p className="mt-2">
        この下の決まりと「使うときの注意やで」が、おおさかけんぽう本体の利用規約やで。
      </p>
      <p className="mt-3 text-sm">
        それとな、内蔵の声のモデル本体や音声データを、端末内のデータや配信元から抽出して再利用すること、他のソフトウェアに流用することは、禁止してるで。
      </p>
    </ContentSection>
  );
}
