import type { Metadata, Viewport } from 'next';
import './globals.css';
export const metadata: Metadata = {
  title: 'Text to Voice', description: 'Turn any text into natural speech. Pick from 30 voices, hear a preview of each, and download the audio.',
  manifest: '/manifest.webmanifest', icons: { icon: '/icon.svg', apple: '/icon-180.png' }, appleWebApp: { capable: true, title: 'Text to Voice', statusBarStyle: 'default' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: [{ media: '(prefers-color-scheme: light)', color: '#f5f5f4' }, { media: '(prefers-color-scheme: dark)', color: '#0f0f0f' }] };
export default function Root({ children }: { children: React.ReactNode }) { return <html lang="en"><body>{children}</body></html>; }
