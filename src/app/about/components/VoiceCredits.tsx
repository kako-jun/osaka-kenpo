import { ContentSection } from '@/app/components/ContentSection';

const PROHIBITIONS = [
  '人を批判・攻撃すること。（「批判・攻撃」の定義は、つくよみちゃんキャラクターライセンス https://tyc.rei-yumesaki.net/about/terms/#condition3 に準じます）',
  '特定の政治的立場・宗教・思想への賛同または反対を呼びかけること。',
  '刺激の強い表現をゾーニングなしで公開すること。',
  '他者に対して二次利用を許可する形で公開すること。（出力した音声を素材として配布・販売する、出力した音声を用いて新たな音声合成ソフト類を作り他者に使用させるなど、つくよみちゃん（CV.夢前黎）の声質を他者が利用できるようにする行為全般を含みます）',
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
        下の枠の中は、公式の決まりの文をそのまま載せるで。一字も変えんと載せたいから、ここだけちょっとかたい言い方なんや。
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
        </p>
        <p className="mt-3">
          おおさかけんぽう:つくよみちゃん
          <br />
          Piper Plus:つくよみちゃん
        </p>
        <p className="mt-3">
          つくよみちゃんの声質を使用する場合は、出力した音声を次の目的で使用することを禁止します。
        </p>
        <ul className="mt-2 list-disc break-words pl-5 text-sm">
          {PROHIBITIONS.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
      <p className="mt-3 text-sm">
        やさしくまとめるとな、つくよみちゃんの声質で出した音声は、人を批判・攻撃すること、特定の政治的立場・宗教・思想への賛成や反対を呼びかけること、刺激の強い表現をゾーニングなしで公開すること、ほかの人の二次利用を許可する形で公開することには、使ったらあかんのやで。これはまとめやから、上の決まりの文の代わりにはならへんよ。ちゃんと上の文も読んでな。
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
        ライセンスはここで読めるで。
        <br />
        <Link href="/licenses/voice-third-party.txt">エンジン・辞書・ライブラリのライセンス</Link>・
        <Link href="/licenses/onnxruntime-licenses.txt">ONNX Runtime のライセンス</Link>
      </p>
      <p className="mt-3 text-sm">
        それとな、内蔵の声のモデル本体や音声データを、端末内のデータや配信元から抽出して再利用すること、他のソフトウェアに流用することは、禁止してるで。したらあかんよ。
      </p>
    </ContentSection>
  );
}
