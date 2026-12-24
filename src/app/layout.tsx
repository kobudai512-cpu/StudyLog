import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";

// Mona Sans (SIL OFL, see fonts/OFL.txt). Latin only: Japanese stays in the
// device's own font.
const latin = localFont({
  src: "./fonts/mona-sans.woff2",
  weight: "200 900",
  variable: "--font-latin",
  declarations: [{ prop: "font-stretch", value: "75% 125%" }],
});
export const viewport: Viewport = {
  themeColor: "#0e1220",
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
    <html lang="ja" className={latin.variable}>
      <body>{children}</body>
    </html>
  );
}
