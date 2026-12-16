import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db";
import { getAdminSessionFromCookies } from "@/lib/admin-auth";
import { getAdminQuoteById } from "@/lib/admin-quotes";
import { AdminHeader } from "@/components/AdminHeader";
import { AdminQuoteEditor } from "@/components/AdminQuoteEditor";

export const dynamic = "force-dynamic";

interface AdminQuoteDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function AdminQuoteDetailPage({
  params,
}: AdminQuoteDetailPageProps) {
  const session = await getAdminSessionFromCookies();
  if (!session) {
    redirect("/admin/login");
  }

  const { id } = await params;
  const db = getDb();
  const quote = await getAdminQuoteById(db, id);
  if (!quote) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <AdminHeader staffName={session.name} />
      <main className="max-w-7xl w-full mx-auto px-4 py-6 flex-1">
        <AdminQuoteEditor initialQuote={quote} />
      </main>
    </div>
  );
}
