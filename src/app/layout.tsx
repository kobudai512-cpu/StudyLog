import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
// Dot-matrix numerals (OFL, same font as the Android widget).
const doto = localFont({
  src: "./fonts/doto.ttf",
  variable: "--font-dot",
  display: "swap",
  weight: "900",
});
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
  ],
};
export const metadata: Metadata = {
  title: "Winkle Study",
  description: "Notionの学習記録を振り返る、あなただけの勉強ダッシュボード。",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja" className={doto.variable}>
      <body>{children}</body>
    </html>
  );
}
