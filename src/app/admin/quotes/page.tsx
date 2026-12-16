import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { getAdminSessionFromCookies } from "@/lib/admin-auth";
import { listAdminQuotes } from "@/lib/admin-quotes";
import { AdminHeader } from "@/components/AdminHeader";
import type { QuoteStatus } from "@/lib/quotes";

export const dynamic = "force-dynamic";

const STATUS_TABS: { key: string; label: string }[] = [
  { key: "all", label: "全部" },
  { key: "submitted", label: "待報價" },
  { key: "quoted", label: "已正式報價" },
  { key: "accepted", label: "客戶已確認" },
  { key: "expired", label: "已逾期" },
  { key: "cancelled", label: "已取消" },
];

const STATUS_BADGE: Record<QuoteStatus, { label: string; className: string }> = {
  draft: { label: "草稿", className: "bg-slate-100 text-slate-700" },
  submitted: { label: "待報價", className: "bg-amber-100 text-amber-800" },
  quoted: { label: "已報價", className: "bg-sky-100 text-sky-800" },
  accepted: { label: "已確認", className: "bg-emerald-100 text-emerald-800" },
  expired: { label: "已逾期", className: "bg-slate-100 text-slate-500" },
  cancelled: { label: "已取消", className: "bg-rose-100 text-rose-700" },
};

interface AdminQuotesPageProps {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export default async function AdminQuotesPage({
  searchParams,
}: AdminQuotesPageProps) {
  const session = await getAdminSessionFromCookies();
  if (!session) {
    redirect("/admin/login");
  }

  const sp = await searchParams;
  const status = sp.status || "all";
  const q = sp.q?.trim() || "";
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const db = getDb();
  const data = await listAdminQuotes(db, {
    status,
    q: q || undefined,
    page,
    pageSize: 20,
  });

  function buildUrl(patch: { status?: string; q?: string; page?: number }) {
    const params = new URLSearchParams();
    const nextStatus = patch.status ?? status;
    const nextQ = patch.q !== undefined ? patch.q : q;
    const nextPage = patch.page ?? 1;
    if (nextStatus && nextStatus !== "all") params.set("status", nextStatus);
    if (nextQ) params.set("q", nextQ);
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    return qs ? `/admin/quotes?${qs}` : "/admin/quotes";
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <AdminHeader staffName={session.name} />

      <main className="max-w-7xl w-full mx-auto px-4 py-6 space-y-5 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">報價單管理</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              處理客戶詢價、補填未標價單價與運費、送出正式報價並追蹤確認狀態
            </p>
          </div>

          <form action="/admin/quotes" method="GET" className="flex gap-2">
            {status !== "all" && (
              <input type="hidden" name="status" value={status} />
            )}
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="搜尋單號、公司、聯絡人、電話…"
              className="w-64 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-red-600"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
            >
              搜尋
            </button>
          </form>
        </div>

        {/* Status Tabs */}
        <div className="flex flex-wrap gap-1.5">
          {STATUS_TABS.map((tab) => {
            const active = status === tab.key;
            const cnt = data.statusCounts[tab.key] ?? 0;
            return (
              <Link
                key={tab.key}
                href={buildUrl({ status: tab.key, page: 1 })}
                className={
                  active
                    ? "px-3.5 py-1.5 rounded-lg bg-red-700 text-white text-xs font-bold"
                    : "px-3.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-xs font-medium"
                }
              >
                {tab.label} ({cnt})
              </Link>
            );
          })}
        </div>

        {/* Quotes Table */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
          {data.items.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              目前沒有符合條件的報價單。
            </div>
          ) : (
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4">單號</th>
                  <th className="py-3 px-4">狀態</th>
                  <th className="py-3 px-4">客戶／聯絡人</th>
                  <th className="py-3 px-4">電話／LINE</th>
                  <th className="py-3 px-4 text-right">報價總額</th>
                  <th className="py-3 px-4">效期</th>
                  <th className="py-3 px-4">送出時間</th>
                  <th className="py-3 px-4 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.items.map((item) => {
                  const badge = STATUS_BADGE[item.status];
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-bold text-slate-900 whitespace-nowrap">
                        {item.quoteNumber}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold text-[11px] ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {item.companyName || item.contactName}
                        </div>
                        {item.companyName && (
                          <div className="text-slate-500">{item.contactName}</div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <div>{item.phone || "—"}</div>
                        {item.lineId && (
                          <div className="text-[11px] text-emerald-700">
                            LINE: {item.lineId}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-red-700 whitespace-nowrap">
                        NT$ {item.totalAmount.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                        {item.validUntil || "—"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-500">
                        {formatDate(item.submittedAt ?? item.createdAt)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        <Link
                          href={`/admin/quotes/${item.id}`}
                          className="inline-block px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white font-bold"
                        >
                          編輯／報價
                        </Link>
                        <Link
                          href={`/quotes/${item.shareToken}`}
                          target="_blank"
                          className="inline-block px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100"
                        >
                          預覽
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Simple Pagination */}
        {data.totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 text-xs">
            {data.page > 1 && (
              <Link
                href={buildUrl({ page: data.page - 1 })}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50"
              >
                ← 上一頁
              </Link>
            )}
            <span className="text-slate-600">
              第 {data.page} / {data.totalPages} 頁（共 {data.total} 筆）
            </span>
            {data.page < data.totalPages && (
              <Link
                href={buildUrl({ page: data.page + 1 })}
                className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50"
              >
                下一頁 →
              </Link>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
