"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

interface AttributeTagOption {
  id: string;
  name: string;
  slug: string;
}

interface CategoryOption {
  id: string;
  parentId: string | null;
  name: string;
  slug: string;
  productCount: number;
}

interface MobileCatalogFilterDrawerProps {
  attributeTags: AttributeTagOption[];
  categories: CategoryOption[];
  q?: string;
  edition: string;
  category: string;
  activeTags: string[];
  unpricedOnly: boolean;
  hasAnyFilter: boolean;
}

interface CatalogUrlParams {
  q?: string;
  edition?: string;
  category?: string;
  tags?: string[];
  unpriced?: boolean;
}

function buildCatalogUrl(base: CatalogUrlParams, patch: Partial<CatalogUrlParams>): string {
  const merged = { ...base, ...patch };
  const sp = new URLSearchParams();
  if (merged.q?.trim()) sp.set("q", merged.q.trim());
  if (merged.edition && merged.edition !== "all") sp.set("edition", merged.edition);
  if (merged.category && merged.category !== "all") sp.set("category", merged.category);
  if (merged.tags && merged.tags.length > 0) sp.set("tags", merged.tags.join(","));
  if (merged.unpriced) sp.set("unpriced", "1");
  const qs = sp.toString();
  return qs ? `/?${qs}` : "/";
}

export function MobileCatalogFilterDrawer({
  attributeTags,
  categories,
  q,
  edition,
  category,
  activeTags,
  unpricedOnly,
  hasAnyFilter,
}: MobileCatalogFilterDrawerProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  const activeFilterCount =
    (category !== "all" ? 1 : 0) + activeTags.length + (unpricedOnly ? 1 : 0);

  const currentParams: CatalogUrlParams = {
    q,
    edition,
    category,
    tags: activeTags,
    unpriced: unpricedOnly,
  };

  function closeDrawer() {
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 shadow-xs hover:bg-slate-50 md:hidden"
      >
        <span>篩選／分類</span>
        {activeFilterCount > 0 && (
          <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-red-700 px-1.5 py-0.5 text-xs leading-none font-bold text-white">
            {activeFilterCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="篩選與商品分類"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              closeDrawer();
            }
          }}
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[1px]"
        >
          <div className="flex h-full w-[85vw] max-w-xs flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
              <h2 className="text-base font-bold text-slate-900">篩選與分類</h2>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="關閉篩選"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-lg text-slate-500 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-4">
              <section>
                <h3 className="mb-2 text-xs font-bold tracking-wider text-slate-500 uppercase">
                  屬性快速篩選
                </h3>
                <div className="space-y-1.5 text-sm">
                  {attributeTags.map((tag) => {
                    const isSelected = activeTags.includes(tag.slug);
                    const nextTags = isSelected
                      ? activeTags.filter((s) => s !== tag.slug)
                      : [...activeTags, tag.slug];
                    return (
                      <Link
                        key={tag.id}
                        href={buildCatalogUrl(currentParams, { tags: nextTags })}
                        onClick={closeDrawer}
                        className={
                          isSelected
                            ? "flex items-center gap-2 rounded-md bg-red-50 px-2.5 py-2 font-semibold text-red-700"
                            : "flex items-center gap-2 rounded-md px-2.5 py-2 text-slate-700 hover:bg-slate-50"
                        }
                      >
                        <span>{isSelected ? "☑" : "☐"}</span>
                        <span>{tag.name}</span>
                      </Link>
                    );
                  })}

                  <Link
                    href={buildCatalogUrl(currentParams, { unpriced: !unpricedOnly })}
                    onClick={closeDrawer}
                    className={
                      unpricedOnly
                        ? "flex items-center gap-2 rounded-md bg-amber-50 px-2.5 py-2 font-semibold text-amber-800"
                        : "flex items-center gap-2 rounded-md px-2.5 py-2 text-slate-700 hover:bg-slate-50"
                    }
                  >
                    <span>{unpricedOnly ? "☑" : "☐"}</span>
                    <span>僅看未標價需詢價</span>
                  </Link>
                </div>
              </section>

              <section>
                <h3 className="mb-2 text-xs font-bold tracking-wider text-slate-500 uppercase">
                  商品分類（{categories.length}）
                </h3>
                <div className="space-y-1 text-sm">
                  <Link
                    href={buildCatalogUrl(currentParams, { category: "all" })}
                    onClick={closeDrawer}
                    className={
                      category === "all"
                        ? "block rounded-md bg-red-50 px-2.5 py-2 font-bold text-red-700"
                        : "block rounded-md px-2.5 py-2 text-slate-700 hover:bg-slate-50"
                    }
                  >
                    全部分類
                  </Link>
                  {categories.map((cat) => (
                    <Link
                      key={cat.id}
                      href={buildCatalogUrl(currentParams, { category: cat.slug })}
                      onClick={closeDrawer}
                      className={
                        category === cat.slug
                          ? "flex items-center justify-between rounded-md bg-red-50 px-2.5 py-2 font-bold text-red-700"
                          : "flex items-center justify-between rounded-md px-2.5 py-2 text-slate-700 hover:bg-slate-50"
                      }
                    >
                      <span className="truncate pr-2">
                        {cat.parentId ? `└ ${cat.name}` : cat.name}
                      </span>
                      <span className="shrink-0 text-xs text-slate-400">{cat.productCount}</span>
                    </Link>
                  ))}
                </div>
              </section>
            </div>

            <div className="border-t border-slate-200 p-4">
              <Link
                href="/"
                onClick={closeDrawer}
                className={
                  hasAnyFilter
                    ? "block w-full rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-center text-sm font-semibold text-red-700 hover:bg-red-100"
                    : "block w-full rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-center text-sm font-semibold text-slate-600 hover:bg-slate-50"
                }
              >
                清除全部篩選
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
