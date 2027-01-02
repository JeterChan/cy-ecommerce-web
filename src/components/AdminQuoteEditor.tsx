"use client";

import Link from "next/link";
import { useState } from "react";
import type { AdminQuoteDetail } from "@/lib/admin-quotes";
import { calculateQuoteTotals } from "@/lib/quote-pricing";
import type { PaymentMethod, QuoteStatus } from "@/lib/quotes";

const STATUS_LABELS: Record<QuoteStatus, string> = {
  draft: "草稿",
  submitted: "待業主報價",
  quoted: "已正式報價（待確認）",
  accepted: "客戶已確認",
  expired: "已逾期",
  cancelled: "已取消",
};

interface EditableLineItem {
  id: string;
  skuCodeSnapshot: string;
  productNameSnapshot: string;
  variantNameSnapshot: string;
  unitSnapshot: string;
  isDiscountEligibleSnapshot: boolean;
  quantity: number;
  unitPriceStr: string;
  addonFeeStr: string;
  customRequest: string;
}

export function AdminQuoteEditor({ initialQuote }: { initialQuote: AdminQuoteDetail }) {
  const [quote, setQuote] = useState<AdminQuoteDetail>(initialQuote);
  const [items, setItems] = useState<EditableLineItem[]>(() =>
    initialQuote.items.map((item) => ({
      id: item.id,
      skuCodeSnapshot: item.skuCodeSnapshot,
      productNameSnapshot: item.productNameSnapshot,
      variantNameSnapshot: item.variantNameSnapshot,
      unitSnapshot: item.unitSnapshot,
      isDiscountEligibleSnapshot: item.isDiscountEligibleSnapshot,
      quantity: item.quantity,
      unitPriceStr: item.unitPrice !== null ? String(item.unitPrice) : "",
      addonFeeStr: String(item.addonFee ?? 0),
      customRequest: item.customRequest,
    })),
  );

  const [shippingFeeStr, setShippingFeeStr] = useState(String(initialQuote.shippingFee ?? 0));
  const [extraFeeStr, setExtraFeeStr] = useState(String(initialQuote.extraFee ?? 0));
  const [discountOverrideStr, setDiscountOverrideStr] = useState(
    initialQuote.discountRateOverride !== null ? String(initialQuote.discountRateOverride) : "",
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "">(
    initialQuote.paymentMethod ?? "",
  );
  const [validUntil, setValidUntil] = useState(initialQuote.validUntil ?? "");
  const [internalNotes, setInternalNotes] = useState(initialQuote.internalNotes);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const shippingFeeNum = Number(shippingFeeStr) || 0;
  const extraFeeNum = Number(extraFeeStr) || 0;

  const liveTotals = calculateQuoteTotals(
    items.map((item) => ({
      unitPrice: item.unitPriceStr.trim() === "" ? null : Number(item.unitPriceStr),
      quantity: item.quantity,
      isDiscountEligible: item.isDiscountEligibleSnapshot,
      addonFee: Number(item.addonFeeStr) || 0,
    })),
    { shippingFee: shippingFeeNum, extraFee: extraFeeNum },
  );

  const overrideRate = discountOverrideStr.trim() !== "" ? Number(discountOverrideStr) : null;
  const effectiveDiscountRate =
    overrideRate && overrideRate > 0 && overrideRate <= 1 ? overrideRate : liveTotals.discountRate;
  const effectiveDiscountAmount = Math.round(
    liveTotals.subtotalEligible * (1 - effectiveDiscountRate),
  );
  const effectiveTotal =
    liveTotals.subtotalEligible -
    effectiveDiscountAmount +
    liveTotals.subtotalIneligible +
    shippingFeeNum +
    extraFeeNum;

  function updateItemField(id: string, patch: Partial<EditableLineItem>) {
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  async function handleSave(options?: {
    targetStatus?: QuoteStatus;
    sendQuoteNotification?: boolean;
  }) {
    const targetStatus = options?.targetStatus;
    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);

    try {
      const res = await fetch(`/api/admin/quotes/${quote.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: targetStatus ?? quote.status,
          sendQuoteNotification: options?.sendQuoteNotification ?? false,
          shippingFee: shippingFeeNum,
          extraFee: extraFeeNum,
          discountRateOverride:
            discountOverrideStr.trim() === "" ? null : Number(discountOverrideStr),
          paymentMethod: paymentMethod || null,
          validUntil: validUntil || null,
          internalNotes,
          items: items.map((item) => ({
            id: item.id,
            quantity: item.quantity,
            unitPrice: item.unitPriceStr.trim() === "" ? null : Number(item.unitPriceStr),
            addonFee: Number(item.addonFeeStr) || 0,
            customRequest: item.customRequest,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "更新失敗，請檢查輸入欄位");
        return;
      }

      const updated = data as AdminQuoteDetail;
      setQuote(updated);
      setDiscountOverrideStr(
        updated.discountRateOverride !== null ? String(updated.discountRateOverride) : "",
      );
      setValidUntil(updated.validUntil ?? "");
      setSuccessMsg(
        targetStatus
          ? `已更新報價單並切換狀態為「${STATUS_LABELS[updated.status]}」`
          : "已儲存報價單修改並重新計算金額",
      );
    } catch {
      setErrorMsg("網路連線異常，請稍後再試");
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyShareLink() {
    const url = `${window.location.origin}/quotes/${quote.shareToken}`;
    await navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  }

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/quotes" className="text-xs text-slate-500 hover:text-red-700">
            ← 返回報價單列表
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-xl font-black text-slate-900">{quote.quoteNumber}</h1>
            <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white">
              {STATUS_LABELS[quote.status]}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
          >
            {copiedLink ? "✓ 已複製報價單連結" : "複製報價單連結"}
          </button>
          <Link
            href={`/quotes/${quote.shareToken}`}
            target="_blank"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            開啟客戶預覽頁 ↗
          </Link>
          <Link
            href={`/quotes/${quote.shareToken}?format=classic`}
            target="_blank"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            傳統訂購單格式 ↗
          </Link>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          ✓ {successMsg}
        </div>
      )}

      {/* Customer Snapshot Card */}
      <section className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-white p-5 text-xs md:grid-cols-3">
        <div className="space-y-1">
          <div className="font-semibold text-slate-400">客戶資訊</div>
          <div className="text-sm font-bold text-slate-900">
            {quote.companyName || quote.contactName}
          </div>
          <div>聯絡人：{quote.contactName}</div>
          <div>統編：{quote.taxId || "—"}</div>
          {quote.invoiceTitle && <div>抬頭：{quote.invoiceTitle}</div>}
        </div>
        <div className="space-y-1">
          <div className="font-semibold text-slate-400">聯絡方式</div>
          <div>手機：{quote.phone || "—"}</div>
          <div>市話：{quote.landlinePhone || "—"}</div>
          <div>傳真：{quote.fax || "—"}</div>
          <div>E-mail：{quote.email || "—"}</div>
          <div>LINE 顯示名稱：{quote.lineId || "—"}</div>
          <div>住址：{quote.shippingAddress || "—"}</div>
        </div>
        <div className="space-y-1">
          <div className="font-semibold text-slate-400">客戶備註</div>
          <div className="whitespace-pre-line text-slate-700">{quote.buyerNotes || "（無）"}</div>
        </div>
      </section>

      {/* Line Items Editor */}
      <section className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-bold text-slate-900">報價明細（可補價、調整數量與加價）</h2>
          {liveTotals.hasUnpricedItems && (
            <span className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
              尚有 {liveTotals.unpricedCount} 項待補價，補齊後方可送出正式報價
            </span>
          )}
        </div>

        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-left text-slate-600">
              <th className="px-4 py-2.5">貨號／品名</th>
              <th className="w-24 px-3 py-2.5">數量</th>
              <th className="w-32 px-3 py-2.5">單價 (NT$)</th>
              <th className="w-28 px-3 py-2.5">客製加價</th>
              <th className="px-3 py-2.5">客製需求</th>
              <th className="w-28 px-4 py-2.5 text-right">小計</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((item) => {
              const unitPrice = item.unitPriceStr.trim() === "" ? null : Number(item.unitPriceStr);
              const addonFee = Number(item.addonFeeStr) || 0;
              const lineTotal = unitPrice !== null ? unitPrice * item.quantity + addonFee : null;

              return (
                <tr key={item.id}>
                  <td className="px-4 py-3 align-top">
                    <div className="font-mono font-bold text-slate-900">{item.skuCodeSnapshot}</div>
                    <div className="font-medium text-slate-700">{item.productNameSnapshot}</div>
                    {item.variantNameSnapshot && (
                      <div className="text-slate-500">{item.variantNameSnapshot}</div>
                    )}
                    {!item.isDiscountEligibleSnapshot && (
                      <span className="mt-0.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">
                        不計滿額折
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 align-top">
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) =>
                        updateItemField(item.id, {
                          quantity: Math.max(1, Number.parseInt(e.target.value, 10) || 1),
                        })
                      }
                      className="w-20 rounded border border-slate-300 px-2 py-1.5 text-right"
                    />
                  </td>
                  <td className="px-3 py-3 align-top">
                    <input
                      type="number"
                      min={0}
                      step="1"
                      placeholder="待補價"
                      value={item.unitPriceStr}
                      onChange={(e) =>
                        updateItemField(item.id, {
                          unitPriceStr: e.target.value,
                        })
                      }
                      className={
                        item.unitPriceStr.trim() === ""
                          ? "w-28 rounded border-2 border-amber-400 bg-amber-50 px-2 py-1.5 text-right"
                          : "w-28 rounded border border-slate-300 px-2 py-1.5 text-right"
                      }
                    />
                  </td>
                  <td className="px-3 py-3 align-top">
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={item.addonFeeStr}
                      onChange={(e) =>
                        updateItemField(item.id, {
                          addonFeeStr: e.target.value,
                        })
                      }
                      className="w-24 rounded border border-slate-300 px-2 py-1.5 text-right"
                    />
                  </td>
                  <td className="px-3 py-3 align-top">
                    <input
                      type="text"
                      value={item.customRequest}
                      onChange={(e) =>
                        updateItemField(item.id, {
                          customRequest: e.target.value,
                        })
                      }
                      placeholder="單品備註／客製說明"
                      className="w-full min-w-40 rounded border border-slate-300 px-2 py-1.5"
                    />
                  </td>
                  <td className="px-4 py-3 text-right align-top font-bold whitespace-nowrap text-slate-900">
                    {lineTotal === null ? (
                      <span className="text-amber-700">待補價</span>
                    ) : (
                      `NT$ ${lineTotal.toLocaleString()}`
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* Fees, Terms & Totals */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 text-xs lg:col-span-7">
          <h2 className="text-sm font-bold text-slate-900">費用、付款條件與內部備註</h2>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">運費 (NT$)</label>
              <input
                type="number"
                min={0}
                value={shippingFeeStr}
                onChange={(e) => setShippingFeeStr(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">額外費用 (NT$)</label>
              <input
                type="number"
                min={0}
                value={extraFeeStr}
                onChange={(e) => setExtraFeeStr(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                手動折數（選填，如 0.85）
              </label>
              <input
                type="number"
                min={0.01}
                max={1}
                step="0.01"
                placeholder={`自動 ${liveTotals.discountRate}`}
                value={discountOverrideStr}
                onChange={(e) => setDiscountOverrideStr(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-semibold text-slate-700">付款方式</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod | "")}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="">未指定</option>
                <option value="bank_transfer">銀行匯款／ATM</option>
                <option value="cod">貨到付款</option>
                <option value="postal_giro">郵政劃撥</option>
                <option value="check">支票</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block font-semibold text-slate-700">
                報價有效期限（送出報價若留空預設 14 天）
              </label>
              <input
                type="date"
                value={validUntil}
                onChange={(e) => setValidUntil(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-700">
              業主內部備註（不會顯示於客戶報價單）
            </label>
            <textarea
              rows={3}
              value={internalNotes}
              onChange={(e) => setInternalNotes(e.target.value)}
              placeholder="記錄成本、供應商交期或 LINE 溝通摘要…"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
        </div>

        {/* Live Totals & Action Buttons */}
        <div className="flex flex-col justify-between space-y-5 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="space-y-2 text-xs">
            <h2 className="mb-2 text-sm font-bold text-slate-900">即時金額試算</h2>
            <div className="flex justify-between">
              <span className="text-slate-500">適用滿額折扣小計</span>
              <span className="font-semibold">
                NT$ {liveTotals.subtotalEligible.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">不適用折扣小計</span>
              <span className="font-semibold">
                NT$ {liveTotals.subtotalIneligible.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">折數 ({effectiveDiscountRate})</span>
              <span className="font-semibold text-emerald-700">
                − NT$ {effectiveDiscountAmount.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">運費 + 額外費用</span>
              <span className="font-semibold">
                NT$ {(shippingFeeNum + extraFeeNum).toLocaleString()}
              </span>
            </div>
            <div className="flex items-baseline justify-between border-t border-slate-200 pt-2 text-sm">
              <span className="font-bold text-slate-900">試算總計</span>
              <span className="text-xl font-black text-red-700">
                NT$ {effectiveTotal.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="space-y-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave()}
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              儲存修改（維持目前狀態）
            </button>

            {quote.status !== "accepted" && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave({ targetStatus: "quoted", sendQuoteNotification: true })}
                className="w-full rounded-lg bg-sky-600 py-2.5 text-xs font-bold text-white hover:bg-sky-700 disabled:opacity-50"
              >
                {quote.status === "quoted"
                  ? "儲存並重寄正式報價"
                  : "儲存並送出正式報價（轉為「已正式報價」）"}
              </button>
            )}

            {quote.status !== "accepted" && (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave({ targetStatus: "accepted" })}
                className="w-full rounded-lg bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                ✓ 業主代標記為「客戶已確認」（LINE 口頭確認）
              </button>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                disabled={saving || quote.status === "accepted"}
                onClick={() => handleSave({ targetStatus: "expired" })}
                className="rounded-lg border border-slate-200 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-40"
              >
                標記已逾期
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave({ targetStatus: "cancelled" })}
                className="rounded-lg border border-rose-200 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
              >
                取消報價單
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
