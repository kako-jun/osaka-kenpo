#!/usr/bin/env node
/**
 * check-completeness.mjs — 日本法8法律の「抜け」を検出するチェック
 *
 * e-Gov 法令API v2 の現行条文を分母にして、リポの条ファイルと突き合わせる。
 *   a. 公式の本則の全条（枝番・『削除』範囲を1条ずつに展開）がリポにあるか／余分なファイルが無いか
 *      （公式に条ごと無くても、リポ側が isDeleted: true の記録は『削除済み記録（許容）』として別枠で数え、失敗にしない）
 *   b. 現行条の originalText が公式本文と一致するか
 *   c. 現行条の4欄（originalText・commentary・osakaText・commentaryOsaka）が埋まっているか
 *   d. 附則: 公式にあってリポに無いものを「未収録」として別枠で出す（失敗にはしない）
 *
 * 終了コード: 0=問題なし / 1=欠落・余分・差分・空き欄あり / 2=e-Gov の取得に失敗
 *
 * 使い方:
 *   node scripts/tools/check-completeness.mjs                 # 8法律すべて
 *   node scripts/tools/check-completeness.mjs --law minpou    # 1法律だけ
 *   node scripts/tools/check-completeness.mjs --json          # 機械可読の出力
 *   node scripts/tools/check-completeness.mjs --refresh       # キャッシュを捨てて再取得
 *   node scripts/tools/check-completeness.mjs --limit 0       # 一覧を省略せず全件出す
 *
 * 外部通信（e-Gov）が必要。社内プロキシ等で証明書エラーになる環境では、
 * 環境変数 NODE_EXTRA_CA_CERTS に追加のCA証明書バンドルのパスを指定する。
 * 取得結果は .cache/egov/ に保存される（.gitignore 済み）。
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import yaml from 'js-yaml';
import {
  collectMainArticles,
  collectSupplUnits,
  compareLaw,
  compareStems,
  failureCount,
} from './completeness-lib.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..', '..');
const LAWS_DIR = path.join(ROOT, 'src', 'data', 'laws', 'jp');
const CACHE_DIR = path.join(ROOT, '.cache', 'egov');
const API = 'https://laws.e-gov.go.jp/api/2/law_data';

const LAWS = [
  { slug: 'constitution', name: '憲法', lawId: '321CONSTITUTION' },
  { slug: 'minpou', name: '民法', lawId: '129AC0000000089' },
  { slug: 'keihou', name: '刑法', lawId: '140AC0000000045' },
  { slug: 'shouhou', name: '商法', lawId: '132AC0000000048' },
  { slug: 'kaisya_hou', name: '会社法', lawId: '417AC0000000086' },
  { slug: 'minji_soshou_hou', name: '民事訴訟法', lawId: '408AC0000000109' },
  { slug: 'keiji_soshou_hou', name: '刑事訴訟法', lawId: '323AC0000000131' },
  { slug: 'ai_suishin_hou', name: 'AI推進法', lawId: '507AC0000000053' },
];

const META = new Set([
  'law_metadata',
  'law-metadata',
  'chapters',
  'famous-articles',
  'famous_articles',
]);

function parseArgs(argv) {
  const opt = { law: null, json: false, refresh: false, limit: 30 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--law') opt.law = argv[++i];
    else if (a === '--json') opt.json = true;
    else if (a === '--refresh') opt.refresh = true;
    else if (a === '--limit') opt.limit = Number(argv[++i]);
    else if (a === '--help' || a === '-h') opt.help = true;
    else throw new Error(`不明な引数: ${a}`);
  }
  return opt;
}

async function fetchLaw(law, refresh) {
  const file = path.join(CACHE_DIR, `${law.lawId}.json`);
  if (!refresh && fs.existsSync(file)) {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  const url = `${API}/${law.lawId}?response_format=json`;
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(120000) });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      const json = await res.json();
      if (!json?.law_full_text) throw new Error('応答に law_full_text がありません');
      fs.mkdirSync(CACHE_DIR, { recursive: true });
      fs.writeFileSync(file, JSON.stringify(json));
      return json;
    } catch (e) {
      const cause = e.cause?.code || e.cause?.message;
      lastErr = new Error(`${e.message}${cause ? `（原因: ${cause}）` : ''}`);
      if (attempt < 3) await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
  throw lastErr;
}

function loadRepoFiles(slug) {
  const dir = path.join(LAWS_DIR, slug);
  const map = new Map();
  const parseErrors = [];
  for (const f of fs.readdirSync(dir)) {
    if (!f.endsWith('.yaml')) continue;
    const stem = f.replace(/\.yaml$/, '');
    if (META.has(stem)) continue;
    try {
      map.set(stem, yaml.load(fs.readFileSync(path.join(dir, f), 'utf8')) || {});
    } catch (e) {
      parseErrors.push(`${f}: ${e.message}`);
      map.set(stem, {});
    }
  }
  return { map, parseErrors };
}

function head(list, limit) {
  const arr = list.slice();
  if (!limit || arr.length <= limit) return arr.join(', ');
  return `${arr.slice(0, limit).join(', ')} ...（他${arr.length - limit}件。--limit 0 で全件）`;
}

function printLaw(law, r, limit) {
  console.log(`\n■ ${law.name}（jp/${law.slug}・${law.lawId}）`);
  console.log(
    `  公式の総数 ${r.officialCount}（うち削除 ${r.officialDeleted}）／リポの本則ファイル ${r.mainRepoCount}` +
      `／欠落 ${r.missing.length}／余分 ${r.extra.length}／削除済み記録（許容）${r.deletedRecords.length}件／本文の差分 ${r.textDiffs.length}／欄の空き ${r.emptyFields.length}条`
  );
  if (r.missing.length) console.log(`  [欠落] ${head(r.missing, limit)}`);
  if (r.extra.length) console.log(`  [余分] ${head(r.extra, limit)}`);
  if (r.deletedRecords.length)
    console.log(`  [削除済み記録（許容） ${r.deletedRecords.length}件] ${head(r.deletedRecords, limit)}`);
  if (r.unknownNames.length) console.log(`  [未知のファイル名] ${head(r.unknownNames, limit)}`);
  if (r.deletedMismatch.length)
    console.log(
      `  [削除状態の不一致 ${r.deletedMismatch.length}] ` +
        head(
          r.deletedMismatch.map(
            (d) =>
              `${d.stem}(公式=${d.official ? '削除' : '現行'}/リポ=${d.repo ? '削除' : '現行'})`
          ),
          limit
        )
    );
  if (r.textDiffs.length) {
    console.log(`  [本文の差分 ${r.textDiffs.length}]`);
    const shown = limit ? r.textDiffs.slice(0, limit) : r.textDiffs;
    for (const d of shown)
      console.log(`    ${d.stem}: リポ「${d.repo}」/公式「${d.official}」（位置${d.position}）`);
    if (shown.length < r.textDiffs.length)
      console.log(`    ...（他${r.textDiffs.length - shown.length}件）`);
  }
  if (r.emptyFields.length) {
    const by = {};
    for (const e of r.emptyFields) for (const f of e.fields) (by[f] ||= []).push(e.stem);
    for (const [f, stems] of Object.entries(by))
      console.log(`  [空き欄 ${f}: ${stems.length}条] ${head(stems.sort(compareStems), limit)}`);
  }
  if (r.supplDiffs.length)
    console.log(
      `  [附則の本文不一致 ${r.supplDiffs.length}] ${head(
        r.supplDiffs.map((d) => d.stem),
        limit
      )}`
    );
  console.log(
    `  [別枠: 附則] 公式 ${r.supplOfficialCount}／リポ ${r.supplRepoCount}／未収録 ${r.supplUnrecorded.length}（失敗にはしない）`
  );
  if (r.supplUnrecorded.length && limit !== null)
    console.log(`    未収録の例: ${head(r.supplUnrecorded, Math.min(limit, 5) || 5)}`);
}

async function main() {
  const opt = parseArgs(process.argv.slice(2));
  if (opt.help) {
    console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
    return 0;
  }
  const targets = opt.law ? LAWS.filter((l) => l.slug === opt.law) : LAWS;
  if (!targets.length) {
    console.error(
      `法律が見つかりません: ${opt.law}（指定できる slug: ${LAWS.map((l) => l.slug).join(', ')}）`
    );
    return 2;
  }

  const results = [];
  const failures = [];
  for (const law of targets) {
    let json;
    try {
      json = await fetchLaw(law, opt.refresh);
    } catch (e) {
      failures.push({ law: law.name, slug: law.slug, error: e.message });
      continue;
    }
    const { articles, unexpandable, duplicates } = collectMainArticles(json.law_full_text);
    const supplUnits = collectSupplUnits(json.law_full_text);
    const { map, parseErrors } = loadRepoFiles(law.slug);
    const r = compareLaw({ official: articles, supplUnits, repoFiles: map });
    r.mainRepoCount = [...map.keys()].filter((s) => /^\d+(-\d+)*$/.test(s)).length;
    r.unexpandableRanges = unexpandable;
    r.duplicateOfficialStems = duplicates;
    r.yamlParseErrors = parseErrors;
    r.revision = json.revision_info?.law_revision_id;
    results.push({ law, r });
  }

  const sum = (f) => results.reduce((a, { r }) => a + f(r), 0);
  const total = {
    officialCount: sum((r) => r.officialCount),
    mainRepoCount: sum((r) => r.mainRepoCount),
    missing: sum((r) => r.missing.length),
    extra: sum((r) => r.extra.length),
    deletedRecords: sum((r) => r.deletedRecords.length),
    textDiffs: sum((r) => r.textDiffs.length),
    deletedMismatch: sum((r) => r.deletedMismatch.length),
    emptyFieldArticles: sum((r) => r.emptyFields.length),
    supplDiffs: sum((r) => r.supplDiffs.length),
    supplUnrecorded: sum((r) => r.supplUnrecorded.length),
    fetchFailures: failures.length,
  };
  const problems = results.reduce(
    (a, { r }) =>
      a +
      failureCount(r) +
      r.unexpandableRanges.length +
      r.duplicateOfficialStems.length +
      r.yamlParseErrors.length,
    0
  );
  const exit = failures.length ? 2 : problems ? 1 : 0;

  if (opt.json) {
    console.log(
      JSON.stringify(
        {
          exitCode: exit,
          total,
          failures,
          laws: results.map(({ law, r }) => ({ ...law, ...r })),
        },
        null,
        2
      )
    );
    return exit;
  }

  console.log('完全性チェック（分母=e-Gov 法令API v2 の現行条文）');
  for (const { law, r } of results) printLaw(law, r, opt.limit);
  for (const { law, r } of results) {
    if (r.unexpandableRanges.length)
      console.log(
        `\n[要確認] ${law.name}: 展開できない範囲表記 ${r.unexpandableRanges.join(', ')}`
      );
    if (r.duplicateOfficialStems.length)
      console.log(
        `\n[要確認] ${law.name}: 公式で重複する条 ${r.duplicateOfficialStems.join(', ')}`
      );
    if (r.yamlParseErrors.length)
      console.log(`\n[要確認] ${law.name}: YAML 読み込み失敗 ${r.yamlParseErrors.join(' / ')}`);
  }

  console.log('\n=== 法律別の表 ===');
  console.log(
    '法律 | 公式の総数 | リポのファイル | 欠落 | 余分 | 削除済み記録(許容) | 本文の差分 | 欄の空き(条) | 附則未収録'
  );
  for (const { law, r } of results)
    console.log(
      `${law.name} | ${r.officialCount} | ${r.mainRepoCount} | ${r.missing.length} | ${r.extra.length} | ${r.deletedRecords.length} | ${r.textDiffs.length} | ${r.emptyFields.length} | ${r.supplUnrecorded.length}`
    );
  console.log(
    `合計 | ${total.officialCount} | ${total.mainRepoCount} | ${total.missing} | ${total.extra} | ${total.deletedRecords} | ${total.textDiffs} | ${total.emptyFieldArticles} | ${total.supplUnrecorded}`
  );

  if (failures.length) {
    console.error(
      '\n!!! e-Gov からの取得に失敗した法律（チェックできていません。0件扱いではありません）'
    );
    for (const f of failures) console.error(`  - ${f.law}（${f.slug}）: ${f.error}`);
    console.error(
      '  証明書エラーの場合は NODE_EXTRA_CA_CERTS にCA証明書バンドルのパスを指定してください。'
    );
  }
  console.log(
    exit === 0
      ? '\n判定: 問題なし（終了コード0）'
      : exit === 2
        ? '\n判定: 取得失敗あり（終了コード2）'
        : `\n判定: 問題あり（終了コード1）— 欠落${total.missing}／余分${total.extra}／本文の差分${total.textDiffs}／削除状態の不一致${total.deletedMismatch}／附則の不一致${total.supplDiffs}／欄の空き${total.emptyFieldArticles}条`
  );
  return exit;
}

main().then(
  (code) => process.exit(code),
  (e) => {
    console.error(`予期しないエラー: ${e.stack || e.message}`);
    process.exit(2);
  }
);
