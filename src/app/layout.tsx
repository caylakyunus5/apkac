import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource-variable/gabarito";
import "@fontsource-variable/onest";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Apkaç: seç, aç, kullan", template: "%s" },
  description: "Herkese açık, ücretsiz uygulamalar. Tarayıcında aç ya da APK olarak indir.",
};

export const viewport: Viewport = { themeColor: "#ffcc00" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr">
      <body className="antialiased">{children}</body>
    </html>
  );
}
