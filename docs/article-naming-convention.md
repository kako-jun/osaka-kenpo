# 条文番号命名規則

**更新日**: 2026-08-11

## 📋 概要

おおさかけんぽうプロジェクトでは、全8,704条文のファイル名・URL・Nostalgic IDを統一的な命名規則で管理しています。この規則は各国の公式法令サイトの表記に準拠しており、国際的な互換性とSEO最適化を両立しています。

---

## 🎯 統一命名規則

| 種類                   | 形式                                            | 例                   | URL例                                   | 根拠                                                                                     |
| ---------------------- | ----------------------------------------------- | -------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------- |
| **通常条文**           | `数字.yaml`                                     | `123.yaml`           | `/law/jp/minpou/123`                    | 全法律共通                                                                               |
| **日本枝番**           | `数字-数字.yaml`                                | `121-2.yaml`         | `/law/jp/minpou/121-2`                  | [e-Gov法令検索](https://elaws.e-gov.go.jp/)                                              |
| **前文**               | `preamble.yaml`                                 | `preamble.yaml`      | `/law/jp/constitution/preamble`         | preamble。全法律共通のファイル名（中国憲法の序言・独基本法の Präambel も同じ）           |
| **附則**               | `suppl-数字.yaml`                               | `suppl-1.yaml`       | `/law/jp/minpou/suppl-1`                | supplementary（略称）。制定時または改正法が不明な附則（既存212件）                       |
| **附則（改正法つき）** | `suppl-<元号略号><年>-<法律番号>-<条番号>.yaml` | `suppl-r6-33-1.yaml` | `/law/jp/minpou/suppl-r6-33-1`          | 令和6年法律第33号の附則第1条。新規の附則はこの形                                         |
| **米修正条項**         | `amend-数字.yaml`                               | `amend-1.yaml`       | `/law/world/us_constitution/amend-1`    | amendment（略称）                                                                        |
| **独アルファ条文**     | `数字英字.yaml`                                 | `12a.yaml`           | `/law/world/german_basic_law/12a`       | [gesetze-im-internet.de](https://www.gesetze-im-internet.de/gg/)                         |
| **条約付属規則**       | `kisoku-数字.yaml`                              | `kisoku-1.yaml`      | `/law/treaty/metre_convention/kisoku-1` | 規則（ローマ字表記。suppl/amendが英語略称のため対応する英訳語がなく例外的に採用）        |
| **条約経過規定**       | `keika-数字.yaml`                               | `keika-1.yaml`       | `/law/treaty/metre_convention/keika-1`  | 経過規定（ローマ字表記。suppl は他法律の実際の附則用のため、ラベル衝突を避けて独立採用） |

---

## 🌍 各国の公式表記との対応

### 1. 日本の枝番条文

**表記**: 第121条の2  
**e-Gov URL**: `art_121-2.html`  
**ファイル名**: `121-2.yaml`  
**意味**: 第121条の追加条文（枝番）

**例**:

- 民法第121条の2 → `src/data/laws/jp/minpou/121-2.yaml`
- 会社法第102条の2 → `src/data/laws/jp/kaisya_hou/102-2.yaml`

---

### 2. 日本の附則

**表記**: 附則第1条  
**旧形式**: `suppl_1.yaml`（アンダースコア）  
**新形式**: `suppl-1.yaml`（ハイフン）★統一済  
**意味**: supplementary provisions（補足規定）の略称

**統一理由**:

- URLではハイフンが推奨（SEO最適化）
- アンダースコアはリンク下線と重なり視認性が低い
- 枝番条文の `-` と区切り文字を統一

**例**:

- 民法附則第1条 → `src/data/laws/jp/minpou/suppl-1.yaml`
- 刑法附則第20条 → `src/data/laws/jp/keihou/suppl-20.yaml`

---

### 2-2. 日本の附則（改正法つき）の新形式

改正法ごとに附則の条番号が重なる（民法の令和6年法律第33号第1条と平成29年法律第44号第1条はどちらも「第1条」）ため、新規の附則は改正法を名前に含める。

**形式**: `suppl-<元号略号><年>-<法律番号>-<条番号>`（附則の条の枝番がある場合は末尾に `-<枝番>`）。

**条番号を持たない附則**（「附則」の本文だけで第N条がないもの）は条番号を付けず `suppl-<元号略号><年>-<法律番号>` とする（例: 昭和13年法律第72号の附則 → `suppl-s13-72`、表示: 附則（昭和13年法律第72号））。存在しない「第1条」を表示しないため、条番号 `1` で代用しない。

| 元号 | 略号 |
| ---- | ---- |
| 明治 | `m`  |
| 大正 | `t`  |
| 昭和 | `s`  |
| 平成 | `h`  |
| 令和 | `r`  |

**例**:

- 令和6年法律第33号の附則第1条 → `suppl-r6-33-1.yaml`（表示: 附則（令和6年法律第33号）第1条）
- 平成29年法律第44号の附則第1条 → `suppl-h29-44-1.yaml`（表示: 附則（平成29年法律第44号）第1条）
- 附則第1条の2 → `suppl-r6-33-1-2.yaml`（表示: 附則（令和6年法律第33号）第1条の2）

**規則**:

- 制定時の附則は、その法律自身の公布年・法律番号を使う（刑事訴訟法 → `suppl-s23-131-<条番号>`、民事訴訟法 → `suppl-h8-109-<条番号>`）。条番号がない制定時の附則は、条番号を付けず `suppl-s23-131` のようにする
- 既存の `suppl-N`（日本法212件）は**改名しない**（URL・Nostalgic ID が変わるため）。新規の附則だけが新形式
- 一覧では `suppl-N` と新形式を同じ「附則」区分に入れる。並びは `suppl-N`（番号順）→ 新形式（改正法の公布年の古い順 → 法律番号 → 条番号 → 枝番）
- 表示名・並びは **ファイル名（article）だけから決まる**ので、YAML に改正法用の欄は不要
- 条番号なしの附則は、同じ法律の同じ年の `…-1` より前に並ぶ（並びのキーでは条番号 0 として扱う）
- YAML の `isSuppl: true` を付ける（従来の附則と同じ）
- 番号の範囲: 元号の年は1〜99、法律番号・条番号は1〜9999（条番号なしは省略可）、枝番は1〜999（範囲外は新形式として扱われない）
- `amend-N` との位置関係: 同じ法律に amend と新形式の附則は共存しない前提。並びのキーは新形式のほうが amend より後ろになる

---

### 2-3. 前文

**ファイル名**: `preamble.yaml`（全法律共通。日本国憲法の前文も、中国憲法の序言も、ドイツ基本法の Präambel も同じ）

- 並びは**その法律の先頭**（第1条より前）。章構成がある法律でも、章に入れず章の前に単独で出る
- **表示名は YAML の `title`** に、その法律の公式の呼び名を書く（日本国憲法=前文、中国憲法=序言、ドイツ基本法=前文（原語 Präambel）、米国憲法=前文、国連憲章=前文）。`title` が空なら「前文」と表示する
- 一覧・条文ページ・前後ナビ・メタデータでは、条番号の位置に `title`（公式の呼び名）が出て、見出しの重複はしない。`title` を持たない箇所は「前文」と表示する
- URL は `/law/<カテゴリ>/<法律>/preamble`、Nostalgic ID は `osaka-kenpo-<カテゴリ>-<法律>-preamble`

**通常の条の `title` が条番号だけのとき**（「第109条」「第一百条」「Art 1」「Article. I.」等、表示名と同じ意味）は、画面では重ねて出さない。「第1条 誣告の罪」のように表示名が先頭に付く場合は残り（誣告の罪）だけを出す。条番号と同じ番号の独自の呼び方（「規則1」「第1決議」「第1令」「D. 1」）で始まる場合は、それを「第1条」の代わりの表示名にし、残りだけを見出しに出す。判定は `src/lib/utils.ts` の `getArticleLabel` と `getDisplayTitle`（YAML は変えない）。

オリンピック憲章の付属細則（`kisoku-N.yaml` の `title` が「規則N　付属細則」）は、本則の「規則N」と区別するため「規則N付属細則」「規則7～14付属細則」を表示名にする。

**本則の外の部分**（条約の前文・署名・附属書・付表・交換公文、ハンムラビ法典の断片・結文）は `suppl-N.yaml` に収めるが、国内法の附則ではないので「附則第N条」と呼ばない。`title` が次の形なら、その名前を表示名にする（残りがあれば見出し）。

| `title`                                           | 表示名                  | 見出し       | 区分の種類 |
| ------------------------------------------------- | ----------------------- | ------------ | ---------- |
| `前文`                                            | 前文                    | なし         | 前文       |
| `署名`／`条約の署名`                              | title のまま            | なし         | 署名       |
| `附属書I 高度回遊性の種`／`附属書II 第1条 見出し` | 附属書I／附属書II 第1条 | 残りの見出し | 附属書     |
| `付表`                                            | 付表                    | なし         | 付表       |
| `交換公文（合衆国側書簡）`                        | title のまま            | なし         | 交換公文   |
| `断片X ナツメヤシでの返済`                        | 断片X                   | 残りの見出し | 断片       |
| `結文`                                            | 結文                    | なし         | 結文       |

一覧ページの区分見出しとページングのボタンは、区分の全件が上の形なら、含まれる種類を「前文・署名・附属書・付表・交換公文・断片・結文」の順で並べる（国連海洋法条約は「前文・署名・附属書」、シカゴ条約は「前文・署名」、日米犯罪人引渡条約は「前文・署名・付表・交換公文」、ハンムラビ法典は「断片・結文」）。1件でも当てはまらなければ「附則」。判定は `src/lib/utils.ts` の `splitTreatyPart`・`getSupplementarySectionLabel`。URL・ファイル名（`suppl-N`）・並び順は変わらない。

**例**:

- 日本国憲法の前文 → `src/data/laws/jp/constitution/preamble.yaml`
- 中華人民共和国憲法の序言 → `src/data/laws/world/china_constitution/preamble.yaml`（`title: 序言`）

---

### 3. アメリカ憲法の修正条項

**表記**: Amendment I（修正第1条）  
**公式URL**: 通常 `amendment-1` 形式  
**旧形式**: `amendment_1.yaml`（アンダースコア、フルスペル）  
**新形式**: `amend-1.yaml`（ハイフン、略称）★統一済

**統一理由**:

- amendmentは9文字と長いため、5文字の略称に統一
- 国際的に通用する一般的略称
- 他の条文種別（suppl, amend）と長さを揃える

**例**:

- 修正第1条（言論の自由） → `src/data/laws/world/us_constitution/amend-1.yaml`
- 修正第14条（適正手続） → `src/data/laws/world/us_constitution/amend-14.yaml`

---

### 4. ドイツ基本法のアルファベット条文

**表記**: Art 12a（第12a条）  
**公式URL**: [art_12a.html](https://www.gesetze-im-internet.de/gg/art_12a.html)  
**旧形式**: `sub_12a.yaml`（`sub-`接頭辞付き）  
**新形式**: `12a.yaml`（接頭辞なし）★重要修正

**重要な発見**:
ドイツ基本法の「Art 12a」は「12条の副条項a」ではなく、**「第12a条」という独立した条文番号**です。

**公式確認**:

```
Art 12   (第12条 - 職業選択の自由)
Art 12a  (第12a条 - 兵役義務) ← 独立した条文番号
Art 13   (第13条 - 住居の不可侵)
```

**統一理由**:

- ドイツ公式サイトが `art_12a.html` と表記
- `sub-` 接頭辞は不要（独立した条文番号であるため）
- 日本の枝番（`121-2`）と同様、数字+記号の形式

**例**:

- 第12a条（兵役義務） → `src/data/laws/world/german_basic_law/12a.yaml`
- 第16a条（政治亡命権） → `src/data/laws/world/german_basic_law/16a.yaml`
- 第115a条（防衛事態） → `src/data/laws/world/german_basic_law/115a.yaml`

---

### 5. 条約の付属規則（メートル条約）

**表記**: 規則第1条（条約本文とは別立ての Règlement annexé）  
**ファイル名**: `kisoku-1.yaml`  
**意味**: 条約本文（14条）に付属する規則（22条）

**背景**:
メートル条約は「条約本文14条＋付属規則22条＋経過規定6条」の3部構成（全42条）。
本文は通常条文（`数字.yaml`）を使うが、「付属規則」に対応する定訳の英語略称が無いため、
日本語のローマ字表記 `kisoku-` を採用した（例外的な命名）。

経過規定については、当初は既存の附則パターン（`suppl-数字.yaml`、他法律の実際の附則で
使われる汎用の仕組み）を流用していた。しかしこれは一覧ページで本文・付属規則・経過規定が
セクション区切りなく混在して表示される、かつ `law_metadata.yaml` の description が
「経過規定」と呼んでいるものが画面上は汎用の「附則」ラベルで表示されるというUI上の
ラベル衝突を引き起こした。そのため経過規定にも `kisoku-` と同じ例外パターンを適用し、
汎用 `suppl-`（他法律の実際の附則専用）から独立させた `keika-` を採用した。

**例**:

- メートル条約 規則第1条 → `src/data/laws/treaty/metre_convention/kisoku-1.yaml`
- メートル条約 規則第22条 → `src/data/laws/treaty/metre_convention/kisoku-22.yaml`
- メートル条約 経過規定第1条 → `src/data/laws/treaty/metre_convention/keika-1.yaml`

**条文順序**: 本文（1〜14）→ 規則（kisoku-1〜kisoku-22）→ 経過規定（keika-1〜keika-6）

---

## 🔄 統一作業の履歴

### 第1回統一（2026-02-09）: ハイブリッド統一

**対象**: 293件

- `fusoku_1` → `suppl-1`（AI基本法 2件）
- `suppl_1` → `suppl-1`（六法 210件）
- `amendment_1` → `amend-1`（アメリカ憲法 27件）
- `sub_12a` → `sub-12a`（ドイツ基本法 54件）← 一旦この形に

### 第2回統一（2026-02-09）: ドイツ公式表記に準拠

**対象**: 54件

- `sub-12a` → `12a`（ドイツ基本法 54件）★重要修正

**根拠**: [gesetze-im-internet.de](https://www.gesetze-im-internet.de/gg/) の公式URL確認により、`sub-` 接頭辞が不要と判明。

**合計**: 347件のファイルをリネーム

---

## 🎨 命名原則

### 1. 公式ソース準拠

各国の法令公式サイトの表記を最優先します。

| 国       | 公式サイト             | 参照                                |
| -------- | ---------------------- | ----------------------------------- |
| 日本     | e-Gov法令検索          | https://elaws.e-gov.go.jp/          |
| アメリカ | National Archives      | https://www.archives.gov/           |
| ドイツ   | gesetze-im-internet.de | https://www.gesetze-im-internet.de/ |

### 2. 区切り文字統一

**ハイフン（`-`）のみ使用**

- ✅ `suppl-1.yaml`
- ✅ `amend-1.yaml`
- ✅ `121-2.yaml`
- ❌ `suppl_1.yaml`（旧形式、非推奨）

**理由**:

- URLではハイフンが推奨（[RFC 3986](https://www.rfc-editor.org/rfc/rfc3986)）
- SEO: Googleはハイフンを単語区切りと認識
- 視認性: リンク下線と重ならない

### 3. 略称の一貫性

| 種類     | フルスペル                   | 略称         | 文字数 |
| -------- | ---------------------------- | ------------ | ------ |
| 附則     | supplementary                | suppl        | 5文字  |
| 前文     | preamble                     | （略さない） | 8文字  |
| 修正     | amendment                    | amend        | 5文字  |
| 副条項   | sub-article                  | （なし）     | -      |
| 付属規則 | 規則（対応する英語略称なし） | kisoku       | 6文字  |

**統一理由**: 3-5文字の略称で短く、意味も推測可能（`kisoku` のみ対応する定訳の英語略称が無いためローマ字表記の例外）

---

## 🔗 Nostalgic ID生成規則

全条文のNostalgic ID（ええやんカウント用）は以下の形式で生成されます。

### ID形式

```
osaka-kenpo-{category}-{law}-{article}
```

### 実例

| 条文                             | Nostalgic ID                                   |
| -------------------------------- | ---------------------------------------------- |
| 民法第123条                      | `osaka-kenpo-jp-minpou-123`                    |
| 民法第121条の2                   | `osaka-kenpo-jp-minpou-121-2`                  |
| 民法附則第1条                    | `osaka-kenpo-jp-minpou-suppl-1`                |
| 民法 令和6年法律第33号 附則第1条 | `osaka-kenpo-jp-minpou-suppl-r6-33-1`          |
| 憲法の前文                       | `osaka-kenpo-jp-constitution-preamble`         |
| 米修正第1条                      | `osaka-kenpo-world-us_constitution-amend-1`    |
| 独第12a条                        | `osaka-kenpo-world-german_basic_law-12a`       |
| メートル条約 規則第1条           | `osaka-kenpo-treaty-metre_convention-kisoku-1` |

### 生成スクリプト

```bash
python3 scripts/tools/generate-nostalgic-batch.py
```

**出力**:

- `nostalgic-batch-ids.json` - 8,704件のID（JSON配列）
- `nostalgic-batch-ids.txt` - 8,704件のID（1行1ID）

---

## 📚 関連ドキュメント

- **[CLAUDE.md](../CLAUDE.md)** - プロジェクト全体概要
- **[law-addition-guide.md](../.claude/guides/law-addition-guide.md)** - 新法律追加手順
- **[translation-style-guide.md](../.claude/guides/translation-style-guide.md)** - 翻訳スタイルガイド

---

## 🛠️ 開発者向け情報

### ファイル構造

```
src/data/laws/
├── jp/                  # 日本現行法
│   ├── minpou/
│   │   ├── 1.yaml       # 通常条文
│   │   ├── 121-2.yaml   # 枝番条文
│   │   └── suppl-1.yaml # 附則
│   └── ...
├── world/               # 外国現行法
│   ├── us_constitution/
│   │   ├── 1.yaml
│   │   └── amend-1.yaml # 修正条項
│   └── german_basic_law/
│       ├── 12.yaml
│       └── 12a.yaml     # アルファ条文
├── treaty/              # 国際条約
│   └── metre_convention/
│       ├── 1.yaml        # 条約本文
│       ├── kisoku-1.yaml # 付属規則
│       └── keika-1.yaml  # 経過規定
└── ...
```

### コード内での処理

**utils.ts** - 条文番号のフォーマット処理:

```typescript
export function formatArticleNumber(article: number | string): string {
  if (typeof article === 'number') return `第${article}条`;
  const s = String(article);
  // 前文（preamble）→「前文」。表示名の本体は YAML の title（getArticleLabel）
  // 改正法つき附則（suppl-r6-33-1）→「附則（令和6年法律第33号）第1条」（parseAmendingSupplementary）
  // 附則（従来形式: suppl-N）
  const supplMatch = s.match(/^suppl-(.+)$/);
  if (supplMatch) return `附則第${supplMatch[1]}条`;
  // 修正条項（正規形式: amend-N のみ）
  const amendMatch = s.match(/^amend-(.+)$/);
  if (amendMatch) return `修正第${amendMatch[1]}条`;
  // 条約付属規則（正規形式: kisoku-N のみ）
  const kisokuMatch = s.match(/^kisoku-(.+)$/);
  if (kisokuMatch) return `規則第${kisokuMatch[1]}条`;
  // 条約経過規定（正規形式: keika-N のみ）
  const keikaMatch = s.match(/^keika-(.+)$/);
  if (keikaMatch) return `経過規定第${keikaMatch[1]}条`;
  // 枝番（121-2 等）
  const branchMatch = s.match(/^(\d+)-(\d+)$/);
  if (branchMatch) return `第${branchMatch[1]}条の${branchMatch[2]}`;
  return `第${article}条`;
}
```

### 統一スクリプト

**実行済み**（再実行不要）:

```bash
# 第1回統一（ハイブリッド統一）
python3 scripts/tools/unify-article-naming-full.py --execute

# 第2回統一（ドイツ公式表記）
python3 scripts/tools/fix-german-articles.py --execute
```

---

## ✅ チェックリスト

新しい法律を追加する際の命名確認:

- [ ] 公式サイトのURL形式を確認
- [ ] 通常条文: `数字.yaml`／前文: `preamble.yaml`（`title` に公式の呼び名）／新規の附則: `suppl-<元号><年>-<法律番号>-<条番号>.yaml`
- [ ] 特殊条文: 該当する形式（枝番、附則、修正等）を確認
- [ ] 区切り文字: ハイフン（`-`）を使用
- [ ] ファイル名 = URL = Nostalgic ID の一貫性
- [ ] `formatArticleNumber()` 関数で正しく表示されることを確認

---

## 📞 質問・問題報告

この命名規則に関する質問や、新しい条文種別が発見された場合は、GitHubのIssueで報告してください。

**参考**: [law-addition-guide.md](../.claude/guides/law-addition-guide.md)
