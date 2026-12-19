import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'MOMKEN Flutter Intelligence Engine',
    short_name: 'MOMKEN',
    description:
      'Specialized MCP Server and remote Flutter testing sandbox for ChatGPT mobile, Dart 3 null-safety, and Riverpod/BLoC architecture.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#0b132b',
    theme_color: '#0284c7',
    categories: ['developer', 'productivity', 'utilities'],
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/apple-touch-icon.png',
        sizes: '180x180',
        type: 'image/png',
      },
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
    shortcuts: [
      {
        name: 'IDE & Simulator',
        short_name: 'Simulator',
        description: 'Open interactive Flutter device simulator and debug toolbar',
        url: '/#ide',
      },
      {
        name: 'Dart 3 Linter',
        short_name: 'AST Linter',
        description: 'Audit Dart code and preview instant auto-fixes',
        url: '/#analyzer',
      },
      {
        name: 'Connect ChatGPT',
        short_name: 'ChatGPT MCP',
        description: 'Connect ChatGPT mobile app on free plan',
        url: '/#mcp',
      },
    ],
  };
}
