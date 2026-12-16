import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { getProductDetailBySlug } from "@/lib/product-detail";
import { ProductDetailView } from "@/components/ProductDetailView";
import { QuoteCartButton } from "@/components/QuoteCartButton";

export const dynamic = "force-dynamic";

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export default async function ProductDetailPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const db = getDb();
  const product = await getProductDetailBySlug(db, decodeURIComponent(slug));

  if (!product) {
    notFound();
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-lg bg-red-700 text-white font-black flex items-center justify-center">
              駿
            </div>
            <div>
              <div className="font-bold text-slate-900 leading-tight">
                駿英企業社 B2B 商品目錄
              </div>
              <div className="text-[11px] text-slate-500">
                LINE @066bmnnh｜訂購滿萬 96 折起
              </div>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="text-xs font-semibold text-slate-600 hover:text-red-700"
            >
              ← 返回目錄列表
            </Link>
            <QuoteCartButton />
          </div>
        </div>
      </header>

      <main className="flex-1">
        <ProductDetailView product={product} />
      </main>
    </div>
  );
}
