import type { Metadata, Viewport } from 'next';
import PWARegistration from '@/components/PWARegistration';
import { FirebaseAuthProvider } from '@/components/FirebaseAuthProvider';
import { I18nProvider } from '@/lib/i18n';
import './globals.css';
export const viewport: Viewport = {
  themeColor: '#0284c7',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  title: 'MOMKEN Flutter Intelligence Engine',
  description:
    'Specialized MCP Server and real-time Flutter engineering workbench providing Dart 3 null-safety auditing, BLoC & Riverpod architecture design, live pub.dev package intelligence, and IDE integration.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'MOMKEN',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/favicon.ico', sizes: '48x48' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  openGraph: {
    title: 'MOMKEN Flutter Intelligence Engine',
    description:
      'Specialized MCP Server turning connected AI models into principal Flutter engineers with real-time IDE analysis, pub.dev mastery, and production readiness.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'MOMKEN Flutter Intelligence Engine',
    description:
      'Specialized MCP Server and real-time Flutter engineering workbench for Dart 3, Riverpod, BLoC, and pub.dev.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body
        suppressHydrationWarning
        className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased selection:bg-sky-100 selection:text-sky-900"
      >
        <PWARegistration />
        <I18nProvider>
          <FirebaseAuthProvider>{children}</FirebaseAuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
