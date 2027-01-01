import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { getAdminSessionFromCookies } from "@/lib/admin-auth";
import { listAdminProducts } from "@/lib/admin-products";
import { AdminHeader } from "@/components/AdminHeader";
import { AdminProductsTable } from "@/components/AdminProductsTable";

export const dynamic = "force-dynamic";

interface AdminProductsPageProps {
  searchParams: Promise<{
    q?: string;
    edition?: string;
    status?: string;
    active?: string;
    page?: string;
  }>;
}

export default async function AdminProductsPage({ searchParams }: AdminProductsPageProps) {
  const session = await getAdminSessionFromCookies();
  if (!session) {
    redirect("/admin/login");
  }

  const sp = await searchParams;
  const q = sp.q?.trim() || "";
  const edition = sp.edition || "all";
  const status = sp.status || "all";
  const active = sp.active === "active" || sp.active === "inactive" ? sp.active : "all";
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);

  const db = getDb();
  const data = await listAdminProducts(db, {
    q: q || undefined,
    edition,
    status,
    active,
    page,
    pageSize: 25,
  });

  function buildUrl(nextPage: number) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (edition !== "all") params.set("edition", edition);
    if (status !== "all") params.set("status", status);
    if (active !== "all") params.set("active", active);
    if (nextPage > 1) params.set("page", String(nextPage));
    const qs = params.toString();
    return qs ? `/admin/products?${qs}` : "/admin/products";
  }

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <AdminHeader staffName={session.name} />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">商品與 Variant 管理</h1>
          <p className="mt-0.5 text-xs text-slate-500">
            即時切換商品上下架、調整售價／定價（清空即轉為需詢價）、修改供應狀態與滿額折扣資格（共{" "}
            {data.total.toLocaleString()} 筆規格）
          </p>
        </div>

        {/* Filter Bar */}
        <form
          action="/admin/products"
          method="GET"
          className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4 text-xs"
        >
          <div className="min-w-52 flex-1">
            <label className="mb-1 block font-semibold text-slate-600">貨號／品名搜尋</label>
            <input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="輸入貨號或商品名稱…"
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-600">EDM 目錄</label>
            <select
              name="edition"
              defaultValue={edition}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2"
            >
              <option value="all">全部目錄</option>
              {data.editions.map((ed) => (
                <option key={ed.id} value={ed.code}>
                  {ed.title}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-600">規格狀態</label>
            <select
              name="status"
              defaultValue={status}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2"
            >
              <option value="all">全部狀態</option>
              <option value="active">供應中</option>
              <option value="clearance">售完為止</option>
              <option value="out_of_stock">暫時缺貨</option>
              <option value="discontinued">已停產</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block font-semibold text-slate-600">上下架</label>
            <select
              name="active"
              defaultValue={active}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2"
            >
              <option value="all">全部</option>
              <option value="active">僅上架中</option>
              <option value="inactive">僅已下架</option>
            </select>
          </div>

          <button
            type="submit"
            className="rounded-lg bg-slate-900 px-4 py-2 font-bold text-white hover:bg-slate-800"
          >
            篩選
          </button>

          {(q || edition !== "all" || status !== "all" || active !== "all") && (
            <Link
              href="/admin/products"
              className="px-3 py-2 font-semibold text-red-700 hover:underline"
            >
              清除篩選
            </Link>
          )}
        </form>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <AdminProductsTable rows={data.items} />
        </div>

        {data.totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 text-xs">
            {data.page > 1 && (
              <Link
                href={buildUrl(data.page - 1)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 hover:bg-slate-50"
              >
                ← 上一頁
              </Link>
            )}
            <span className="text-slate-600">
              第 {data.page} / {data.totalPages} 頁（共 {data.total.toLocaleString()} 筆）
            </span>
            {data.page < data.totalPages && (
              <Link
                href={buildUrl(data.page + 1)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 hover:bg-slate-50"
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
