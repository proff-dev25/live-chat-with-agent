import { auth } from "@/auth";
import LogoutButton from "@/components/LogoutButton";
import AdminPanel from "@/components/AdminPanel";
import { redirect } from "next/navigation";

export default async function AdminPage() {
  const session = await auth();

  if (!session) {
    redirect("/login");
  }

  if (session.user.role !== "ADMIN") {
    redirect("/");
  }

  return (
    <div className="min-h-screen bg-slate-100 p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        <section className="rounded-4xl bg-white p-8 shadow-xl border border-slate-200">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm uppercase tracking-[0.28em] text-slate-500">Admin dashboard</p>
              <h1 className="mt-3 text-3xl font-semibold text-slate-900">User management</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
                Manage signed-in users and update roles. Chat operations are handled on the agent dashboard.
              </p>
            </div>
            <LogoutButton />
          </div>
        </section>

        <section className="rounded-4xl bg-white p-8 shadow-xl border border-slate-200">
          <AdminPanel />
        </section>
      </div>
    </div>
  );
}
