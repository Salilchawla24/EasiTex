import type { Metadata } from 'next';
import { Newsreader, Plus_Jakarta_Sans } from 'next/font/google';
import { Suspense } from 'react';
import './globals.css';
import EasitexChatbot from '@/components/EasitexChatbot';
import Footer from '@/components/Footer';
import Navbar from '@/components/Navbar';
import NavigationProgress from '@/components/NavigationProgress';
import RecoveryRedirector from '@/components/RecoveryRedirector';
import { SITE } from '@/lib/site';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--font-jakarta',
  display: 'swap',
});

const newsreader = Newsreader({
  subsets: ['latin'],
  style: ['normal', 'italic'],
  variable: '--font-newsreader',
  display: 'swap',
  adjustFontFallback: false,
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: {
    default: `${SITE.name} — ${SITE.tagline}`,
    template: `%s | ${SITE.name}`,
  },
  description: SITE.description,
  alternates: { types: { 'application/rss+xml': '/rss.xml' } },
  openGraph: {
    title: `${SITE.name} — ${SITE.tagline}`,
    description: SITE.description,
    type: 'website',
    siteName: SITE.name,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${newsreader.variable}`}>
      <body className="flex min-h-screen flex-col overflow-x-hidden bg-ivory text-ink">
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <RecoveryRedirector />
        <Navbar />
        <main className="flex-1">{children}</main>
        <Footer />
        <EasitexChatbot />
      </body>
    </html>
  );
}
