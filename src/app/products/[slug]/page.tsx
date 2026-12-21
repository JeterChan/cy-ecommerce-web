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
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white shadow-xs">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3">
          <Link href="/" className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-700 font-black text-white">
              駿
            </div>
            <div>
              <div className="leading-tight font-bold text-slate-900">駿英企業社 B2B 商品目錄</div>
              <div className="text-[11px] text-slate-500">LINE @066bmnnh｜訂購滿萬 96 折起</div>
            </div>
          </Link>

          <div className="flex items-center gap-3">
            <Link href="/" className="text-xs font-semibold text-slate-600 hover:text-red-700">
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
