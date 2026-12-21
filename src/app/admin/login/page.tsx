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
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-sm space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-700 text-xl font-black text-white">
            駿
          </div>
          <h1 className="text-lg font-bold text-slate-900">駿英企業社 業主後台</h1>
          <p className="text-xs text-slate-500">請使用業主帳號登入以管理詢價單、補價與商品狀態</p>
        </div>

        <AdminLoginForm />

        <div className="text-center">
          <Link href="/" className="text-xs text-slate-500 hover:text-red-700 hover:underline">
            ← 返回前台商品目錄
          </Link>
        </div>
      </div>
    </div>
  );
}
