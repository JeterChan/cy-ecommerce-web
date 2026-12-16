import Link from "next/link";
import { redirect } from "next/navigation";
import { getAdminSessionFromCookies } from "@/lib/admin-auth";
import { AdminLoginForm } from "@/components/AdminLoginForm";

export const dynamic = "force-dynamic";

export default async function AdminLoginPage() {
  const session = await getAdminSessionFromCookies();
  if (session) {
    redirect("/admin/quotes");
  }

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-xl bg-red-700 text-white font-black text-xl flex items-center justify-center mx-auto">
            駿
          </div>
          <h1 className="text-lg font-bold text-slate-900">駿英企業社 業主後台</h1>
          <p className="text-xs text-slate-500">
            請使用業主帳號登入以管理詢價單、補價與商品狀態
          </p>
        </div>

        <AdminLoginForm />

        <div className="text-center">
          <Link
            href="/"
            className="text-xs text-slate-500 hover:text-red-700 hover:underline"
          >
            ← 返回前台商品目錄
          </Link>
        </div>
      </div>
    </div>
  );
}
