import { redirect } from "next/navigation";
import { getAdminSessionFromCookies } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export default async function AdminIndexPage() {
  const session = await getAdminSessionFromCookies();
  if (!session) {
    redirect("/admin/login");
  }
  redirect("/admin/quotes");
}
