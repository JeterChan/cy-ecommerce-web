"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

export function CatalogSearchForm({ initialQuery }: { initialQuery: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [value, setValue] = useState(initialQuery);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const next = new URLSearchParams(searchParams.toString());
    const trimmed = value.trim();
    if (trimmed) {
      next.set("q", trimmed);
    } else {
      next.delete("q");
    }
    next.delete("page");
    const qs = next.toString();
    router.push(qs ? `/?${qs}` : "/");
  }

  return (
    <form onSubmit={handleSubmit} className="flex-1 min-w-[220px] flex gap-2">
      <div className="relative flex-1">
        <input
          type="search"
          name="q"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="輸入貨號（如 A-04、KM-0846、J-TFS）或商品名稱搜尋..."
          className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:ring-2 focus:ring-red-600 focus:outline-none bg-white"
        />
        <span
          aria-hidden="true"
          className="absolute left-3 top-2.5 text-slate-400 text-sm"
        >
          🔍
        </span>
      </div>
      <button
        type="submit"
        className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-sm font-semibold shrink-0 cursor-pointer"
      >
        搜尋
      </button>
    </form>
  );
}
