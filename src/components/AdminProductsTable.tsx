"use client";

import Link from "next/link";
import { useState } from "react";
import type { AdminProductRow, VariantStatus } from "@/lib/admin-products";

interface RowState {
  isActive: boolean;
  salePriceStr: string;
  listPriceStr: string;
  status: VariantStatus;
  isDiscountEligible: boolean;
  notes: string;
  saving: boolean;
  message: string | null;
  error: string | null;
}

function ProductRowEditor({ row }: { row: AdminProductRow }) {
  const [state, setState] = useState<RowState>({
    isActive: row.isActive,
    salePriceStr: row.salePrice !== null ? String(row.salePrice) : "",
    listPriceStr: row.listPrice !== null ? String(row.listPrice) : "",
    status: row.status,
    isDiscountEligible: row.isDiscountEligible,
    notes: row.notes,
    saving: false,
    message: null,
    error: null,
  });

  async function handleToggleActive() {
    const nextActive = !state.isActive;
    setState((s) => ({ ...s, saving: true, message: null, error: null }));
    try {
      const res = await fetch(`/api/admin/products/${row.productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: nextActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        setState((s) => ({
          ...s,
          saving: false,
          error: data.error || "切換上下架失敗",
        }));
        return;
      }
      setState((s) => ({
        ...s,
        isActive: nextActive,
        saving: false,
        message: nextActive ? "已上架" : "已下架",
      }));
    } catch {
      setState((s) => ({ ...s, saving: false, error: "網路連線異常" }));
    }
  }

  async function handleSaveVariant() {
    setState((s) => ({ ...s, saving: true, message: null, error: null }));
    const salePrice = state.salePriceStr.trim() === "" ? null : Number(state.salePriceStr);
    const listPrice = state.listPriceStr.trim() === "" ? null : Number(state.listPriceStr);

    try {
      const res = await fetch(`/api/admin/variants/${row.variantId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          salePrice,
          listPrice,
          status: state.status,
          isDiscountEligible: state.isDiscountEligible,
          notes: state.notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setState((s) => ({
          ...s,
          saving: false,
          error: data.error || "儲存失敗",
        }));
        return;
      }
      setState((s) => ({
        ...s,
        saving: false,
        message: "已儲存",
      }));
    } catch {
      setState((s) => ({ ...s, saving: false, error: "網路連線異常" }));
    }
  }

  return (
    <tr className={state.isActive ? "hover:bg-slate-50" : "bg-slate-100/70 opacity-75"}>
      <td className="px-3 py-3 align-top">
        <div className="font-mono font-bold text-slate-900">{row.skuCode}</div>
        <Link
          href={`/products/${encodeURIComponent(row.productSlug)}`}
          target="_blank"
          className="block font-semibold text-slate-800 hover:text-red-700 hover:underline"
        >
          {row.productName}
        </Link>
        {row.variantName && <div className="text-[11px] text-slate-500">{row.variantName}</div>}
        {row.editions.length > 0 && (
          <div className="mt-0.5 text-[10px] text-slate-400">{row.editions.join(" / ")}</div>
        )}
      </td>

      <td className="px-2 py-3 align-top whitespace-nowrap">
        <button
          type="button"
          disabled={state.saving}
          onClick={handleToggleActive}
          className={
            state.isActive
              ? "rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800 hover:bg-emerald-200"
              : "rounded-full bg-slate-200 px-2.5 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-300"
          }
        >
          {state.isActive ? "上架中" : "已下架"}
        </button>
      </td>

      <td className="px-2 py-3 align-top">
        <select
          value={state.status}
          onChange={(e) => setState((s) => ({ ...s, status: e.target.value as VariantStatus }))}
          className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
        >
          <option value="active">供應中</option>
          <option value="clearance">售完為止</option>
          <option value="out_of_stock">暫時缺貨</option>
          <option value="discontinued">已停產</option>
        </select>
      </td>

      <td className="px-2 py-3 align-top">
        <input
          type="number"
          min={0}
          step="1"
          placeholder="空白=需詢價"
          value={state.salePriceStr}
          onChange={(e) => setState((s) => ({ ...s, salePriceStr: e.target.value }))}
          className="w-24 rounded border border-slate-300 px-2 py-1 text-right text-xs"
        />
      </td>

      <td className="px-2 py-3 align-top">
        <input
          type="number"
          min={0}
          step="1"
          placeholder="定價"
          value={state.listPriceStr}
          onChange={(e) => setState((s) => ({ ...s, listPriceStr: e.target.value }))}
          className="w-24 rounded border border-slate-300 px-2 py-1 text-right text-xs"
        />
      </td>

      <td className="px-2 py-3 text-center align-top">
        <input
          type="checkbox"
          checked={state.isDiscountEligible}
          onChange={(e) => setState((s) => ({ ...s, isDiscountEligible: e.target.checked }))}
          aria-label="適用滿額折扣"
          className="h-4 w-4 accent-red-700"
        />
      </td>

      <td className="px-2 py-3 align-top">
        <input
          type="text"
          value={state.notes}
          onChange={(e) => setState((s) => ({ ...s, notes: e.target.value }))}
          placeholder="注意事項／備註"
          className="w-44 rounded border border-slate-300 px-2 py-1 text-xs"
        />
      </td>

      <td className="px-3 py-3 text-right align-top whitespace-nowrap">
        <button
          type="button"
          disabled={state.saving}
          onClick={handleSaveVariant}
          className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-50"
        >
          {state.saving ? "…" : "儲存"}
        </button>
        {state.message && (
          <div className="mt-1 text-[11px] font-semibold text-emerald-700">✓ {state.message}</div>
        )}
        {state.error && (
          <div className="mt-1 text-[11px] font-semibold text-rose-700">{state.error}</div>
        )}
      </td>
    </tr>
  );
}

export function AdminProductsTable({ rows }: { rows: AdminProductRow[] }) {
  if (rows.length === 0) {
    return (
      <div className="p-12 text-center text-sm text-slate-500">找不到符合條件的商品規格。</div>
    );
  }

  return (
    <table className="w-full border-collapse text-left text-xs">
      <thead>
        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
          <th className="px-3 py-3">貨號／品名／期別</th>
          <th className="px-2 py-3">上下架</th>
          <th className="px-2 py-3">規格狀態</th>
          <th className="px-2 py-3 text-right">售價 (空白=詢價)</th>
          <th className="px-2 py-3 text-right">定價</th>
          <th className="px-2 py-3 text-center">滿額折</th>
          <th className="px-2 py-3">備註</th>
          <th className="px-3 py-3 text-right">操作</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {rows.map((row) => (
          <ProductRowEditor key={row.variantId} row={row} />
        ))}
      </tbody>
    </table>
  );
}
