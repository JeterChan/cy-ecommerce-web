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
    <form onSubmit={handleSubmit} className="flex min-w-[220px] flex-1 gap-2">
      <div className="relative flex-1">
        <input
          type="search"
          name="q"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="輸入貨號（如 A-04、KM-0846、J-TFS）或商品名稱搜尋..."
          className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm focus:ring-2 focus:ring-red-600 focus:outline-none"
        />
        <span
          aria-hidden="true"
          className="absolute top-1/2 left-3 -translate-y-1/2 text-sm text-slate-400"
        >
          🔍
        </span>
      </div>
      <button
        type="submit"
        className="shrink-0 cursor-pointer rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800"
      >
        搜尋
      </button>
    </form>
  );
}
