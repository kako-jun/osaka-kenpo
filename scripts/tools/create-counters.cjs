#!/usr/bin/env node
// Node.js 18+ required (global fetch)
/**
 * 条文カウンター一括作成スクリプト(閲覧数 visit と ええやん like)
 *
 * src/data/laws/ 配下のYAMLから全条文IDを収集し、
 * Nostalgic の visit / like の batchCreate API で100件ずつ、同じ id と url で両方を作成する。
 * 作成済みのものは API 側で skipped になるので、何度実行してもよい。
 *
 * 使い方:
 *   node scripts/tools/create-counters.cjs --token <TOKEN>
 *   node scripts/tools/create-counters.cjs --dry-run   # 作成対象のみ表示
 *
 * 環境変数でも指定可:
 *   NOSTALGIC_TOKEN=<TOKEN> node scripts/tools/create-counters.cjs
 */

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const SERVICES = [
  { label: '閲覧数 (visit)', endpoint: 'https://api.nostalgic.llll-ll.com/visit' },
  { label: 'ええやん (like)', endpoint: 'https://api.nostalgic.llll-ll.com/like' },
];
const SITE_BASE = 'https://osaka-kenpo.llll-ll.com';
const BATCH_LIMIT = 100;
// Nostalgic API は IP ごと 60回/分(visit と like で共有)
const REQUEST_INTERVAL_MS = 1100;
const RATE_LIMIT_WAIT_MS = 60_000;
const MAX_RATE_LIMIT_RETRIES = 5;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// 条文の判定は D1 に条文を入れる generate-d1-seed.js と同じにする
const NON_ARTICLE_FILES = ['law_metadata.yaml', 'chapters.yaml', 'famous_articles.yaml'];

function collectArticleIds() {
  const lawsDir = path.resolve(__dirname, '../../src/data/laws');
  const items = [];

  for (const category of fs.readdirSync(lawsDir)) {
    const categoryDir = path.join(lawsDir, category);
    if (!fs.statSync(categoryDir).isDirectory()) continue;

    for (const law of fs.readdirSync(categoryDir)) {
      const lawDir = path.join(categoryDir, law);
      if (!fs.statSync(lawDir).isDirectory()) continue;

      for (const file of fs.readdirSync(lawDir)) {
        if (!file.endsWith('.yaml') || NON_ARTICLE_FILES.includes(file)) continue;
        const data = yaml.load(fs.readFileSync(path.join(lawDir, file), 'utf8'));
        if (data && data.article !== undefined) {
          items.push({ category, law, article: String(data.article) });
        }
      }
    }
  }

  return items;
}

// 戻り値は終了コード。sleep と loadArticles はテストで差し替える
async function main({
  args = process.argv.slice(2),
  sleep = wait,
  loadArticles = collectArticleIds,
} = {}) {
  const dryRun = args.includes('--dry-run');

  let token = process.env.NOSTALGIC_TOKEN;
  const tokenIdx = args.indexOf('--token');
  if (tokenIdx !== -1 && args[tokenIdx + 1]) {
    token = args[tokenIdx + 1];
  }

  if (!dryRun && !token) {
    console.error(
      'エラー: トークンが必要です。--token <TOKEN> または NOSTALGIC_TOKEN 環境変数を指定してください。'
    );
    return 1;
  }

  const articles = loadArticles();
  console.log(`条文数: ${articles.length}`);

  // 統計表示
  const byCategory = {};
  for (const { category } of articles) {
    byCategory[category] = (byCategory[category] || 0) + 1;
  }
  console.log('\n【カテゴリ別集計】');
  for (const [cat, count] of Object.entries(byCategory).sort()) {
    console.log(`  ${cat}: ${count}件`);
  }

  // batchCreate 用のアイテムを構築
  const items = articles.map(({ category, law, article }) => ({
    id: `osaka-kenpo-${category}-${law}-${article}`,
    url: `${SITE_BASE}/law/${category}/${law}/${article}`,
  }));

  if (dryRun) {
    console.log('\n【ドライラン】作成予定 (作成済みのものは実行時に skipped になる)');
    for (const { label, endpoint } of SERVICES) {
      console.log(`  ${label}: ${items.length}件 -> ${endpoint}?action=batchCreate`);
    }
    console.log('\nサンプル (最初10件):');
    for (const item of items.slice(0, 10)) {
      console.log(`  ${item.id} -> ${item.url}`);
    }
    return 0;
  }

  const post = createPoster(sleep);

  const results = [];
  for (const service of SERVICES) {
    results.push({ ...service, ...(await batchCreate(service, items, token, post)) });
  }

  console.log('\n完了:');
  for (const { label, created, skipped, errors } of results) {
    console.log(`  ${label}: created ${created}件, skipped ${skipped}件, エラー ${errors}件`);
  }
  return results.some((r) => r.errors > 0) ? 1 : 0;
}

// リクエストの間隔を空け、429 は待って同じ内容を送り直す
function createPoster(sleep) {
  let sent = false;

  return async function post(url, body) {
    for (let retry = 0; ; retry++) {
      if (sent) await sleep(REQUEST_INTERVAL_MS);
      sent = true;

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
      });

      if (response.status !== 429) return response.json();
      if (retry >= MAX_RATE_LIMIT_RETRIES) {
        throw new Error(`429 が続くため中止 (再送 ${MAX_RATE_LIMIT_RETRIES}回)`);
      }
      console.warn(`  429: ${RATE_LIMIT_WAIT_MS / 1000}秒待って再送 (${retry + 1}回目)`);
      await sleep(RATE_LIMIT_WAIT_MS);
    }
  };
}

// 100件ずつ batchCreate
async function batchCreate({ label, endpoint }, items, token, post) {
  console.log(`\n${label}`);
  let created = 0;
  let skipped = 0;
  let errors = 0;

  for (let i = 0; i < items.length; i += BATCH_LIMIT) {
    const batch = items.slice(i, i + BATCH_LIMIT);
    const batchNum = Math.floor(i / BATCH_LIMIT) + 1;
    const totalBatches = Math.ceil(items.length / BATCH_LIMIT);

    try {
      const data = await post(
        `${endpoint}?action=batchCreate`,
        JSON.stringify({ token, items: batch })
      );

      if (data.success) {
        created += data.created;
        skipped += data.skipped;
        console.log(
          `  バッチ ${batchNum}/${totalBatches}: created ${data.created}, skipped ${data.skipped}`
        );
      } else {
        errors += batch.length;
        console.error(`  バッチ ${batchNum}/${totalBatches}: エラー - ${JSON.stringify(data)}`);
      }
    } catch (err) {
      errors += batch.length;
      console.error(`  バッチ ${batchNum}/${totalBatches}: 通信エラー - ${err.message}`);
    }
  }

  return { created, skipped, errors };
}

if (require.main === module) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err) => {
      console.error('予期せぬエラー:', err);
      process.exit(1);
    });
}

module.exports = { collectArticleIds, main };
