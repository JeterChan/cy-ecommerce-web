import type { Metadata } from "next";
import { QuoteCartProvider } from "@/components/QuoteCartProvider";
import { COMPANY_INFO } from "@/lib/company";
import "./globals.css";

export function generateMetadata(): Metadata {
  const disallowAll = process.env.ROBOTS_DISALLOW_ALL === "true";
  return {
    title: COMPANY_INFO.catalogTitle,
    description:
      "駿英企業社商品目錄：春節節慶佈置、辦公展示、獎盃錦旗與清潔擴音設備線上查價與報價單申請。",
    other: { "text-scale": "scale" },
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
