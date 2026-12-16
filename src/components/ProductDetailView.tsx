"use client";

import Link from "next/link";
import { useState } from "react";
import type { ProductDetail } from "@/lib/product-detail";
import { AddToQuoteButton } from "@/components/AddToQuoteButton";

const STATUS_LABELS: Record<
  ProductDetail["variants"][number]["status"],
  { label: string; className: string }
> = {
  active: { label: "供應中", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  clearance: { label: "售完為止", className: "bg-amber-50 text-amber-800 border-amber-200" },
  out_of_stock: { label: "暫時缺貨", className: "bg-rose-50 text-rose-700 border-rose-200" },
  discontinued: { label: "已停產", className: "bg-slate-100 text-slate-500 border-slate-200" },
};

export function ProductDetailView({ product }: { product: ProductDetail }) {
  const [selectedVariantId, setSelectedVariantId] = useState<string>(
    product.variants[0]?.id ?? "",
  );
  const [selectedMediaId, setSelectedMediaId] = useState<string>(
    product.media[0]?.id ?? "",
  );
  const [qty, setQty] = useState<number>(product.variants[0]?.minOrderQty ?? 1);

  const activeVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];

  const activeMedia =
    product.media.find((m) => m.id === selectedMediaId) ??
    product.media.find((m) => m.variantId === activeVariant?.id) ??
    product.media[0];

  function handleSelectVariant(variantId: string) {
    setSelectedVariantId(variantId);
    const nextVariant = product.variants.find((v) => v.id === variantId);
    if (nextVariant) {
      setQty(nextVariant.minOrderQty);
    }
    const variantMedia = product.media.find((m) => m.variantId === variantId);
    if (variantMedia) {
      setSelectedMediaId(variantMedia.id);
    }
  }

  const hasDimensions =
    activeVariant &&
    (activeVariant.lengthCm !== null ||
      activeVariant.widthCm !== null ||
      activeVariant.heightCm !== null);

  const dimensionSum =
    activeVariant &&
    activeVariant.lengthCm !== null &&
    activeVariant.widthCm !== null &&
    activeVariant.heightCm !== null
      ? activeVariant.lengthCm + activeVariant.widthCm + activeVariant.heightCm
      : null;

  const specEntries = activeVariant
    ? Object.entries(activeVariant.specsJson ?? {}).filter(
        ([, val]) => val !== null && val !== undefined && String(val).trim() !== "",
      )
    : [];

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      {/* Breadcrumb */}
      <nav aria-label="麵包屑導覽" className="text-xs text-slate-500 mb-5 flex flex-wrap items-center gap-1.5">
        <Link href="/" className="hover:text-red-700 hover:underline">
          首頁目錄
        </Link>
        {product.categories[0] && (
          <>
            <span>/</span>
            <Link
              href={`/?category=${encodeURIComponent(product.categories[0].slug)}`}
              className="hover:text-red-700 hover:underline"
            >
              {product.categories[0].name}
            </Link>
          </>
        )}
        <span>/</span>
        <span className="text-slate-700 font-medium">{product.name}</span>
      </nav>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Media Asset Gallery */}
        <div className="lg:col-span-5 space-y-3">
          <div className="aspect-square rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-center p-4 overflow-hidden">
            {activeMedia ? (
              <img
                src={activeMedia.url}
                alt={activeMedia.altText}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <span className="text-sm text-slate-400">暫無商品圖片</span>
            )}
          </div>

          {product.media.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {product.media.map((m) => {
                const isSelected = activeMedia?.id === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedMediaId(m.id)}
                    className={
                      isSelected
                        ? "w-16 h-16 shrink-0 rounded-lg border-2 border-red-700 bg-slate-50 p-1 flex items-center justify-center"
                        : "w-16 h-16 shrink-0 rounded-lg border border-slate-200 bg-slate-50 p-1 flex items-center justify-center hover:border-slate-400"
                    }
                  >
                    <img
                      src={m.url}
                      alt={m.altText}
                      className="max-h-full max-w-full object-contain"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Product Info & Variant Selector */}
        <div className="lg:col-span-7 flex flex-col">
          {/* Categories & Tags */}
          <div className="flex flex-wrap gap-1.5 mb-2">
            {product.categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/?category=${encodeURIComponent(cat.slug)}`}
                className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700 hover:bg-red-50 hover:text-red-700"
              >
                {cat.name}
              </Link>
            ))}
            {product.tags.map((tag) => (
              <Link
                key={tag.id}
                href={`/?tags=${encodeURIComponent(tag.slug)}`}
                className="text-xs px-2 py-0.5 rounded bg-red-50 text-red-700"
              >
                #{tag.name}
              </Link>
            ))}
          </div>

          <h1 className="text-2xl font-bold text-slate-900 leading-snug">
            {product.name}
          </h1>
          {product.subtitle && (
            <p className="text-sm text-slate-500 mt-1">{product.subtitle}</p>
          )}

          {activeVariant && (
            <>
              {/* Active Variant SKU & Status */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs bg-slate-900 text-white px-2 py-1 rounded">
                  貨號 {activeVariant.skuCode}
                </span>
                <span
                  className={`text-xs font-semibold px-2 py-0.5 rounded border ${
                    STATUS_LABELS[activeVariant.status].className
                  }`}
                >
                  {STATUS_LABELS[activeVariant.status].label}
                </span>
                {activeVariant.variantName && (
                  <span className="text-xs text-slate-600">
                    規格：{activeVariant.variantName}
                  </span>
                )}
              </div>

              {/* Price Block */}
              <div className="mt-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
                {activeVariant.salePrice === null ? (
                  <div>
                    <div className="text-xl font-bold text-amber-700">
                      需詢價（未標價）
                    </div>
                    <p className="text-xs text-slate-600 mt-1">
                      此規格價格未公開，加入詢價單送出後由駿英業主人工補價並回覆正式報價單。
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-baseline gap-3">
                    <div className="text-2xl font-black text-red-700">
                      NT$ {activeVariant.salePrice.toLocaleString()}
                      <span className="text-sm font-normal text-slate-500 ml-1">
                        / {activeVariant.unit}
                      </span>
                    </div>
                    {activeVariant.listPrice !== null &&
                      activeVariant.listPrice > activeVariant.salePrice && (
                        <span className="text-sm text-slate-400 line-through">
                          定價 NT$ {activeVariant.listPrice.toLocaleString()}
                        </span>
                      )}
                  </div>
                )}
                <div className="mt-2 text-xs text-slate-500">
                  最低訂購量：{activeVariant.minOrderQty} {activeVariant.unit}
                  {activeVariant.isDiscountEligible
                    ? " · 適用滿萬 96 折起階梯優惠（滿 12 萬最高 8 折）"
                    : " · 不計入滿額階梯折扣"}
                </div>
              </div>

              {/* Warnings / Operational Notices */}
              {(activeVariant.isOversizeShipping ||
                !activeVariant.isDiscountEligible ||
                activeVariant.isRandomStyle ||
                activeVariant.isMadeToOrder ||
                activeVariant.status === "clearance") && (
                <div className="mt-4 space-y-2">
                  {activeVariant.isOversizeShipping && (
                    <div className="text-xs rounded-lg border border-amber-300 bg-amber-50 text-amber-900 px-3 py-2">
                      <strong>超材運費提醒：</strong>
                      此規格長＋寬＋高
                      {dimensionSum !== null ? `（合計 ${dimensionSum} cm）` : ""}
                      超過 150 cm，屬大型／超材商品，運費將由業主於正式報價單另行評估。
                    </div>
                  )}
                  {!activeVariant.isDiscountEligible && (
                    <div className="text-xs rounded-lg border border-slate-300 bg-slate-100 text-slate-700 px-3 py-2">
                      <strong>折扣排除說明：</strong>
                      此規格（如電器、擴大機、垃圾車或高單價品項）不計入滿額折扣累計金額。
                    </div>
                  )}
                  {activeVariant.isRandomStyle && (
                    <div className="text-xs rounded-lg border border-sky-200 bg-sky-50 text-sky-900 px-3 py-2">
                      <strong>出貨說明：</strong>本品項採隨機款式出貨，恕不挑款。
                    </div>
                  )}
                  {activeVariant.isMadeToOrder && (
                    <div className="text-xs rounded-lg border border-purple-200 bg-purple-50 text-purple-900 px-3 py-2">
                      <strong>訂製商品：</strong>確認正式報價單後方安排製作與交期。
                    </div>
                  )}
                  {activeVariant.status === "clearance" && (
                    <div className="text-xs rounded-lg border border-amber-200 bg-amber-50 text-amber-900 px-3 py-2">
                      <strong>清倉特惠：</strong>數量有限，售完為止。
                    </div>
                  )}
                </div>
              )}

              {/* Variant Switcher */}
              {product.variants.length > 1 && (
                <div className="mt-5">
                  <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                    選擇規格（共 {product.variants.length} 款）
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {product.variants.map((v) => {
                      const isSelected = v.id === activeVariant.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => handleSelectVariant(v.id)}
                          className={
                            isSelected
                              ? "px-3 py-2 rounded-lg border-2 border-red-700 bg-red-50 text-left text-xs"
                              : "px-3 py-2 rounded-lg border border-slate-200 bg-white hover:border-slate-400 text-left text-xs"
                          }
                        >
                          <div className="font-mono font-bold text-slate-900">
                            {v.skuCode}
                          </div>
                          <div className="text-slate-600">
                            {v.variantName || v.unit}
                            {" · "}
                            {v.salePrice === null
                              ? "需詢價"
                              : `$${v.salePrice.toLocaleString()}`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Full Specifications */}
              <div className="mt-6 pt-5 border-t border-slate-200">
                <h2 className="text-sm font-bold text-slate-900 mb-3">
                  商品規格與詳細資訊
                </h2>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-sm">
                  <div className="flex justify-between sm:block border-b border-slate-100 pb-1.5">
                    <dt className="text-xs text-slate-500">完整規格</dt>
                    <dd className="text-slate-800 font-medium">
                      {activeVariant.specsText || "—"}
                    </dd>
                  </div>
                  {hasDimensions && (
                    <div className="flex justify-between sm:block border-b border-slate-100 pb-1.5">
                      <dt className="text-xs text-slate-500">包裝／商品尺寸（cm）</dt>
                      <dd className="text-slate-800 font-medium">
                        {[
                          activeVariant.lengthCm !== null
                            ? `長 ${activeVariant.lengthCm}`
                            : null,
                          activeVariant.widthCm !== null
                            ? `寬 ${activeVariant.widthCm}`
                            : null,
                          activeVariant.heightCm !== null
                            ? `高 ${activeVariant.heightCm}`
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" × ")}{" "}
                        cm
                      </dd>
                    </div>
                  )}
                  {specEntries.map(([key, val]) => (
                    <div
                      key={key}
                      className="flex justify-between sm:block border-b border-slate-100 pb-1.5"
                    >
                      <dt className="text-xs text-slate-500">{key}</dt>
                      <dd className="text-slate-800 font-medium">{String(val)}</dd>
                    </div>
                  ))}
                </dl>

                {activeVariant.notes && (
                  <div className="mt-3 text-xs text-slate-600 bg-slate-50 rounded-lg p-3 border border-slate-100">
                    <span className="font-semibold text-slate-700">備註：</span>
                    {activeVariant.notes}
                  </div>
                )}

                {product.description && (
                  <p className="mt-3 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                    {product.description}
                  </p>
                )}
              </div>

              {/* Catalog Edition Appearances */}
              {activeVariant.editions.length > 0 && (
                <div className="mt-5 pt-4 border-t border-slate-200">
                  <h2 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                    EDM 刊登期別紀錄
                  </h2>
                  <div className="flex flex-wrap gap-2">
                    {activeVariant.editions.map((ed, idx) => (
                      <Link
                        key={`${ed.editionCode}-${idx}`}
                        href={`/?edition=${encodeURIComponent(ed.editionCode)}`}
                        className="text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:border-red-300 hover:bg-red-50 text-slate-700"
                      >
                        <span className="font-semibold">{ed.editionTitle}</span>
                        {ed.pageNumber ? ` · P.${ed.pageNumber}` : ""}
                        {ed.editionProductCode ? ` · 刊登號 ${ed.editionProductCode}` : ""}
                        {ed.editionPriceText ? ` · ${ed.editionPriceText}` : ""}
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {/* Add to Quote CTA */}
              <div className="mt-6 pt-5 border-t border-slate-200 space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold text-slate-600">
                      數量
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setQty((q) => Math.max(activeVariant.minOrderQty, q - 1))
                      }
                      disabled={qty <= activeVariant.minOrderQty}
                      className="w-8 h-9 rounded-lg border border-slate-300 text-sm font-bold disabled:opacity-40 hover:bg-slate-50"
                      aria-label="減少數量"
                    >
                      −
                    </button>
                    <input
                      type="number"
                      min={activeVariant.minOrderQty}
                      value={qty}
                      onChange={(e) =>
                        setQty(
                          Math.max(
                            activeVariant.minOrderQty,
                            Number.parseInt(e.target.value, 10) ||
                              activeVariant.minOrderQty,
                          ),
                        )
                      }
                      className="w-16 h-9 text-center text-sm border border-slate-300 rounded-lg"
                      aria-label="加入詢價數量"
                    />
                    <button
                      type="button"
                      onClick={() => setQty((q) => q + 1)}
                      className="w-8 h-9 rounded-lg border border-slate-300 text-sm font-bold hover:bg-slate-50"
                      aria-label="增加數量"
                    >
                      +
                    </button>
                  </div>

                  <AddToQuoteButton
                    disabled={activeVariant.status === "discontinued"}
                    quantity={qty}
                    item={{
                      variantId: activeVariant.id,
                      productSlug: product.slug,
                      skuCode: activeVariant.skuCode,
                      productName: product.name,
                      variantName: activeVariant.variantName,
                      unit: activeVariant.unit,
                      salePrice: activeVariant.salePrice,
                      isDiscountEligible: activeVariant.isDiscountEligible,
                      isOversizeShipping: activeVariant.isOversizeShipping,
                      minOrderQty: activeVariant.minOrderQty,
                      mediaUrl: activeMedia?.url ?? "",
                    }}
                  />
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href="/"
                    className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    ← 返回商品目錄
                  </Link>
                  <div className="text-xs text-slate-500">
                    LINE 官方帳號：
                    <span className="font-mono font-semibold text-slate-700">
                      @066bmnnh
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
