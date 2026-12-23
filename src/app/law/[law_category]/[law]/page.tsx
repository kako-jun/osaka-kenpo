import type { Metadata } from 'next';
import {
  getArticleNavList,
  getLawMetadata,
  getChapters,
  getFamousArticles,
  type ArticleNavRow,
  type ChapterRow,
} from '@/lib/db';
import { ShareButton } from '@/app/components/ShareButton';
import { ScrollAwareBackLink } from '@/app/components/navigation/ScrollAwareBackLink';
import { ArticleListWithEeyan } from './components/ArticleListWithEeyan';
import { Pagination } from '@/app/components/Pagination';
import { lawsMetadata } from '@/data/lawsMetadata';
import { extractFirstParagraphFromHead, getArticleSortKey } from '@/lib/utils';

export const runtime = 'edge';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ law_category: string; law: string }>;
}): Promise<Metadata> {
  const { law_category, law } = await params;
  const staticLaw = lawsMetadata.categories.flatMap((c) => c.laws).find((l) => l.id === law);
  const lawName = staticLaw?.shortName || law;
  const title = `${lawName} - おおさかけんぽう`;
  const description = `${lawName}の条文一覧。おおさか弁で親しみやすく解説。`;
  const url = `/law/${law_category}/${law}`;

  return {
    title,
    description,
    alternates: {
      canonical: url,
    },
    openGraph: {
      title,
      description,
      url,
      images: ['/osaka-kenpo-logo.webp'],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['/osaka-kenpo-logo.webp'],
    },
  };
}

const ARTICLES_PER_PAGE = 100;

// 条文番号から基本番号を抽出（1-2 → 1, 876-5 → 876）
// suppl-/amend-/kisoku-/keika- は classifyArticles() の時点でそれぞれ別配列に
// 振り分け済みのため、normal 配列を対象とするこの関数には本来来ない。
// 万一渡された場合も非数値プレフィックスとして -1 を返す
function getBaseArticleNumber(article: string): number {
  if (/^(?:suppl|amend|kisoku|keika)-/.test(article)) {
    return -1;
  }
  // 枝番（1-2など）は基本番号を返す
  const match = article.match(/^(\d+)/);
  if (match) {
    return parseInt(match[1], 10);
  }
  return -1;
}

// 条文を分類
// 既知の制約: 現状 kisoku-/keika- を持つ法律は本文100条未満のため未対応。
// 本文が100条を超える法律に kisoku-/keika- を追加する場合は要ページング対応
function classifyArticles(articles: ArticleNavRow[]) {
  const normal: ArticleNavRow[] = [];
  const kisoku: ArticleNavRow[] = [];
  const keika: ArticleNavRow[] = [];
  const supplementary: ArticleNavRow[] = [];

  for (const article of articles) {
    const articleStr = String(article.article);
    if (/^kisoku-/.test(articleStr)) {
      kisoku.push(article);
    } else if (/^keika-/.test(articleStr)) {
      keika.push(article);
    } else if (/^(?:suppl|amend)-/.test(articleStr)) {
      supplementary.push(article);
    } else {
      normal.push(article);
    }
  }

  // ソート
  normal.sort(
    (a, b) => getArticleSortKey(String(a.article)) - getArticleSortKey(String(b.article))
  );
  kisoku.sort(
    (a, b) => getArticleSortKey(String(a.article)) - getArticleSortKey(String(b.article))
  );
  keika.sort((a, b) => getArticleSortKey(String(a.article)) - getArticleSortKey(String(b.article)));
  supplementary.sort(
    (a, b) => getArticleSortKey(String(a.article)) - getArticleSortKey(String(b.article))
  );

  return { normal, kisoku, keika, supplementary };
}

// 条文番号の範囲でページを計算
function getArticlePageRanges(
  articles: ArticleNavRow[]
): { start: number; end: number; label: string }[] {
  if (articles.length === 0) return [];

  // 最大の条文番号を取得
  let maxArticleNum = 0;
  for (const article of articles) {
    const baseNum = getBaseArticleNumber(String(article.article));
    if (baseNum > maxArticleNum) {
      maxArticleNum = baseNum;
    }
  }

  // 100条ごとにページを作成
  const ranges: { start: number; end: number; label: string }[] = [];
  for (let start = 1; start <= maxArticleNum; start += ARTICLES_PER_PAGE) {
    const end = start + ARTICLES_PER_PAGE - 1;
    ranges.push({
      start,
      end,
      label: `${start}〜${Math.min(end, maxArticleNum)}条`,
    });
  }

  return ranges;
}

// 指定された条文番号範囲の条文をフィルタ
// kisoku-/keika-/suppl-/amend- は classifyArticles() の時点でそれぞれ別配列に
// 振り分け済みのため、この関数が実際に受け取るのは通常条文・枝番のみの normal 配列。
// baseNum === -1（数値プレフィックスなし）の分岐は、現行データでは到達しない
// 防御的フォールバックとして残している
function filterArticlesByRange(
  articles: ArticleNavRow[],
  start: number,
  end: number,
  isLastRange: boolean
): ArticleNavRow[] {
  return articles.filter((article) => {
    const baseNum = getBaseArticleNumber(String(article.article));
    if (baseNum === -1) {
      return isLastRange;
    }
    return baseNum >= start && baseNum <= end;
  });
}

// ArticleNavRow[] を ArticleListWithEeyan 用のデータに変換
function toArticleData(
  articles: ArticleNavRow[],
  law_category: string,
  law: string,
  famousArticles: Record<string, string>,
  includeOriginalText = false
) {
  return articles.map((article) => ({
    article: article.article,
    title: article.title || '',
    href: `/law/${law_category}/${law}/${article.article}`,
    famousArticleBadge: famousArticles?.[article.article.toString()] || null,
    isDeleted: article.is_deleted === 1,
    originalText: includeOriginalText
      ? extractFirstParagraphFromHead(article.original_text_head)
      : undefined,
  }));
}

export default async function LawArticlesPage({
  params,
  searchParams,
}: {
  params: Promise<{ law_category: string; law: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { law_category, law } = await params;
  const resolvedSearchParams = await searchParams;
  const pageParam = resolvedSearchParams.page;
  const currentPage = typeof pageParam === 'string' ? parseInt(pageParam, 10) || 1 : 1;

  // D1から並行でデータ取得
  const [articles, lawMetadata, chapters, famousArticles] = await Promise.all([
    getArticleNavList(law_category, law),
    getLawMetadata(law_category, law),
    getChapters(law_category, law),
    getFamousArticles(law_category, law),
  ]);

  const staticLaw = lawsMetadata.categories.flatMap((c) => c.laws).find((l) => l.id === law);
  const lawName = staticLaw?.shortName || law;
  const lawFullName = lawMetadata?.display_name || lawName;

  if (!articles || articles.length === 0) {
    return (
      <div className="bg-cream flex items-center justify-center">
        <div className="text-center">
          <div className="text-gray-600 text-xl mb-4">条文が見つかりませんでした。</div>
          <a href="/" className="text-blue-600 hover:underline">
            トップページに戻る
          </a>
        </div>
      </div>
    );
  }

  // 章でグループ化（章構成がある法律用）
  const hasChapters = chapters && chapters.length > 0;
  const groupedArticles: {
    [chapterKey: string]: { chapter: ChapterRow; articles: ArticleNavRow[] };
  } = {};

  if (hasChapters) {
    for (const chapter of chapters) {
      const chapterKey = String(chapter.chapter);
      const chapterArticlesList = JSON.parse(chapter.articles || '[]') as string[];
      groupedArticles[chapterKey] = {
        chapter,
        articles: articles.filter((article) =>
          chapterArticlesList.some(
            (chapterArticle) => String(chapterArticle) === String(article.article)
          )
        ),
      };
    }
  }

  // 条文を分類
  const { normal, kisoku, keika, supplementary } = classifyArticles(articles);

  // 条文番号ベースでページ範囲を計算
  const pageRanges = getArticlePageRanges(normal);
  const needsPagination = pageRanges.length > 1;

  // 現在のページの条文番号範囲
  const currentRange = pageRanges[currentPage - 1] || pageRanges[0];
  const isLastRange = currentPage >= pageRanges.length;
  const currentArticles = needsPagination
    ? filterArticlesByRange(normal, currentRange.start, currentRange.end, isLastRange)
    : normal;

  const basePath = `/law/${law_category}/${law}`;

  // 附則ページかどうか
  const isSupplPage = pageParam === 'suppl';

  return (
    <div className="bg-cream">
      {/* 左上に戻るリンク */}
      <div className="fixed top-20 left-4 z-10">
        <ScrollAwareBackLink href="/">法律一覧へ</ScrollAwareBackLink>
      </div>
      {/* 右上にシェアボタン */}
      <div className="fixed top-20 right-4 z-10">
        <ShareButton />
      </div>
      <div className="container mx-auto px-4 py-8">
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold text-[#E94E77]">{lawName}</h1>
          {lawFullName !== lawName && <p className="text-sm text-gray-600 mt-2">{lawFullName}</p>}
        </div>

        {/* 出典情報 */}
        {lawMetadata && (
          <div className="max-w-4xl mx-auto mb-8 bg-blue-50 rounded-lg shadow-[0_0_15px_rgba(0,0,0,0.05)] p-6 border border-blue-100">
            <h2 className="text-lg font-bold text-gray-800 mb-3">📚 出典・参考資料</h2>
            <div className="space-y-2 text-sm text-gray-600">
              {lawMetadata.source && (
                <p>
                  <strong>出典：</strong>
                  {lawMetadata.source}
                </p>
              )}
              {lawMetadata.description && <p>{lawMetadata.description}</p>}
            </div>
          </div>
        )}

        {/* ページネーション（条文数が多い場合） */}
        {needsPagination && (
          <div className="max-w-4xl mx-auto mb-6">
            <Pagination
              basePath={basePath}
              pageRanges={pageRanges}
              currentPage={currentPage}
              isSupplPage={isSupplPage}
              hasSupplementary={supplementary.length > 0}
            />
          </div>
        )}

        <div className="max-w-4xl mx-auto">
          {isSupplPage ? (
            // 附則ページ
            <div>
              <h2 className="text-xl font-bold text-[#E94E77] border-b-2 border-[#E94E77] pb-2 mb-4">
                附則
              </h2>
              <ArticleListWithEeyan
                articles={toArticleData(supplementary, law_category, law, famousArticles, true)}
                lawCategory={law_category}
                law={law}
              />
            </div>
          ) : hasChapters && !needsPagination ? (
            // 章構成があり、ページングが不要な場合
            Object.values(groupedArticles)
              .filter((group) => group.articles.length > 0)
              .map(({ chapter, articles: chapterArticles }) => (
                <div key={chapter.chapter} className="mb-8">
                  <div className="mb-4">
                    <h2 className="text-xl font-bold text-[#E94E77] border-b-2 border-[#E94E77] pb-2">
                      {chapter.title}
                    </h2>
                    {chapter.description && (
                      <p className="text-sm text-gray-600 mt-2">{chapter.description}</p>
                    )}
                  </div>

                  <ArticleListWithEeyan
                    articles={toArticleData(chapterArticles, law_category, law, famousArticles)}
                    lawCategory={law_category}
                    law={law}
                    currentPage={currentPage}
                  />
                </div>
              ))
          ) : (
            // ページング表示（または章構成がない場合）
            <ArticleListWithEeyan
              articles={toArticleData(currentArticles, law_category, law, famousArticles, true)}
              lawCategory={law_category}
              law={law}
              currentPage={currentPage}
            />
          )}

          {/* 付属規則セクション（ページングがなく、通常条文と一緒に表示する場合） */}
          {!needsPagination && kisoku.length > 0 && !isSupplPage && (
            <div className="mt-8">
              <h2 className="text-xl font-bold text-[#E94E77] border-b-2 border-[#E94E77] pb-2 mb-4">
                付属規則
              </h2>
              <ArticleListWithEeyan
                articles={toArticleData(kisoku, law_category, law, famousArticles, true)}
                lawCategory={law_category}
                law={law}
              />
            </div>
          )}

          {/* 経過規定セクション（ページングがなく、通常条文と一緒に表示する場合） */}
          {!needsPagination && keika.length > 0 && !isSupplPage && (
            <div className="mt-8">
              <h2 className="text-xl font-bold text-[#E94E77] border-b-2 border-[#E94E77] pb-2 mb-4">
                経過規定
              </h2>
              <ArticleListWithEeyan
                articles={toArticleData(keika, law_category, law, famousArticles, true)}
                lawCategory={law_category}
                law={law}
              />
            </div>
          )}

          {/* 附則セクション（ページングがなく、通常条文と一緒に表示する場合） */}
          {!needsPagination && supplementary.length > 0 && !isSupplPage && (
            <div className="mt-8">
              <h2 className="text-xl font-bold text-[#E94E77] border-b-2 border-[#E94E77] pb-2 mb-4">
                附則
              </h2>
              <ArticleListWithEeyan
                articles={toArticleData(supplementary, law_category, law, famousArticles, true)}
                lawCategory={law_category}
                law={law}
              />
            </div>
          )}
        </div>

        {/* 下部ページネーション */}
        {needsPagination && (
          <div className="max-w-4xl mx-auto mt-8">
            <Pagination
              basePath={basePath}
              pageRanges={pageRanges}
              currentPage={currentPage}
              isSupplPage={isSupplPage}
              hasSupplementary={supplementary.length > 0}
            />
          </div>
        )}
      </div>
    </div>
  );
}
