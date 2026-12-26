# 汎用ツール

このディレクトリには、プロジェクト全体で再利用可能な汎用スクリプトが含まれています。

## データ取得系

### fetch-egov-law.js

e-Gov法令検索APIから日本の法律を取得する汎用ツール。

**使い方:**

```bash
node scripts/tools/fetch-egov-law.js <law_name> <law_id>

# 例: 民法を取得
node scripts/tools/fetch-egov-law.js minpou 129AC0000000089
```

**機能:**

- e-Gov APIから法令XMLを取得
- 条文をパースしてYAML形式で保存
- 枝番条文（132-2等）を正しく処理
- law_metadata.yamlを自動生成

**重要度**: ★★★★★

### fetch-china-constitution.js

中国憲法を取得（公式サイトからのスクレイピング）。

**重要度**: ★★★☆☆

### fetch-german-basic-law.js

ドイツ基本法を取得（公式サイトからのスクレイピング）。

**重要度**: ★★★☆☆

### fetch-us-constitution.js

アメリカ憲法を取得（公式サイトからのスクレイピング）。

**重要度**: ★★★☆☆

### fetch-all-roppou.js

六法全体を一括取得するバッチスクリプト。

**使い方:**

```bash
node scripts/tools/fetch-all-roppou.js
```

**重要度**: ★★★★☆

## 品質チェック系

### phase-status.js

**翻訳フェーズ（Phase 1-4）の診断ツール**

ファイルシステムを走査して、法律ごとのフェーズ別条文数と残条文リストを表示。
メタデータファイルと `isDeleted` 条文は除外して正確にカウントする。
Phase は**累積**（Phase 2=originalText+commentary、Phase 3=+osakaText、Phase 4=+commentaryOsaka が全て揃った条だけ）。途中の欄が抜けている条（例: commentaryOsaka はあるが commentary が無い）は到達した累積フェーズに数え、「欠落あり」として別枠で件数と条名を出し、全体を「完了」と判定しない。

**使い方:**

```bash
node scripts/tools/phase-status.js              # 全法律のサマリ
node scripts/tools/phase-status.js keihou       # 法律slugで指定
node scripts/tools/phase-status.js jp/keihou    # category/law 形式
```

**出力:**

- 有効条文数・削除条文数
- Phase 1-4 それぞれの条文数と、欠落あり（途中の欄が抜けた条）の件数・条名
- commentary / osakaText / commentaryOsaka の残条文リスト（法律指定時）

**重要度**: ★★★★★（フェーズ診断の正本）

### check-all-laws-real-status.py

**全法律の実際の進捗状況をチェック**

ファイルシステムを走査して、各法律の実際の完成度を確認。

**使い方:**

```bash
uv run --with pyyaml python3 scripts/tools/check-all-laws-real-status.py
```

**出力:**

- Phase 1（原文）の完成率
- Phase 3（大阪弁訳）の完成率
- Phase 4（大阪弁解説）の完成率
- カテゴリ別サマリー

**重要度**: ★★★★★（進捗確認の唯一の真実の源）

### check-completeness.mjs

日本法8法律（憲法・民法・刑法・商法・会社法・民事訴訟法・刑事訴訟法・AI推進法）の「抜け」を、e-Gov 法令API v2 の現行条文を分母にして検出する。旧 `check-subdivided-articles-all-laws.js`（廃止済みの旧API・失敗しても0件表示）の後継。

検査内容:

- a. 公式の本則の全条（枝番・『第◯条から第◯条まで　削除』の範囲を1条ずつに展開）が `src/data/laws/jp/<law>/<条>.yaml` にあるか（削除条は `isDeleted: true` のファイルとして）。公式に無い余分なファイルも検出（ただし公式に条ごと無くても `isDeleted: true` の削除記録は「削除済み記録（許容）」として別枠で数え、失敗にしない。例: 刑事訴訟法 99-2）
- b. 現行条の `originalText` が公式本文と一致するか（空白・全角半角・字体の揺れは正規化、項の分け方は無視して連結で比較。号を含めない・項番号を含める流儀は許容）
- c. 現行条の4欄（originalText・commentary・osakaText・commentaryOsaka）が埋まっているか
- d. 附則: 既存の `suppl-*` が公式の附則のどれかと本文一致するか。公式にあってリポに無い附則は「未収録」として別枠で件数を出す（失敗にはしない）。e-Gov の抄録で項が省かれた附則は、同じ条番号の単位に限り、公式に載っている項がリポの本文に含まれていれば一致とする（省かれた項は検査できないので、制定法律と目で照合する）

**使い方:**

```bash
node scripts/tools/check-completeness.mjs                # 8法律すべて
node scripts/tools/check-completeness.mjs --law minpou   # 1法律だけ（slug）
node scripts/tools/check-completeness.mjs --json         # 機械可読
node scripts/tools/check-completeness.mjs --refresh      # キャッシュを捨てて再取得
node scripts/tools/check-completeness.mjs --limit 0      # 一覧を省略せず全件表示
```

**終了コード:** 0=問題なし／1=欠落・余分・本文の差分・削除状態の不一致・空き欄のいずれかあり／2=e-Gov の取得に失敗（失敗した法律名と原因を出す。0件扱いにはしない）

**環境変数:** 外部通信（`https://laws.e-gov.go.jp/api/2/`）が要る。証明書エラー（`SELF_SIGNED_CERT_IN_CHAIN` 等）になる環境では、追加のCA証明書バンドルのパスを `NODE_EXTRA_CA_CERTS` に指定する（PC固有のパスなのでスクリプトには書かない）。例: `NODE_EXTRA_CA_CERTS=/path/to/ca-bundle.pem node scripts/tools/check-completeness.mjs`

取得結果は `.cache/egov/<法令ID>.json` にキャッシュされる（`.gitignore` 済み。法改正を反映したいときは `--refresh`）。純関数は `completeness-lib.mjs`、テストは `completeness-lib.test.js`。

**重要度**: ★★★★★（条の抜けを検出する唯一の真実の源）

### check-commentary-quality.cjs

大阪弁解説の品質をチェック（商人表現、例え話不足等）。

**使い方:**

```bash
node scripts/tools/check-commentary-quality.cjs
```

**出力:**

- 商人表現が強い条文リスト
- 例え話が不足している条文リスト
- 短すぎる解説のリスト
- quality-check-report.json（詳細レポート）

**重要度**: ★★★★☆

## ユーティリティ系

### clean-law-titles.js

条文タイトルから不要なカッコ書きを削除。

**使い方:**

```bash
node scripts/tools/clean-law-titles.js <country> <law_name>

# 例: 民法のタイトルをクリーンアップ
node scripts/tools/clean-law-titles.js jp minpou
```

**重要度**: ★★★★☆

### restore-osaka-by-content.js

内容ベースのマッチングで大阪弁訳を復元。

**使い方:**

```bash
node scripts/tools/restore-osaka-by-content.js <law_name>

# 例: 民事訴訟法の大阪弁訳を復元
node scripts/tools/restore-osaka-by-content.js minji_soshou_hou
```

**機能:**

- 旧YAMLファイルから原文を抽出
- 新YAMLファイルの原文と完全一致でマッチング
- 大阪弁訳・解説を復元
- 復元率を出力

**重要度**: ★★★★★（データ再取得時の必須ツール）

## メンテナンス

これらのスクリプトは定期的に使用される汎用ツールです。
不要になったスクリプトは `scripts/archive/` に移動してください。

## 更新履歴

- 2025-11-21: ディレクトリ整理により tools/ に集約
