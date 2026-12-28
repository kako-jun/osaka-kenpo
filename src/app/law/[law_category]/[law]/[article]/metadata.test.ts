import { describe, expect, it, vi } from 'vitest';
import { generateMetadata } from './page';

vi.mock('@/lib/db', () => ({
  getArticle: async () => ({ title: '第9条', osaka_text: '["ええやん。"]', is_deleted: 0 }),
  getArticleNavList: async () => [],
  getLawMetadata: async () => null,
}));
vi.mock('./ArticleClient', () => ({ ArticleClient: () => null }));

describe('条ページの generateMetadata', () => {
  it('og:image と twitter:image は 1200×630 のカード画像', async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ law_category: 'jp', law: 'constitution', article: '9' }),
    });
    const image = {
      url: '/api/article-image?category=jp&law=constitution&article=9&card=1',
      width: 1200,
      height: 630,
      alt: metadata.title,
    };
    expect(metadata.openGraph?.images).toEqual([image]);
    expect(metadata.twitter?.images).toEqual([image]);
  });
});
