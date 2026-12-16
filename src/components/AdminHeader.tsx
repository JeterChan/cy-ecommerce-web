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
    <header className="sticky top-0 z-30 bg-slate-900 text-white border-b border-slate-800">
      <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-6">
          <Link href="/admin/quotes" className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-lg bg-red-600 text-white font-black flex items-center justify-center text-sm">
              駿
            </span>
            <span className="font-bold text-sm">駿英業主管理後台</span>
          </Link>

          <nav className="flex items-center gap-1 text-xs">
            <Link
              href="/admin/quotes"
              className={
                pathname.startsWith("/admin/quotes")
                  ? "px-3 py-1.5 rounded-lg bg-slate-800 text-white font-bold"
                  : "px-3 py-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
              }
            >
              報價單管理
            </Link>
            <Link
              href="/admin/products"
              className={
                pathname.startsWith("/admin/products")
                  ? "px-3 py-1.5 rounded-lg bg-slate-800 text-white font-bold"
                  : "px-3 py-1.5 rounded-lg text-slate-300 hover:bg-slate-800 hover:text-white"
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
            className="px-2.5 py-1.5 rounded-lg border border-slate-700 text-slate-200 hover:bg-slate-800"
          >
            前往前台
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-red-700 text-slate-200 hover:text-white font-semibold"
          >
            登出
          </button>
        </div>
      </div>
    </header>
  );
}
