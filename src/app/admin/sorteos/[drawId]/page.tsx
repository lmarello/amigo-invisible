import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { AdminHeader } from "@/components/admin-header";
import { getDb } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { getAdminDraw } from "@/lib/draws";
import { isUuid } from "@/lib/validation";
import { DrawPanel } from "./draw-panel";

export const metadata: Metadata = { title: "Panel · Amigo Invisible" };

export default async function DrawPanelPage({ params }: { params: Promise<{ drawId: string }> }) {
  await requireAdmin();
  const { drawId } = await params;
  const draw = isUuid(drawId) ? await getAdminDraw(await getDb(), drawId) : null;
  if (!draw) notFound();

  const requestHeaders = await headers();
  const host = requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto")?.split(",")[0] ?? "http";
  const origin = process.env.APP_URL?.replace(/\/$/, "") ?? `${protocol}://${host}`;
  const active = draw.status === "active";

  return (
    <main>
      <AdminHeader
        eyebrow={`${draw.groupName} · ${draw.title}`}
        title={active ? "¡Ya está sorteado!" : "Sorteo anulado"}
      />
      <DrawPanel
        key={draw.id}
        drawId={draw.id}
        active={active}
        link={`${origin}/s/${draw.publicId}`}
        people={draw.people}
      />
    </main>
  );
}
