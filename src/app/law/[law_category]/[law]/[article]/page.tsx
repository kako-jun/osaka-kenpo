import type { Metadata } from 'next';
import { getArticle, getArticleNavList, getLawMetadata, type ArticleNavRow } from '@/lib/db';
import { ArticleClient } from './ArticleClient';
import { lawsMetadata } from '@/data/lawsMetadata';
import {
  navExcerptFromHead,
  getArticleLabel,
  getArticleSortKey,
  getDisplayTitle,
  stripHtml,
} from '@/lib/utils';
import buildDateJson from '@/data/build-date.json';
import { getShareCardImagePath, SHARE_CARD_HEIGHT, SHARE_CARD_WIDTH } from '@/lib/share_card';

export const runtime = 'edge';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ law_category: string; law: string; article: string }>;
}): Promise<Metadata> {
  const { law_category, law, article } = await params;
  const staticLaw = lawsMetadata.categories.flatMap((c) => c.laws).find((l) => l.id === law);
  const lawName = staticLaw?.shortName || law;

  const articleRow = await getArticle(law_category, law, article);
  const articleLabel = getArticleLabel(article, articleRow?.title);

  if (articleRow?.is_deleted === 1) {
    return {
      title: `${articleLabel}（削除） - ${lawName} - おおさかけんぽう`,
      robots: { index: false },
    };
  }

  const displayTitle = stripHtml(getDisplayTitle(article, articleRow?.title));
  const articleTitle = displayTitle ? `${articleLabel}（${displayTitle}）` : articleLabel;
  const title = `${articleTitle} - ${lawName} - おおさかけんぽう`;

  let description = `${lawName} ${articleLabel}をおおさか弁で親しみやすく解説。`;
  if (articleRow?.osaka_text) {
    try {
      const parsed = JSON.parse(articleRow.osaka_text);
      if (Array.isArray(parsed) && parsed.length > 0) {
        const firstLine = String(parsed[0]).replace(/\s+/g, ' ').trim();
        if (firstLine.length > 0) {
          description = firstLine.length > 100 ? firstLine.slice(0, 100) + '...' : firstLine;
        }
      }
    } catch {
      // ignore
    }
  }

  const url = `/law/${law_category}/${law}/${article}`;
  const image = {
    url: getShareCardImagePath(law_category, law, article),
    width: SHARE_CARD_WIDTH,
    height: SHARE_CARD_HEIGHT,
    alt: title,
  };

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
      images: [image],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [image],
    },
  };
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ law_category: string; law: string; article: string }>;
}) {
  const { law_category, law, article } = await params;

  let articleRow, allArticlesRows, lawMetadata;
  try {
    // D1から並行でデータ取得
    [articleRow, allArticlesRows, lawMetadata] = await Promise.all([
      getArticle(law_category, law, article),
      getArticleNavList(law_category, law),
      getLawMetadata(law_category, law),
    ]);
  } catch (error) {
    console.error('DB Error:', error);
    return (
      <div className="bg-cream">
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-2xl mx-auto bg-white rounded-lg shadow-lg p-6 text-center">
            <h1 className="text-2xl font-bold text-primary mb-4">データ取得エラー</h1>
            <p className="text-gray-600 mb-4">{String(error)}</p>
            <a href="/" className="text-blue-600 hover:underline">
              トップページに戻る
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!articleRow) {
    return (
      <div className="bg-cream">
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-2xl mx-auto bg-white rounded-lg shadow-lg p-6 text-center">
            <h1 className="text-2xl font-bold text-primary mb-4">条文が見つかりません</h1>
            <a href="/" className="text-blue-600 hover:underline">
              トップページに戻る
            </a>
          </div>
        </div>
      </div>
    );
  }

  const staticLaw = lawsMetadata.categories.flatMap((c) => c.laws).find((l) => l.id === law);
  const lawName =
    lawMetadata?.short_name || lawMetadata?.display_name || staticLaw?.shortName || law;

  // 削除された条文の場合
  if (articleRow.is_deleted === 1) {
    return (
      <div className="bg-cream">
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-2xl mx-auto bg-white rounded-lg shadow-[0_0_20px_rgba(0,0,0,0.08)] p-8 text-center">
            <div className="text-gray-400 text-5xl mb-6">§</div>
            <h1 className="text-2xl font-bold text-gray-400 mb-4">
              {getArticleLabel(article, articleRow.title)}
            </h1>
            <p className="text-gray-500 text-lg mb-8">この条文は削除されています</p>
            <a
              href={`/law/${law_category}/${law}`}
              className="inline-block bg-[#E94E77] hover:bg-opacity-80 text-white rounded-lg font-bold px-6 py-3 transition-colors"
            >
              {lawName} の条文一覧に戻る
            </a>
          </div>
        </div>
      </div>
    );
  }

  // D1のカラムからArticleData形式に変換
  const articleData = {
    article: articleRow.article,
    title: articleRow.title || '',
    titleOsaka: articleRow.title_osaka || undefined,
    originalText: JSON.parse(articleRow.original_text || '[]'),
    osakaText: JSON.parse(articleRow.osaka_text || '[]'),
    commentary: JSON.parse(articleRow.commentary || '[]'),
    commentaryOsaka: articleRow.commentary_osaka
      ? JSON.parse(articleRow.commentary_osaka)
      : undefined,
  };

  // 全条文リストをクライアント用に変換
  // D1のORDER BYは非数値プレフィックス（kisoku-/suppl-/amend-）を文字列比較するため
  // 2桁以降で誤順（kisoku-10 が kisoku-2 より前）になる。前後条文ナビ用に
  // getArticleSortKey で正しい条文順に並び直す。
  const allArticles = [...allArticlesRows]
    .sort((a, b) => getArticleSortKey(String(a.article)) - getArticleSortKey(String(b.article)))
    .map((a: ArticleNavRow) => ({
      article: a.article,
      title: a.title || '',
      titleOsaka: a.title_osaka || undefined,
      originalText:
        (!getDisplayTitle(a.article, a.title) ? navExcerptFromHead(a.original_text_head) : '') ||
        undefined,
    }));

  // JSON-LD: このサイトの独自価値は「大阪弁での解説」。原文(e-Gov重複)ではなく
  // 大阪弁訳・大阪弁解説を articleBody に据えて、独自コンテンツとして宣言する。
  const articleLabel = getArticleLabel(article, articleRow.title);
  const osakaBody = [
    ...(articleData.osakaText || []),
    ...((articleData.commentaryOsaka || []) as string[]),
  ]
    .join('\n')
    .trim();
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: `${lawName} ${articleLabel} をおおさか弁で`,
    inLanguage: 'ja',
    isAccessibleForFree: true,
    articleSection: lawName,
    articleBody: osakaBody,
    datePublished: '2025-07-04',
    dateModified: buildDateJson.buildDate,
    author: { '@type': 'Person', name: 'kako-jun' },
    publisher: {
      '@type': 'Organization',
      name: 'おおさかけんぽう',
      logo: {
        '@type': 'ImageObject',
        url: 'https://osaka-kenpo.llll-ll.com/osaka-kenpo-logo.webp',
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': `https://osaka-kenpo.llll-ll.com/law/${law_category}/${law}/${article}`,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ArticleClient
        lawCategory={law_category}
        law={law}
        articleId={article}
        articleData={articleData}
        lawName={lawName}
        allArticles={allArticles}
      />
    </>
  );
}
