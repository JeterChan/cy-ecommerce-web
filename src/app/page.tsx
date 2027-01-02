import Link from "next/link";
import { Suspense } from "react";
import { getDb } from "@/db";
import { formatCatalogCardTitle, getCatalogFilters, listCatalogProducts } from "@/lib/catalog";
import { CatalogSearchForm } from "@/components/CatalogSearchForm";
import { MobileCatalogFilterDrawer } from "@/components/MobileCatalogFilterDrawer";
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
    Boolean(q) || edition !== "all" || category !== "all" || activeTags.length > 0 || unpricedOnly;

  const attributeTags = filters.tags.filter((t) => t.tagGroup !== "festival");

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white shadow-xs">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
          <Link href="/" className="mr-2 flex shrink-0 items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-red-700 text-lg font-black text-white">
              駿
            </div>
            <div>
              <div className="text-lg leading-tight font-bold text-slate-900">
                {COMPANY_INFO.catalogTitle}
              </div>
              <div className="text-xs text-slate-500">LINE @066bmnnh｜訂購滿萬 96 折起</div>
            </div>
          </Link>

          <Suspense fallback={null}>
            <CatalogSearchForm initialQuery={q ?? ""} />
          </Suspense>

          <QuoteLookupButton />
          <QuoteCartButton />
        </div>

        {/* Catalog Edition Tabs */}
        <div className="border-t border-slate-200 bg-slate-100">
          <div className="mx-auto flex max-w-7xl gap-1.5 overflow-x-auto px-4 py-1.5">
            <Link
              href={buildUrl(currentParams, {
                edition: "all",
                category: "all",
                page: 1,
              })}
              className={
                edition === "all"
                  ? "rounded-md bg-red-700 px-3.5 py-1.5 text-sm font-bold whitespace-nowrap text-white shadow-xs"
                  : "rounded-md px-3.5 py-1.5 text-sm font-medium whitespace-nowrap text-slate-700 hover:bg-white"
              }
            >
              全部目錄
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
                    ? "rounded-md bg-red-700 px-3.5 py-1.5 text-sm font-bold whitespace-nowrap text-white shadow-xs"
                    : "rounded-md px-3.5 py-1.5 text-sm font-medium whitespace-nowrap text-slate-700 hover:bg-white"
                }
              >
                {ed.title}
              </Link>
            ))}
          </div>
        </div>
      </header>

      <div className="mx-auto flex w-full max-w-7xl flex-1 items-start gap-6 px-4 py-6">
        {/* Left Sidebar: Attribute Tags + Category Tree */}
        <aside className="sticky top-32 hidden w-64 shrink-0 space-y-4 md:block">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-2.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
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
                        ? "flex items-center gap-2 rounded-md bg-red-50 px-2.5 py-1.5 font-semibold text-red-700"
                        : "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-slate-700 hover:bg-slate-50"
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
                    ? "flex items-center gap-2 rounded-md bg-amber-50 px-2.5 py-1.5 font-semibold text-amber-800"
                    : "flex items-center gap-2 rounded-md px-2.5 py-1.5 text-slate-700 hover:bg-slate-50"
                }
              >
                <span>{unpricedOnly ? "☑" : "☐"}</span>
                <span>僅看未標價需詢價</span>
              </Link>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h2 className="mb-2.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
              商品分類（{filters.categories.length}）
            </h2>
            <div className="max-h-[55vh] space-y-1 overflow-y-auto pr-1 text-sm">
              <Link
                href={buildUrl(currentParams, { category: "all", page: 1 })}
                className={
                  category === "all"
                    ? "block rounded-md bg-red-50 px-2.5 py-1.5 font-bold text-red-700"
                    : "block rounded-md px-2.5 py-1.5 text-slate-700 hover:bg-slate-50"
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
                      ? "flex items-center justify-between rounded-md bg-red-50 px-2.5 py-1.5 font-bold text-red-700"
                      : "flex items-center justify-between rounded-md px-2.5 py-1.5 text-slate-700 hover:bg-slate-50"
                  }
                >
                  <span className="truncate pr-2">{cat.parentId ? `└ ${cat.name}` : cat.name}</span>
                  <span className="shrink-0 text-xs text-slate-400">{cat.productCount}</span>
                </Link>
              ))}
            </div>
          </div>
        </aside>

        {/* Main Product Grid */}
        <main className="min-w-0 flex-1">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
            <MobileCatalogFilterDrawer
              attributeTags={attributeTags}
              categories={filters.categories}
              q={q}
              edition={edition}
              category={category}
              activeTags={activeTags}
              unpricedOnly={unpricedOnly}
              hasAnyFilter={hasAnyFilter}
            />
            <div>
              符合條件共{" "}
              <span className="font-bold text-slate-900">{catalog.total.toLocaleString()}</span>{" "}
              項（第 <span className="font-bold text-slate-900">{catalog.page}</span> /{" "}
              {catalog.totalPages} 頁，每頁 20 筆）
            </div>
            {hasAnyFilter && (
              <Link href="/" className="text-xs font-semibold text-red-700 hover:underline">
                ✕ 清除全部篩選
              </Link>
            )}
          </div>

          {catalog.items.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-slate-500">
              <div className="mb-1 text-base font-semibold text-slate-700">
                找不到符合條件的商品
              </div>
              <p className="mb-4 text-sm">請嘗試更換貨號／關鍵字，或清除部分分類與標籤條件。</p>
              <Link
                href="/"
                className="inline-block rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white"
              >
                返回全部商品
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {catalog.items.map((item) => (
                <article
                  key={item.variantId}
                  className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:shadow-md"
                >
                  <Link
                    href={`/products/${encodeURIComponent(item.slug)}`}
                    className="relative flex aspect-square items-center justify-center border-b border-slate-100 bg-slate-50 p-2"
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
                    <span className="absolute top-2 left-2 rounded bg-slate-900/85 px-1.5 py-0.5 font-mono text-xs text-white">
                      {item.skuCode}
                    </span>
                    {item.status === "clearance" && (
                      <span className="absolute top-2 right-2 rounded bg-amber-500 px-1.5 py-0.5 text-xs font-bold text-white">
                        售完為止
                      </span>
                    )}
                  </Link>

                  <div className="flex flex-1 flex-col p-3">
                    <div className="mb-0.5 truncate text-xs text-slate-400">
                      {item.editionTitle ?? "常態目錄"}
                      {item.pageNumber ? ` · P.${item.pageNumber}` : ""}
                    </div>
                    <h3 className="mb-1 line-clamp-2 text-sm font-bold text-slate-900">
                      <Link
                        href={`/products/${encodeURIComponent(item.slug)}`}
                        className="hover:text-red-700 hover:underline"
                      >
                        {formatCatalogCardTitle(item.name, item.variantName)}
                      </Link>
                    </h3>
                    <p className="mb-3 line-clamp-2 flex-1 text-xs text-slate-500">
                      {item.specsText || "—"}
                    </p>
                    <div className="flex items-baseline justify-between gap-2 border-t border-slate-100 pt-2">
                      {item.salePrice === null ? (
                        <span className="text-base font-bold text-amber-700">需詢價</span>
                      ) : (
                        <span className="text-base font-bold text-red-700">
                          ${item.salePrice.toLocaleString()}
                          <span className="text-xs font-normal text-slate-500">/{item.unit}</span>
                        </span>
                      )}
                      {!item.isDiscountEligible && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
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
              className="mt-8 flex flex-wrap items-center justify-center gap-1.5"
            >
              {catalog.page > 1 ? (
                <Link
                  href={buildUrl(currentParams, { page: catalog.page - 1 })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
                >
                  ← 上一頁
                </Link>
              ) : (
                <span className="rounded-lg border border-slate-200 bg-slate-100 px-3 py-1.5 text-sm text-slate-400">
                  ← 上一頁
                </span>
              )}

              {pageNumbers[0] > 1 && (
                <>
                  <Link
                    href={buildUrl(currentParams, { page: 1 })}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
                  >
                    1
                  </Link>
                  {pageNumbers[0] > 2 && <span className="px-1.5 text-slate-400">…</span>}
                </>
              )}

              {pageNumbers.map((p) => (
                <Link
                  key={p}
                  href={buildUrl(currentParams, { page: p })}
                  aria-current={p === catalog.page ? "page" : undefined}
                  className={
                    p === catalog.page
                      ? "rounded-lg bg-red-700 px-3 py-1.5 text-sm font-bold text-white"
                      : "rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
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
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
                  >
                    {catalog.totalPages}
                  </Link>
                </>
              )}

              {catalog.page < catalog.totalPages ? (
                <Link
                  href={buildUrl(currentParams, { page: catalog.page + 1 })}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
                >
                  下一頁 →
                </Link>
              ) : (
                <span className="rounded-lg border border-slate-200 bg-slate-100 px-3 py-1.5 text-sm text-slate-400">
                  下一頁 →
                </span>
              )}
            </nav>
          )}
        </main>
      </div>

      <footer className="mt-auto border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-4 px-4 py-6 text-xs text-slate-600 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="text-sm font-bold text-slate-900">{COMPANY_INFO.name}</div>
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
              className="rounded-lg bg-emerald-600 px-3.5 py-2 font-bold text-white hover:bg-emerald-700"
            >
              LINE 官方帳號 {COMPANY_INFO.lineOfficialId}
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
