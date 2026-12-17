"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { LineOfficialCard } from "@/components/LineOfficialCard";
import { useQuoteCart } from "@/components/QuoteCartProvider";
import type { CreatedQuoteResult, CustomerType, PaymentMethod } from "@/lib/quotes";

type DrawerStep = "cart" | "checkout" | "success";

export function QuoteDrawer() {
  const {
    items,
    isOpen,
    totals,
    closeDrawer,
    updateQuantity,
    updateCustomRequest,
    removeItem,
    clearCart,
  } = useQuoteCart();

  const [step, setStep] = useState<DrawerStep>("cart");
  const [customerType, setCustomerType] = useState<CustomerType>("company");
  const [companyName, setCompanyName] = useState("");
  const [contactName, setContactName] = useState("");
  const [taxId, setTaxId] = useState("");
  const [invoiceTitle, setInvoiceTitle] = useState("");
  const [phone, setPhone] = useState("");
  const [landlinePhone, setLandlinePhone] = useState("");
  const [fax, setFax] = useState("");
  const [lineId, setLineId] = useState("");
  const [email, setEmail] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | "">("");
  const [buyerNotes, setBuyerNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdQuote, setCreatedQuote] = useState<CreatedQuoteResult | null>(
    null,
  );
  const [submittedEmail, setSubmittedEmail] = useState("");

  if (!isOpen) return null;

  function handleClose() {
    if (step === "success") {
      setStep("cart");
      setCreatedQuote(null);
      setSubmittedEmail("");
    }
    setErrorMsg(null);
    closeDrawer();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!contactName.trim()) {
      setErrorMsg("請填寫收貨人／聯絡人姓名");
      return;
    }
    if (!phone.trim() && !landlinePhone.trim()) {
      setErrorMsg("請至少填寫手機號碼或市內電話");
      return;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg("請填寫正確的 E-mail（系統會將詢價單與正式報價單寄送至此信箱保存）");
      return;
    }
    if (!shippingAddress.trim()) {
      setErrorMsg("請填寫住址／收件地址（供估算運費與配送）");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerType,
          companyName,
          contactName,
          taxId,
          invoiceTitle,
          phone,
          landlinePhone,
          fax,
          lineId,
          email,
          shippingAddress,
          paymentMethod: paymentMethod || null,
          buyerNotes,
          items: items.map((item) => ({
            variantId: item.variantId,
            quantity: item.quantity,
            customRequest: item.customRequest,
          })),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "送出詢價單失敗，請檢查欄位後再試");
        return;
      }

      setCreatedQuote(data as CreatedQuoteResult);
      setSubmittedEmail(email.trim());
      clearCart();
      setStep("success");
    } catch {
      setErrorMsg("網路連線異常，請稍後再試");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="詢價車"
    >
      <div className="w-full max-w-lg bg-white h-full shadow-2xl flex flex-col">
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {step === "cart" && `詢價車（${items.length} 項規格）`}
              {step === "checkout" && "填寫詢價聯絡資料（免登入）"}
              {step === "success" && "詢價單已送出"}
            </h2>
            <p className="text-xs text-slate-500">
              滿 1 萬 96 折起，滿 12 萬享 8 折優惠
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-8 h-8 rounded-lg hover:bg-slate-100 text-slate-500 flex items-center justify-center text-lg"
            aria-label="關閉詢價車"
          >
            ✕
          </button>
        </div>

        {/* Step 1: Cart Items & Live Pricing */}
        {step === "cart" && (
          <>
            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {items.length === 0 ? (
                <div className="text-center py-16 text-slate-500">
                  <div className="text-base font-semibold text-slate-700 mb-1">
                    詢價車目前是空的
                  </div>
                  <p className="text-xs">
                    瀏覽商品目錄或詳情頁，點擊「加入詢價」即可自動試算滿額折扣。
                  </p>
                </div>
              ) : (
                items.map((item) => (
                  <div
                    key={item.variantId}
                    className="rounded-xl border border-slate-200 p-3.5 space-y-2.5"
                  >
                    <div className="flex gap-3">
                      <div className="w-16 h-16 shrink-0 rounded-lg bg-slate-50 border border-slate-100 p-1 flex items-center justify-center">
                        {item.mediaUrl ? (
                          <img
                            src={item.mediaUrl}
                            alt={item.productName}
                            className="max-h-full max-w-full object-contain"
                          />
                        ) : (
                          <span className="text-[10px] text-slate-400">無圖</span>
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="font-mono text-[11px] bg-slate-900 text-white px-1.5 py-0.5 rounded">
                              {item.skuCode}
                            </span>
                            <Link
                              href={`/products/${encodeURIComponent(item.productSlug)}`}
                              onClick={handleClose}
                              className="block text-sm font-bold text-slate-900 hover:text-red-700 mt-1 line-clamp-1"
                            >
                              {item.productName}
                            </Link>
                            {item.variantName && (
                              <div className="text-xs text-slate-500">
                                {item.variantName}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => removeItem(item.variantId)}
                            className="text-xs text-slate-400 hover:text-red-600 shrink-0"
                          >
                            刪除
                          </button>
                        </div>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs">
                            {item.salePrice === null ? (
                              <span className="font-bold text-amber-700">
                                需詢價
                              </span>
                            ) : (
                              <span className="font-bold text-red-700">
                                ${item.salePrice.toLocaleString()} / {item.unit}
                              </span>
                            )}
                            {!item.isDiscountEligible && (
                              <span className="ml-1.5 text-[10px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                                不計滿額折
                              </span>
                            )}
                            {item.isOversizeShipping && (
                              <span className="ml-1.5 text-[10px] bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                                超材
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                updateQuantity(item.variantId, item.quantity - 1)
                              }
                              disabled={item.quantity <= item.minOrderQty}
                              className="w-7 h-7 rounded border border-slate-300 text-sm font-bold disabled:opacity-40 hover:bg-slate-50"
                              aria-label="減少數量"
                            >
                              −
                            </button>
                            <input
                              type="number"
                              min={item.minOrderQty}
                              value={item.quantity}
                              onChange={(e) =>
                                updateQuantity(
                                  item.variantId,
                                  Number.parseInt(e.target.value, 10) ||
                                    item.minOrderQty,
                                )
                              }
                              className="w-14 h-7 text-center text-xs border border-slate-300 rounded"
                              aria-label="數量"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateQuantity(item.variantId, item.quantity + 1)
                              }
                              className="w-7 h-7 rounded border border-slate-300 text-sm font-bold hover:bg-slate-50"
                              aria-label="增加數量"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={item.customRequest}
                      onChange={(e) =>
                        updateCustomRequest(item.variantId, e.target.value)
                      }
                      placeholder="單品備註／客製需求（如：電壓 110V、顏色、印字內容）"
                      className="w-full text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 focus:outline-none focus:ring-1 focus:ring-red-600"
                    />
                  </div>
                ))
              )}
            </div>

            {items.length > 0 && (
              <div className="border-t border-slate-200 bg-slate-50 p-5 space-y-3">
                {totals.requiresManualConfirmation && (
                  <div className="text-xs rounded-lg border border-amber-300 bg-amber-50 text-amber-900 px-3 py-2">
                    <strong>提醒：</strong>
                    詢價車含
                    {totals.hasUnpricedItems ? "未標價商品（需詢價）" : ""}
                    {totals.hasUnpricedItems && totals.hasOversizeItems ? "與" : ""}
                    {totals.hasOversizeItems ? "超材大件商品" : ""}
                    ，最終金額與運費以業主正式報價為準。
                  </div>
                )}

                <div className="space-y-1.5 text-xs text-slate-600">
                  <div className="flex justify-between">
                    <span>適用滿額折扣小計</span>
                    <span className="font-semibold text-slate-900">
                      NT$ {totals.subtotalEligible.toLocaleString()}
                    </span>
                  </div>
                  {totals.subtotalIneligible > 0 && (
                    <div className="flex justify-between">
                      <span>不適用折扣品項小計</span>
                      <span className="font-semibold text-slate-900">
                        NT$ {totals.subtotalIneligible.toLocaleString()}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>
                      滿額折扣
                      {totals.discountLabel ? `（已享 ${totals.discountLabel}）` : "（未達 1 萬）"}
                    </span>
                    <span className="font-semibold text-emerald-700">
                      − NT$ {totals.discountAmount.toLocaleString()}
                    </span>
                  </div>
                  {totals.nextTier && (
                    <div className="text-[11px] text-red-700 bg-red-50 rounded px-2.5 py-1.5">
                      適用折扣品項再加{" "}
                      <strong>
                        NT$ {totals.nextTier.amountNeeded.toLocaleString()}
                      </strong>{" "}
                      即可升級享 <strong>{totals.nextTier.label}</strong>！
                    </div>
                  )}
                  <div className="pt-2 border-t border-slate-200 flex justify-between items-baseline text-sm">
                    <span className="font-bold text-slate-900">預估總金額</span>
                    <span className="text-lg font-black text-red-700">
                      NT$ {totals.estimatedTotal.toLocaleString()}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setStep("checkout");
                  }}
                  className="w-full py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-bold shadow-xs"
                >
                  填寫聯絡資料並送出詢價 →
                </button>
              </div>
            )}
          </>
        )}

        {/* Step 2: Guest Checkout Form */}
        {step === "checkout" && (
          <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-5 space-y-3.5 text-sm">
              {errorMsg && (
                <div className="text-xs rounded-lg border border-rose-300 bg-rose-50 text-rose-800 px-3 py-2">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  客戶類型
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ["company", "公司企業"],
                      ["government", "公家／學校"],
                      ["individual", "個人採購"],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setCustomerType(val)}
                      className={
                        customerType === val
                          ? "py-2 rounded-lg border-2 border-red-700 bg-red-50 text-red-700 text-xs font-bold"
                          : "py-2 rounded-lg border border-slate-200 text-slate-600 text-xs hover:bg-slate-50"
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    訂貨單位（公司／機關名稱）
                  </label>
                  <input
                    type="text"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="選填，例如：〇〇股份有限公司"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    收貨人／聯絡人 <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="王小明"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    發票抬頭（選填）
                  </label>
                  <input
                    type="text"
                    value={invoiceTitle}
                    onChange={(e) => setInvoiceTitle(e.target.value)}
                    placeholder="若同訂貨單位可免填"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    統一編號（選填）
                  </label>
                  <input
                    type="text"
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                    placeholder="8 碼統編"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    手機號碼 <span className="text-red-600">*</span>
                    <span className="text-[10px] font-normal text-slate-500">（與市話擇一）</span>
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="0912-345-678"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    市內電話 <span className="text-red-600">*</span>
                    <span className="text-[10px] font-normal text-slate-500">（與手機擇一）</span>
                  </label>
                  <input
                    type="tel"
                    value={landlinePhone}
                    onChange={(e) => setLandlinePhone(e.target.value)}
                    placeholder="04-7624868 #123"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  E-mail <span className="text-red-600">*</span>
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded px-2.5 py-1 mt-1">
                  系統會將詢價單與後續正式報價單寄送至此 E-mail 保存，免辦會員即可隨時追蹤。
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    傳真號碼（選填）
                  </label>
                  <input
                    type="tel"
                    value={fax}
                    onChange={(e) => setFax(e.target.value)}
                    placeholder="04-7623685"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    LINE 顯示名稱（選填）
                  </label>
                  <input
                    type="text"
                    value={lineId}
                    onChange={(e) => setLineId(e.target.value)}
                    placeholder="方便對照 LINE 官方帳號對話"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  住址／收件地址 <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="縣市／鄉鎮區／詳細地址（供估算運費與配送）"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  預計付款方式（選填）
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as PaymentMethod | "")
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  <option value="">由業主報價後再確認</option>
                  <option value="bank_transfer">銀行匯款／ATM</option>
                  <option value="cod">貨到付款</option>
                  <option value="postal_giro">郵政劃撥</option>
                  <option value="check">支票</option>
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  可先選擇偏好的付款方式（報價完成後將直接沿用），或維持「由業主報價後再確認」；實際付款資訊將於報價確認後提供。
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  整體備註（交期、開立發票需求等）
                </label>
                <textarea
                  rows={3}
                  value={buyerNotes}
                  onChange={(e) => setBuyerNotes(e.target.value)}
                  placeholder="例如：預計下週五前到貨、需含稅報價"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                />
              </div>
            </div>

            <div className="border-t border-slate-200 bg-slate-50 p-5 flex gap-2.5">
              <button
                type="button"
                onClick={() => setStep("cart")}
                className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                ← 返回修改
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white text-sm font-bold"
              >
                {submitting ? "送出中…" : "送出詢價單"}
              </button>
            </div>
          </form>
        )}

        {/* Step 3: Submission Success */}
        {step === "success" && createdQuote && (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4">
              <div className="text-sm font-bold text-emerald-800">
                ✓ 詢價單已成功送出！
              </div>
              <p className="text-xs text-emerald-700 mt-1 leading-relaxed">
                詢價單追蹤連結將寄送至{" "}
                <strong className="font-mono">{submittedEmail}</strong>{" "}
                保存。業主確認庫存、未標價品項與運費後，會寄發正式報價單通知。
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-500">詢價單號</span>
                <span className="font-mono font-bold text-slate-900">
                  {createdQuote.quoteNumber}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">詢價品項</span>
                <span className="font-semibold text-slate-900">
                  共 {createdQuote.itemCount} 項
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">預估金額</span>
                <span className="font-bold text-red-700">
                  NT$ {createdQuote.totals.estimatedTotal.toLocaleString()}
                </span>
              </div>
            </div>

            <div className="space-y-2.5">
              <Link
                href={`/quotes/${createdQuote.shareToken}`}
                onClick={handleClose}
                className="block w-full text-center py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white text-sm font-bold"
              >
                檢視報價單／列印或另存 PDF
              </Link>

              <LineOfficialCard compact />

              <button
                type="button"
                onClick={handleClose}
                className="w-full py-2 text-xs text-slate-500 hover:text-slate-700"
              >
                繼續瀏覽商品目錄
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
