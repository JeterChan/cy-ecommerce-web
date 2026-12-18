"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

export function AdminHeader({ staffName }: { staffName: string }) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    router.push("/admin/login");
    router.refresh();
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-900 text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-6">
          <Link href="/admin/quotes" className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600 text-sm font-black text-white">
              駿
            </span>
            <span className="text-sm font-bold">駿英業主管理後台</span>
          </Link>

          <nav className="flex items-center gap-1 text-xs">
            <Link
              href="/admin/quotes"
              className={
                pathname.startsWith("/admin/quotes")
                  ? "rounded-lg bg-slate-800 px-3 py-1.5 font-bold text-white"
                  : "rounded-lg px-3 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              }
            >
              報價單管理
            </Link>
            <Link
              href="/admin/products"
              className={
                pathname.startsWith("/admin/products")
                  ? "rounded-lg bg-slate-800 px-3 py-1.5 font-bold text-white"
                  : "rounded-lg px-3 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
              }
            >
              商品與規格管理
            </Link>
          </nav>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="text-slate-300">登入者：{staffName}</span>
          <Link
            href="/"
            className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-slate-200 hover:bg-slate-800"
          >
            前往前台
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg bg-slate-800 px-2.5 py-1.5 font-semibold text-slate-200 hover:bg-red-700 hover:text-white"
          >
            登出
          </button>
        </div>
      </div>
    </header>
  );
}
