import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Figtree, Saira_Condensed } from 'next/font/google';
import { ClientChrome } from '@/components/shell/ClientChrome';
import { OG_BASE, SITE_NAME, SITE_URL } from '@/lib/site';
import './globals.css';

/** Body text: Figtree (variable, so one file covers 400 to 700). */
const figtree = Figtree({
  subsets: ['latin'],
  display: 'swap',
  preload: false, // never spend a phone's data on the font before content
  variable: '--font-figtree',
});

/** Page titles and the space switch: Bricolage Grotesque, one weight. */
const bricolage = Bricolage_Grotesque({ subsets: ['latin'], weight: '700', display: 'swap', preload: false, variable: '--font-bricolage' });

/** The landing page's display face (one weight). Declared here so its variable reaches :root, where landing.css reads it. */
const saira = Saira_Condensed({ subsets: ['latin'], weight: '800', display: 'swap', preload: false, variable: '--font-saira' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Amangalo · Leagues and court bookings', template: '%s · Amangalo' },
  description: 'Leagues and court bookings. Run your league, knockout or leaderboard from your phone, and book courts at venues near you. Tables, brackets and scores your whole WhatsApp group can follow. Free.',
  applicationName: SITE_NAME,
  // Each page's own path, without query strings (filters and search results canonicalise to the list).
  alternates: { canonical: './' },
  openGraph: OG_BASE,
  twitter: { card: 'summary_large_image' },
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: 'Amangalo', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: '#0b0b0c' },
    { media: '(prefers-color-scheme: light)', color: '#fcfcfd' },
  ],
};

/** Runs before paint: theme (system/light/dark) and Lite mode (saves data). */
const bootScript = `(function(){try{var d=document.documentElement,t=localStorage.getItem('ama.theme');t=t?JSON.parse(t):'system';d.dataset.theme=t==='system'?(matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):t;var l=localStorage.getItem('ama.lite');var c=navigator.connection;if(l==='true'||(l===null&&c&&c.saveData))d.dataset.lite='1'}catch(e){}})()`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="dark" className={`${figtree.variable} ${bricolage.variable} ${saira.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded focus:bg-elevated focus:px-3 focus:py-2">
          Skip to content
        </a>
        {children}
        <ClientChrome />
      </body>
    </html>
  );
}
