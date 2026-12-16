"use client";

import { useQuoteCart } from "@/components/QuoteCartProvider";

export function QuoteCartButton() {
  const { items, totalItemCount, openDrawer } = useQuoteCart();

  return (
    <button
      type="button"
      onClick={openDrawer}
      className="relative px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-2 shrink-0"
    >
      <span>詢價車</span>
      <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[11px] font-mono leading-none">
        {items.length > 0 ? totalItemCount : 0}
      </span>
    </button>
  );
}
