import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
  const response = NextResponse.next();

  // 内蔵の読み上げの声の配信元(開発・検証では環境変数で差し替える)
  const voiceOrigin = new URL(process.env.NEXT_PUBLIC_VOICE_BASE_URL || 'https://voice.llll-ll.com')
    .origin;

  // Content-Security-Policy
  // Allow self, Google Fonts, Amazon affiliate images, nostalgic API, Cloudflare Web Analytics, and inline styles for Tailwind
  const csp = [
    "default-src 'self'",
    // 内蔵の読み上げの声の WASM は Worker の中だけで動く。Worker(/_next/static)にはこの CSP が
    // 付かないので、'wasm-unsafe-eval' は要らない
    "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://m.media-amazon.com",
    `connect-src 'self' https://api.nostalgic.llll-ll.com https://cloudflareinsights.com ${voiceOrigin}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');

  response.headers.set('Content-Security-Policy', csp);

  // Additional security headers
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  return response;
}

export const config = {
  // Apply to all routes except static files and _next internals
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico)$).*)',
  ],
};
