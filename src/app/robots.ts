import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      // /api/article-image は og:image なので、SNS のボットが取得できるようにする
      allow: ['/', '/api/article-image'],
      disallow: ['/api/', '/_next/'],
    },
    sitemap: 'https://osaka-kenpo.llll-ll.com/sitemap.xml',
  };
}
