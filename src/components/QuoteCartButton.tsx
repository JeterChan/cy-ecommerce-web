"use client";

import { useQuoteCart } from "@/components/QuoteCartProvider";

export function QuoteCartButton() {
  const { items, totalItemCount, openDrawer } = useQuoteCart();

  return (
    <button
      type="button"
      onClick={openDrawer}
      className="relative flex shrink-0 items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800"
    >
      <span>詢價車</span>
      <span className="rounded-full bg-red-600 px-1.5 py-0.5 font-mono text-[11px] leading-none text-white">
        {items.length > 0 ? totalItemCount : 0}
      </span>
    </button>
  );
}
