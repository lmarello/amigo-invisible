import type { Metadata } from "next";
import Link from "next/link";
import { AdminHeader } from "@/components/admin-header";
import { getDb } from "@/db";
import { isAdmin } from "@/lib/auth";
import { listGroups } from "@/lib/draws";
import { GroupForm, LoginForm } from "./forms";

export const metadata: Metadata = { title: "Mis grupos · Amigo Invisible" };

export default async function AdminPage() {
  if (!(await isAdmin())) return <LoginForm />;
  const groups = await listGroups(await getDb());

  return (
    <main>
      <AdminHeader title="Mis grupos" back={false} />
      <div className="relative mx-auto -mt-10 flex max-w-md flex-col gap-5 px-5 pb-8">
        {groups.map((group) => (
          <section key={group.id} className="flex flex-col gap-3 rounded-3xl bg-white p-5 shadow-lg">
            <h2 className="text-2xl">{group.name}</h2>
            {group.draws.length > 0 && (
              <ul className="divide-y divide-line">
                {group.draws.map((draw) => (
                  <li key={draw.id}>
                    <Link
                      href={`/admin/sorteos/${draw.id}`}
                      className="flex min-h-12 items-center justify-between gap-3 py-2"
                    >
                      <strong className="wrap-anywhere">{draw.title}</strong>
                      <span className="shrink-0 text-sm text-muted">
                        {draw.status === "active" ? "Activo" : "Anulado"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
            <Link href={`/admin/grupos/${group.id}/nuevo`} className="btn bg-tomato text-white">
              Nuevo sorteo
            </Link>
          </section>
        ))}
        <GroupForm first={groups.length === 0} />
      </div>
    </main>
  );
}
