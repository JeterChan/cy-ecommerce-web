"use client";

import Link from "next/link";
import { useState } from "react";
import { LineOfficialCard } from "@/components/LineOfficialCard";
import { COMPANY_INFO } from "@/lib/company";
import type { PublicQuoteDetail } from "@/lib/quotes";

const STATUS_META: Record<
  PublicQuoteDetail["status"],
  { label: string; className: string; description: string }
> = {
  draft: {
    label: "草稿",
    className: "bg-slate-100 text-slate-700 border-slate-200",
    description: "此詢價單尚未送出。",
  },
  submitted: {
    label: "待業主報價",
    className: "bg-amber-50 text-amber-800 border-amber-200",
    description: "已收到您的詢價，業主確認庫存與運費後將更新為正式報價單。",
  },
  quoted: {
    label: "已正式報價（待確認）",
    className: "bg-sky-50 text-sky-800 border-sky-200",
    description: "請核對明細與金額，確認無誤後點擊「確認此報價單」即安排出貨或製作。",
  },
  accepted: {
    label: "客戶已確認",
    className: "bg-emerald-50 text-emerald-800 border-emerald-200",
    description: "本報價單已確認成立，駿英企業社將依約安排出貨／製作。",
  },
  expired: {
    label: "已逾期",
    className: "bg-slate-100 text-slate-500 border-slate-200",
    description: "此報價單已超過有效期限，如需訂購請聯繫重新報價。",
  },
  cancelled: {
    label: "已取消",
    className: "bg-rose-50 text-rose-700 border-rose-200",
    description: "此報價單已取消。",
  },
};

const CUSTOMER_TYPE_LABELS: Record<PublicQuoteDetail["customerType"], string> = {
  individual: "個人採購",
  company: "公司企業",
  government: "公家機關／學校",
};

const PAYMENT_METHOD_LABELS: Record<
  NonNullable<PublicQuoteDetail["paymentMethod"]>,
  string
> = {
  cod: "貨到付款",
  postal_giro: "郵政劃撥",
  bank_transfer: "銀行匯款／ATM",
  check: "支票",
};

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("zh-TW", {
      timeZone: "Asia/Taipei",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function PublicQuoteView({
  initialQuote,
}: {
  initialQuote: PublicQuoteDetail;
}) {
  const [quote, setQuote] = useState<PublicQuoteDetail>(initialQuote);
  const [confirming, setConfirming] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const statusMeta = STATUS_META[quote.status];
  const discountLabel =
    quote.discountRate < 1
      ? `${Math.round(quote.discountRate * 100) % 10 === 0 ? Math.round(quote.discountRate * 10) : Math.round(quote.discountRate * 100)}折`
      : "無折扣";
  const documentTitle =
    quote.status === "accepted"
      ? `${COMPANY_INFO.name} 訂購單`
      : `${COMPANY_INFO.name} 詢價單／報價單`;

  async function handleConfirmQuote() {
    setErrorMsg(null);
    setConfirming(true);
    try {
      const res = await fetch(
        `/api/quotes/${encodeURIComponent(quote.shareToken)}/confirm`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "確認報價單失敗，請稍後再試");
        return;
      }
      setQuote(data as PublicQuoteDetail);
    } catch {
      setErrorMsg("網路連線異常，請稍後再試");
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 print:bg-white py-6 print:py-0 px-4 print:px-0">
      {/* Screen-only Action Toolbar */}
      <div className="no-print max-w-4xl mx-auto mb-4 flex flex-wrap items-center justify-between gap-3 bg-white rounded-xl border border-slate-200 px-4 py-3 shadow-xs">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="text-xs font-semibold text-slate-600 hover:text-red-700"
          >
            ← 返回商品目錄
          </Link>
          <span
            className={`text-xs font-bold px-2.5 py-1 rounded-full border ${statusMeta.className}`}
          >
            {statusMeta.label}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold"
          >
            列印／另存 PDF
          </button>

          {quote.canCustomerConfirm && (
            <button
              type="button"
              disabled={confirming}
              onClick={handleConfirmQuote}
              className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 disabled:opacity-50 text-white text-xs font-bold shadow-xs"
            >
              {confirming ? "確認中…" : "✓ 確認此報價單"}
            </button>
          )}
        </div>
      </div>

      {/* Status & Error Banners (Screen only) */}
      <div className="no-print max-w-4xl mx-auto mb-4 space-y-2">
        {errorMsg && (
          <div className="rounded-xl border border-rose-300 bg-rose-50 text-rose-800 px-4 py-3 text-xs font-semibold">
            {errorMsg}
          </div>
        )}
        {quote.status === "quoted" && quote.isExpired && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 text-amber-900 px-4 py-3 text-xs font-semibold">
            此報價單已超過有效期限（{quote.validUntil}），無法線上確認，請透過 LINE @066bmnnh 聯繫駿英企業社重新報價。
          </div>
        )}
        {quote.status === "accepted" && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 px-4 py-3 text-xs font-semibold">
            ✓ 您已於 {formatDateTime(quote.acceptedAt)} 確認此報價單，駿英企業社將盡速為您安排後續出貨或製作。
          </div>
        )}
      </div>

      {/* Formal A4 Printable Quote Sheet */}
      <article className="max-w-4xl mx-auto bg-white rounded-2xl print:rounded-none border border-slate-200 print:border-0 shadow-sm print:shadow-none p-6 sm:p-10 print:p-0">
        {/* Letterhead */}
        <header className="flex flex-wrap justify-between items-start gap-4 pb-5 border-b-2 border-slate-900">
          <div>
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-red-700 text-white font-black text-lg flex items-center justify-center shrink-0">
                駿
              </div>
              <div className="space-y-0.5">
                <h1 className="text-xl font-black text-slate-900 tracking-wide">
                  {documentTitle}
                </h1>
                <p className="text-xs text-slate-600">
                  TEL：{COMPANY_INFO.phones.join("、")}｜FAX：{COMPANY_INFO.fax}
                </p>
                <p className="text-xs text-slate-600">
                  地址：{COMPANY_INFO.address}｜LINE 官方帳號：{COMPANY_INFO.lineOfficialId}
                </p>
              </div>
            </div>
          </div>

          <div className="text-right text-xs space-y-1">
            <div>
              <span className="text-slate-500">單號：</span>
              <span className="font-mono font-bold text-slate-900 text-sm">
                {quote.quoteNumber}
              </span>
            </div>
            <div>
              <span className="text-slate-500">狀態：</span>
              <span className="font-bold text-slate-900">{statusMeta.label}</span>
            </div>
            <div>
              <span className="text-slate-500">日期：</span>
              <span>{formatDateTime(quote.submittedAt ?? quote.createdAt)}</span>
            </div>
            {quote.validUntil && (
              <div>
                <span className="text-slate-500">報價有效期限：</span>
                <span className="font-bold text-red-700">{quote.validUntil}</span>
              </div>
            )}
          </div>
        </header>

        {/* Customer Info aligned with physical 駿英企業社訂購單 */}
        <section className="py-5 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1.5 text-xs">
          <div className="space-y-1.5">
            <div>
              <span className="text-slate-500 inline-block w-24">訂貨單位</span>
              <span className="font-semibold text-slate-900">
                {quote.companyName || "—"}
              </span>
              <span className="ml-2 text-[11px] text-slate-500">
                （{CUSTOMER_TYPE_LABELS[quote.customerType]}）
              </span>
            </div>
            <div>
              <span className="text-slate-500 inline-block w-24">抬頭</span>
              <span className="text-slate-900">
                {quote.invoiceTitle || quote.companyName || "—"}
              </span>
            </div>
            <div>
              <span className="text-slate-500 inline-block w-24">統編</span>
              <span className="font-mono text-slate-900">
                {quote.taxId || "—"}
              </span>
            </div>
            <div>
              <span className="text-slate-500 inline-block w-24">收貨人</span>
              <span className="font-semibold text-slate-900">
                {quote.contactName}
              </span>
            </div>
            <div>
              <span className="text-slate-500 inline-block w-24">住址</span>
              <span className="text-slate-900">
                {quote.shippingAddress || "—"}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <div>
              <span className="text-slate-500 inline-block w-24">手機號碼</span>
              <span className="text-slate-900">{quote.phone || "—"}</span>
            </div>
            <div>
              <span className="text-slate-500 inline-block w-24">市內電話</span>
              <span className="text-slate-900">{quote.landlinePhone || "—"}</span>
            </div>
            <div>
              <span className="text-slate-500 inline-block w-24">傳真</span>
              <span className="text-slate-900">{quote.fax || "—"}</span>
            </div>
            <div>
              <span className="text-slate-500 inline-block w-24">E-mail</span>
              <span className="text-slate-900">{quote.email || "—"}</span>
            </div>
            <div>
              <span className="text-slate-500 inline-block w-24">LINE 顯示名稱</span>
              <span className="text-slate-900">{quote.lineId || "—"}</span>
            </div>
            <div>
              <span className="text-slate-500 inline-block w-24">付款方式</span>
              <span className="text-slate-900">
                {quote.paymentMethod
                  ? PAYMENT_METHOD_LABELS[quote.paymentMethod]
                  : "由業主報價後再確認"}
              </span>
            </div>
          </div>
        </section>

        {/* Line Items Table aligned with 8 columns of 駿英企業社訂購單 */}
        <section className="py-5 overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-y-2 border-slate-400 bg-slate-50 print:bg-slate-100 text-slate-700 text-left">
                <th className="py-2 px-2 w-12 text-center">項次</th>
                <th className="py-2 px-2 w-24">編號</th>
                <th className="py-2 px-2">品名</th>
                <th className="py-2 px-2 w-28">規格</th>
                <th className="py-2 px-2 text-right w-16">數量</th>
                <th className="py-2 px-2 text-right w-20">單價</th>
                <th className="py-2 px-2 text-right w-24">金額</th>
                <th className="py-2 px-2 w-36">備註</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {quote.items.map((item, index) => {
                const remarkParts: string[] = [];
                if (item.addonFee > 0) {
                  remarkParts.push(`加價 NT$ ${item.addonFee.toLocaleString()}`);
                }
                if (!item.isDiscountEligibleSnapshot) {
                  remarkParts.push("不計滿額折扣");
                }
                if (item.customRequest) {
                  remarkParts.push(item.customRequest);
                }

                return (
                  <tr key={item.id}>
                    <td className="py-2.5 px-2 text-center text-slate-500 align-top">
                      {index + 1}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-slate-800 align-top whitespace-nowrap">
                      {item.skuCodeSnapshot}
                    </td>
                    <td className="py-2.5 px-2 font-semibold text-slate-900 align-top">
                      {item.productNameSnapshot}
                    </td>
                    <td className="py-2.5 px-2 text-slate-700 align-top">
                      {item.variantNameSnapshot || "標準款"}
                    </td>
                    <td className="py-2.5 px-2 text-right align-top whitespace-nowrap">
                      {item.quantity} {item.unitSnapshot}
                    </td>
                    <td className="py-2.5 px-2 text-right align-top whitespace-nowrap">
                      {item.unitPrice === null ? (
                        <span className="text-amber-700 font-semibold">待補價</span>
                      ) : (
                        `NT$ ${item.unitPrice.toLocaleString()}`
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right font-semibold text-slate-900 align-top whitespace-nowrap">
                      {item.lineTotal === null ? (
                        <span className="text-amber-700">待補價</span>
                      ) : (
                        `NT$ ${item.lineTotal.toLocaleString()}`
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-slate-600 align-top whitespace-pre-line">
                      {remarkParts.length > 0 ? remarkParts.join("；") : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        {/* Totals Summary */}
        <section className="print-avoid-break pt-4 border-t-2 border-slate-300 flex flex-col sm:flex-row justify-between gap-6">
          <div className="flex-1 text-xs space-y-2 text-slate-600">
            {quote.buyerNotes && (
              <div>
                <div className="font-bold text-slate-800 mb-0.5">客戶備註</div>
                <p className="whitespace-pre-line bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                  {quote.buyerNotes}
                </p>
              </div>
            )}
            <div className="text-[11px] text-slate-500 space-y-0.5">
              <p>※ 本報價單經雙方確認後方安排備貨、訂製與出貨。</p>
              <p>※ 超材大件商品（長+寬+高 &gt; 150cm）運費依實際配送地區計價。</p>
              {quote.acceptedAt && (
                <p className="text-emerald-700 font-semibold">
                  ※ 客戶確認時間：{formatDateTime(quote.acceptedAt)}
                </p>
              )}
            </div>
          </div>

          <div className="w-full sm:w-72 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">適用滿額折扣小計</span>
              <span className="font-semibold">
                NT$ {quote.subtotalEligible.toLocaleString()}
              </span>
            </div>
            {quote.subtotalIneligible > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">不適用折扣小計</span>
                <span className="font-semibold">
                  NT$ {quote.subtotalIneligible.toLocaleString()}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-slate-500">滿額折扣（{discountLabel}）</span>
              <span className="font-semibold text-emerald-700">
                − NT$ {quote.discountAmount.toLocaleString()}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">運費</span>
              <span className="font-semibold">
                NT$ {quote.shippingFee.toLocaleString()}
              </span>
            </div>
            {quote.extraFee > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">額外／客製費用</span>
                <span className="font-semibold">
                  NT$ {quote.extraFee.toLocaleString()}
                </span>
              </div>
            )}
            <div className="pt-2 border-t border-slate-300 flex justify-between items-baseline text-sm">
              <span className="font-bold text-slate-900">合計</span>
              <span className="text-xl font-black text-red-700">
                NT$ {quote.totalAmount.toLocaleString()}
              </span>
            </div>
          </div>
        </section>

        {/* Print-only Signature Area */}
        <footer className="hidden print:grid grid-cols-2 gap-12 mt-12 pt-6 border-t border-slate-300 text-xs text-slate-600">
          <div>
            <div className="mb-10">駿英企業社 經辦／公司章：</div>
            <div className="border-b border-slate-400" />
          </div>
          <div>
            <div className="mb-10">客戶確認簽章／日期：</div>
            <div className="border-b border-slate-400" />
          </div>
        </footer>
      </article>

      {/* Screen-only LINE Official Account Card */}
      <div className="no-print max-w-4xl mx-auto mt-5">
        <LineOfficialCard />
      </div>
    </div>
  );
}
