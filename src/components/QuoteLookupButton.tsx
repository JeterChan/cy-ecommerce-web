"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function QuoteLookupButton() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [quoteNumber, setQuoteNumber] = useState("");
  const [contact, setContact] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  function handleClose() {
    setOpen(false);
    setErrorMsg(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!quoteNumber.trim() || !contact.trim()) {
      setErrorMsg("請輸入詢價單號與手機、市內電話或 E-mail");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/quotes/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          quoteNumber: quoteNumber.trim(),
          contact: contact.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "查無符合的詢價單");
        return;
      }

      handleClose();
      router.push(`/quotes/${data.shareToken}`);
    } catch {
      setErrorMsg("網路連線異常，請稍後再試");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="shrink-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
      >
        查詢詢價單
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="查詢詢價單進度"
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">免登入查詢詢價單進度</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  輸入詢價單號與填寫過的電話或 E-mail 即可重新開啟報價單
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-lg text-slate-500 hover:bg-slate-100"
                aria-label="關閉查詢視窗"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">
              {errorMsg && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-700">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  詢價單號 <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={quoteNumber}
                  onChange={(e) => setQuoteNumber(e.target.value)}
                  placeholder="例如：QT-20261217-XXXXXX"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-red-600 focus:ring-2 focus:ring-red-600/20 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  手機號碼、市內電話或 E-mail <span className="text-red-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="例如：0912-345-678 或 name@company.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-red-600 focus:ring-2 focus:ring-red-600/20 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-lg bg-red-700 px-4 py-2 text-xs font-bold text-white hover:bg-red-800 disabled:opacity-60"
                >
                  {loading ? "查詢中…" : "開啟報價單"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
