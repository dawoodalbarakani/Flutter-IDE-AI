import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-display',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'MOMKEN Flutter Intelligence Engine',
  description:
    'Specialized MCP Server and real-time Flutter engineering workbench providing Dart 3 null-safety auditing, BLoC & Riverpod architecture design, live pub.dev package intelligence, and IDE integration.',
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
    <html
      lang="en"
      className={`${plusJakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased selection:bg-sky-100 selection:text-sky-900"
      >
        {children}
      </body>
    </html>
  );
}
