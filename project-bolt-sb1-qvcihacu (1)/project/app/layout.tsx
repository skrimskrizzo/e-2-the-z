import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'BLOODLINE BEATS // INFINIUM VAULT',
  description: 'Skrizzo\'s Spot — an ultra-cinematic music vault and media chill hub.',
  openGraph: {
    title: 'BLOODLINE BEATS // INFINIUM VAULT',
    description: 'Skrizzo\'s Spot — an ultra-cinematic music vault and media chill hub.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'BLOODLINE BEATS // INFINIUM VAULT',
    description: 'Skrizzo\'s Spot — an ultra-cinematic music vault and media chill hub.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body>{children}</body>
    </html>
  );
}
