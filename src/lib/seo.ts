import { Metadata } from 'next';
import { ArticleData } from './types';
import { formatArticleNumber } from './utils';

/**
 * 条文ページ用のメタデータを生成
 */
export function generateArticleMetadata(
  articleData: ArticleData,
  lawName: string,
  categoryName: string,
  lawCategory: string,
  lawId: string
): Metadata {
  const articleNumber = formatArticleNumber(articleData.article);

  const title = `${lawName} ${articleNumber} - おおさかけんぽう`;
  const description = articleData.osakaText?.[0]
    ? `${lawName}${articleNumber}をおおさか弁で解説：${articleData.osakaText[0].substring(0, 100)}...`
    : `${lawName}${articleNumber}の条文と解説`;

  const url = `/law/${lawCategory}/${lawId}/${articleData.article}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url,
      type: 'article',
      siteName: 'おおさかけんぽう',
      images: [
        {
          url: '/osaka-kenpo-logo.webp',
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['/osaka-kenpo-logo.webp'],
    },
    alternates: {
      canonical: url,
    },
  };
}

/**
 * 法律ページ用のメタデータを生成
 */
export function generateLawMetadata(
  lawName: string,
  lawDescription: string,
  categoryName: string,
  lawCategory: string,
  lawId: string
): Metadata {
  const title = `${lawName} - ${categoryName} - おおさかけんぽう`;
  const description = `${lawName}をおおさか弁で親しみやすく解説。${lawDescription}`;

  const url = `/law/${lawCategory}/${lawId}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url,
      type: 'website',
      siteName: 'おおさかけんぽう',
      images: [
        {
          url: '/osaka-kenpo-logo.webp',
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['/osaka-kenpo-logo.webp'],
    },
    alternates: {
      canonical: url,
    },
  };
}

/**
 * カテゴリページ用のメタデータを生成
 */
export function generateCategoryMetadata(
  categoryName: string,
  categoryDescription: string,
  lawCategory: string
): Metadata {
  const title = `${categoryName} - おおさかけんぽう`;
  const description = `${categoryName}の法律をおおさか弁で親しみやすく解説。${categoryDescription}`;

  const url = `/law/${lawCategory}`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url,
      type: 'website',
      siteName: 'おおさかけんぽう',
      images: [
        {
          url: '/osaka-kenpo-logo.webp',
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: ['/osaka-kenpo-logo.webp'],
    },
    alternates: {
      canonical: url,
    },
  };
}
