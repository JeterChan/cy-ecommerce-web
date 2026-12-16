"use client";

import { useState } from "react";
import {
  useQuoteCart,
  type AddableQuoteItem,
} from "@/components/QuoteCartProvider";

interface AddToQuoteButtonProps {
  item: AddableQuoteItem;
  quantity?: number;
  disabled?: boolean;
  compact?: boolean;
}

export function AddToQuoteButton({
  item,
  quantity,
  disabled = false,
  compact = false,
}: AddToQuoteButtonProps) {
  const { addItem, openDrawer } = useQuoteCart();
  const [justAdded, setJustAdded] = useState(false);

  function handleAdd() {
    addItem(item, quantity);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1400);
  }

  if (compact) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={handleAdd}
        className="w-full mt-2 py-1.5 rounded-lg border border-red-700 text-red-700 hover:bg-red-700 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed text-xs font-bold transition"
      >
        {disabled ? "已停產" : justAdded ? "✓ 已加入詢價車" : "+ 加入詢價"}
      </button>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={disabled}
        onClick={handleAdd}
        className="px-5 py-2.5 rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold shadow-xs"
      >
        {disabled ? "此規格已停產" : justAdded ? "✓ 已加入詢價車" : "+ 加入詢價車"}
      </button>
      {justAdded && (
        <button
          type="button"
          onClick={openDrawer}
          className="px-3.5 py-2.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100"
        >
          立即查看詢價車 →
        </button>
      )}
    </div>
  );
}
