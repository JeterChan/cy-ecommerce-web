import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/db";
import { getCatalogFilters, listCatalogProducts } from "@/lib/catalog";
import { CatalogSearchForm } from "@/components/CatalogSearchForm";
import { QuoteCartButton } from "@/components/QuoteCartButton";
import { QuoteLookupButton } from "@/components/QuoteLookupButton";
import { AddToQuoteButton } from "@/components/AddToQuoteButton";
import { COMPANY_INFO } from "@/lib/company";

export const dynamic = "force-dynamic";

interface HomePageProps {
  searchParams: Promise<{
    page?: string;
    q?: string;
    edition?: string;
    category?: string;
    tags?: string;
    unpriced?: string;
  }>;
}

function buildUrl(
  base: {
    q?: string;
    edition?: string;
    category?: string;
    tags?: string[];
    unpriced?: boolean;
    page?: number;
  },
  patch: Partial<{
    q?: string;
    edition?: string;
    category?: string;
    tags?: string[];
    unpriced?: boolean;
    page?: number;
  }>,
): string {
  const merged = { ...base, ...patch };
  const sp = new URLSearchParams();
  if (merged.q?.trim()) sp.set("q", merged.q.trim());
  if (merged.edition && merged.edition !== "all") sp.set("edition", merged.edition);
  if (merged.category && merged.category !== "all") sp.set("category", merged.category);
  if (merged.tags && merged.tags.length > 0) sp.set("tags", merged.tags.join(","));
  if (merged.unpriced) sp.set("unpriced", "1");
  if (merged.page && merged.page > 1) sp.set("page", String(merged.page));
  const qs = sp.toString();
  return qs ? `/?${qs}` : "/";
}

function buildPageRange(current: number, totalPages: number): number[] {
  const start = Math.max(1, current - 2);
  const end = Math.min(totalPages, current + 2);
  const pages: number[] = [];
  for (let p = start; p <= end; p++) pages.push(p);
  return pages;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const sp = await searchParams;
  const requestedPage = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const q = sp.q?.trim() || undefined;
  const edition = sp.edition || "all";
  const category = sp.category || "all";
  const activeTags = (sp.tags ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
  const unpricedOnly = sp.unpriced === "1";

  const db = getDb();
  const [catalog, filters] = await Promise.all([
    listCatalogProducts(db, {
      page: requestedPage,
      pageSize: 20,
      q,
      edition,
      category,
      tags: activeTags,
      unpricedOnly,
    }),
    getCatalogFilters(db, { edition }),
  ]);

  const currentParams = {
    q,
    edition,
    category,
    tags: activeTags,
    unpriced: unpricedOnly,
    page: catalog.page,
  };

  const pageNumbers = buildPageRange(catalog.page, catalog.totalPages);
  const hasAnyFilter =
    Boolean(q) ||
    edition !== "all" ||
    category !== "all" ||
    activeTags.length > 0 ||
    unpricedOnly;

  const attributeTags = filters.tags.filter((t) => t.tagGroup !== "festival");

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3">
          <Link href="/" className="flex items-center gap-2.5 mr-2 shrink-0">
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

          <Suspense fallback={null}>
            <CatalogSearchForm initialQuery={q ?? ""} />
          </Suspense>

          <QuoteLookupButton />
          <QuoteCartButton />
        </div>

        {/* Catalog Edition Tabs */}
        <div className="bg-slate-100 border-t border-slate-200">
          <div className="max-w-7xl mx-auto px-4 flex gap-1.5 overflow-x-auto py-1.5">
            <Link
              href={buildUrl(currentParams, {
                edition: "all",
                category: "all",
                page: 1,
              })}
              className={
                edition === "all"
                  ? "px-3.5 py-1.5 rounded-md text-xs font-bold whitespace-nowrap bg-red-700 text-white shadow-xs"
                  : "px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap text-slate-700 hover:bg-white"
              }
            >
              全部期別
            </Link>
            {filters.editions.map((ed) => (
              <Link
                key={ed.id}
                href={buildUrl(currentParams, {
                  edition: ed.code,
                  category: "all",
                  page: 1,
                })}
                className={
                  edition === ed.code
                    ? "px-3.5 py-1.5 rounded-md text-xs font-bold whitespace-nowrap bg-red-700 text-white shadow-xs"
                    : "px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap text-slate-700 hover:bg-white"
                }
              >
                {ed.title}
              </Link>
            ))}
          </div>
        </div>
      </header>

      <div className="max-w-7xl w-full mx-auto px-4 py-6 flex gap-6 items-start flex-1">
        {/* Left Sidebar: Attribute Tags + Category Tree */}
        <aside className="w-64 shrink-0 hidden md:block space-y-4 sticky top-32">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <h2 className="font-bold text-xs uppercase tracking-wider text-slate-500 mb-2.5">
              屬性快速篩選
            </h2>
            <div className="space-y-1.5 text-sm">
              {attributeTags.map((tag) => {
                const isSelected = activeTags.includes(tag.slug);
                const nextTags = isSelected
                  ? activeTags.filter((s) => s !== tag.slug)
                  : [...activeTags, tag.slug];
                return (
                  <Link
                    key={tag.id}
                    href={buildUrl(currentParams, { tags: nextTags, page: 1 })}
                    className={
                      isSelected
                        ? "flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-red-50 text-red-700 font-semibold"
                        : "flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-slate-50 text-slate-700"
                    }
                  >
                    <span>{isSelected ? "☑" : "☐"}</span>
                    <span>{tag.name}</span>
                  </Link>
                );
              })}

              <Link
                href={buildUrl(currentParams, {
                  unpriced: !unpricedOnly,
                  page: 1,
                })}
                className={
                  unpricedOnly
                    ? "flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-amber-50 text-amber-800 font-semibold"
                    : "flex items-center gap-2 px-2.5 py-1.5 rounded-md hover:bg-slate-50 text-slate-700"
                }
              >
                <span>{unpricedOnly ? "☑" : "☐"}</span>
                <span>僅看未標價需詢價</span>
              </Link>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <h2 className="font-bold text-xs uppercase tracking-wider text-slate-500 mb-2.5">
              商品分類（{filters.categories.length}）
            </h2>
            <div className="space-y-1 max-h-[55vh] overflow-y-auto text-sm pr-1">
              <Link
                href={buildUrl(currentParams, { category: "all", page: 1 })}
                className={
                  category === "all"
                    ? "block px-2.5 py-1.5 rounded-md bg-red-50 text-red-700 font-bold"
                    : "block px-2.5 py-1.5 rounded-md hover:bg-slate-50 text-slate-700"
                }
              >
                全部分類
              </Link>
              {filters.categories.map((cat) => (
                <Link
                  key={cat.id}
                  href={buildUrl(currentParams, { category: cat.slug, page: 1 })}
                  className={
                    category === cat.slug
                      ? "flex items-center justify-between px-2.5 py-1.5 rounded-md bg-red-50 text-red-700 font-bold"
                      : "flex items-center justify-between px-2.5 py-1.5 rounded-md hover:bg-slate-50 text-slate-700"
                  }
                >
                  <span className="truncate pr-2">
                    {cat.parentId ? `└ ${cat.name}` : cat.name}
                  </span>
                  <span className="text-xs text-slate-400 shrink-0">
                    {cat.productCount}
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </aside>

        {/* Main Product Grid */}
        <main className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4 text-sm text-slate-600">
            <div>
              符合條件共{" "}
              <span className="font-bold text-slate-900">
                {catalog.total.toLocaleString()}
              </span>{" "}
              項（第 <span className="font-bold text-slate-900">{catalog.page}</span> /{" "}
              {catalog.totalPages} 頁，每頁 20 筆）
            </div>
            {hasAnyFilter && (
              <Link
                href="/"
                className="text-xs font-semibold text-red-700 hover:underline"
              >
                ✕ 清除全部篩選
              </Link>
            )}
          </div>

          {catalog.items.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-slate-500">
              <div className="text-base font-semibold text-slate-700 mb-1">
                找不到符合條件的商品
              </div>
              <p className="text-sm mb-4">
                請嘗試更換貨號／關鍵字，或清除部分分類與標籤條件。
              </p>
              <Link
                href="/"
                className="inline-block px-4 py-2 rounded-lg bg-red-700 text-white text-sm font-semibold"
              >
                返回全部商品
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
              {catalog.items.map((item) => (
                <article
                  key={item.variantId}
                  className="bg-white rounded-xl border border-slate-200 hover:shadow-md transition flex flex-col overflow-hidden"
                >
                  <Link
                    href={`/products/${encodeURIComponent(item.slug)}`}
                    className="relative aspect-square bg-slate-50 p-2 flex items-center justify-center border-b border-slate-100"
                  >
                    {item.mediaUrl ? (
                      <img
                        src={item.mediaUrl}
                        alt={item.mediaAlt}
                        loading="lazy"
                        className="max-h-full max-w-full object-contain"
                      />
                    ) : (
                      <span className="text-xs text-slate-400">無商品圖</span>
                    )}
                    <span className="absolute top-2 left-2 text-[10px] font-mono bg-slate-900/85 text-white px-1.5 py-0.5 rounded">
                      {item.skuCode}
                    </span>
                    {item.status === "clearance" && (
                      <span className="absolute top-2 right-2 text-[10px] bg-amber-500 text-white font-bold px-1.5 py-0.5 rounded">
                        售完為止
                      </span>
                    )}
                  </Link>

                  <div className="p-3 flex-1 flex flex-col">
                    <div className="text-[11px] text-slate-400 mb-0.5 truncate">
                      {item.editionTitle ?? "常態目錄"}
                      {item.pageNumber ? ` · P.${item.pageNumber}` : ""}
                    </div>
                    <h3 className="font-bold text-sm text-slate-900 line-clamp-2 mb-1">
                      <Link
                        href={`/products/${encodeURIComponent(item.slug)}`}
                        className="hover:text-red-700 hover:underline"
                      >
                        {item.name}
                      </Link>
                    </h3>
                    <p className="text-xs text-slate-500 line-clamp-2 mb-3 flex-1">
                      {item.specsText || "—"}
                    </p>
                    <div className="pt-2 border-t border-slate-100 flex items-baseline justify-between gap-2">
                      {item.salePrice === null ? (
                        <span className="text-sm font-bold text-amber-700">
                          需詢價
                        </span>
                      ) : (
                        <span className="text-sm font-bold text-red-700">
                          ${item.salePrice.toLocaleString()}
                          <span className="text-[11px] font-normal text-slate-500">
                            /{item.unit}
                          </span>
                        </span>
                      )}
                      {!item.isDiscountEligible && (
                        <span className="text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                          不計滿額折
                        </span>
                      )}
                    </div>
                    <AddToQuoteButton
                      compact
                      disabled={item.status === "discontinued"}
                      item={{
                        variantId: item.variantId,
                        productSlug: item.slug,
                        skuCode: item.skuCode,
                        productName: item.name,
                        variantName: item.variantName,
                        unit: item.unit,
                        salePrice: item.salePrice,
                        isDiscountEligible: item.isDiscountEligible,
                        isOversizeShipping: item.isOversizeShipping,
                        minOrderQty: item.minOrderQty,
                        mediaUrl: item.mediaUrl,
                      }}
                    />
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Pagination preserving all active filters */}
          {catalog.totalPages > 1 && (
            <nav
              aria-label="商品列表分頁"
              className="mt-8 flex items-center justify-center gap-1.5 flex-wrap"
            >
              {catalog.page > 1 ? (
                <Link
                  href={buildUrl(currentParams, { page: catalog.page - 1 })}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium"
                >
                  ← 上一頁
                </Link>
              ) : (
                <span className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-100 text-slate-400 text-sm">
                  ← 上一頁
                </span>
              )}

              {pageNumbers[0] > 1 && (
                <>
                  <Link
                    href={buildUrl(currentParams, { page: 1 })}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm"
                  >
                    1
                  </Link>
                  {pageNumbers[0] > 2 && (
                    <span className="px-1.5 text-slate-400">…</span>
                  )}
                </>
              )}

              {pageNumbers.map((p) => (
                <Link
                  key={p}
                  href={buildUrl(currentParams, { page: p })}
                  aria-current={p === catalog.page ? "page" : undefined}
                  className={
                    p === catalog.page
                      ? "px-3 py-1.5 rounded-lg bg-red-700 text-white font-bold text-sm"
                      : "px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm"
                  }
                >
                  {p}
                </Link>
              ))}

              {pageNumbers[pageNumbers.length - 1] < catalog.totalPages && (
                <>
                  {pageNumbers[pageNumbers.length - 1] < catalog.totalPages - 1 && (
                    <span className="px-1.5 text-slate-400">…</span>
                  )}
                  <Link
                    href={buildUrl(currentParams, { page: catalog.totalPages })}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm"
                  >
                    {catalog.totalPages}
                  </Link>
                </>
              )}

              {catalog.page < catalog.totalPages ? (
                <Link
                  href={buildUrl(currentParams, { page: catalog.page + 1 })}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium"
                >
                  下一頁 →
                </Link>
              ) : (
                <span className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-100 text-slate-400 text-sm">
                  下一頁 →
                </span>
              )}
            </nav>
          )}
        </main>
      </div>

      <footer className="mt-auto border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-600">
          <div className="space-y-1">
            <div className="font-bold text-slate-900 text-sm">
              {COMPANY_INFO.name}
            </div>
            <div>
              TEL：{COMPANY_INFO.phones.join("、")}｜FAX：{COMPANY_INFO.fax}
            </div>
            <div>地址：{COMPANY_INFO.address}</div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              href={COMPANY_INFO.lineOfficialUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
            >
              LINE 官方帳號 {COMPANY_INFO.lineOfficialId}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
