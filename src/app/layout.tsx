import type { Metadata, Viewport } from "next";
import "./globals.css";
export const viewport: Viewport = {
  themeColor: "#1d2232",
  colorScheme: "dark",
};
export const metadata: Metadata = {
  title: "Winkle Study",
  description:
    "Your personal study dashboard for the study log you keep in Notion.",
  robots: { index: false, follow: false },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="ja">
      <body>{children}</body>
    </html>
  );
}
