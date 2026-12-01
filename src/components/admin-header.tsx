import Link from "next/link";
import { logout } from "@/app/admin/actions";

export function AdminHeader({
  title,
  eyebrow,
  back = true,
}: {
  title: string;
  eyebrow?: string;
  back?: boolean;
}) {
  return (
    <header className="dots-dark px-6 pt-4 pb-16 text-white">
      <div className="mx-auto flex max-w-md flex-col gap-2">
        <div className="flex min-h-11 items-center justify-between gap-4 font-bold">
          {back ? (
            <Link href="/admin" className="inline-flex min-h-11 items-center">
              ← Mis grupos
            </Link>
          ) : (
            <span />
          )}
          <form action={logout}>
            <button type="submit" className="min-h-11">
              Cerrar sesión
            </button>
          </form>
        </div>
        {eyebrow && <p className="font-bold wrap-anywhere text-sun">{eyebrow}</p>}
        <h1 className="text-[42px] leading-[1.05]">{title}</h1>
      </div>
    </header>
  );
}
