import type { Metadata } from "next";
import { QuoteCartProvider } from "@/components/QuoteCartProvider";
import "./globals.css";

export function generateMetadata(): Metadata {
  const disallowAll = process.env.ROBOTS_DISALLOW_ALL === "true";
  return {
    title: "駿英企業社 B2B 商品目錄與詢價平台",
    description:
      "駿英企業社官方 B2B 批發商品目錄：春節、聖誕節、辦公與獎盃全系列線上查價與報價單申請。",
    ...(disallowAll ? { robots: { index: false, follow: false } } : {}),
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-Hant">
      <body className="bg-slate-50 text-slate-900 antialiased">
        <QuoteCartProvider>{children}</QuoteCartProvider>
      </body>
    </html>
  );
}
