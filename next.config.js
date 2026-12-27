import { fileURLToPath } from 'node:url';
import { setupDevPlatform } from '@cloudflare/next-on-pages/next-dev';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // 画像最適化を無効化（Cloudflare Workersでは使用不可）
  images: {
    unoptimized: true,
  },
  webpack(config) {
    // 内蔵の声の 60MB の WASM などを、ビルドの出力に含めない(端末内のキャッシュから渡す)
    config.module.rules.push({
      test: /[\\/]node_modules[\\/](piper-plus|@piper-plus[\\/]g2p)[\\/].*\.js$/,
      enforce: 'pre',
      loader: fileURLToPath(new URL('./scripts/tools/slim-piper-plus-loader.cjs', import.meta.url)),
    });
    return config;
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: '/landing', destination: 'https://arrivals.llll-ll.com/osaka-kenpo/ja/' },
        { source: '/landing/:path*', destination: 'https://arrivals.llll-ll.com/:path*' },
        { source: '/_assets/:path*', destination: 'https://arrivals.llll-ll.com/_assets/:path*' },
        {
          source: '/content/:path(osaka-kenpo.+)',
          destination: 'https://arrivals.llll-ll.com/content/:path*',
        },
      ],
    };
  },
};

// ローカル開発時のみCloudflare Platformをセットアップ
if (process.env.NODE_ENV === 'development') {
  await setupDevPlatform();
}

export default nextConfig;
