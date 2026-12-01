import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminHeader } from "@/components/admin-header";
import { getDb } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { getGroup } from "@/lib/draws";
import { isUuid } from "@/lib/validation";
import { DrawForm } from "./draw-form";

export const metadata: Metadata = { title: "Nuevo sorteo · Amigo Invisible" };

export default async function NewDrawPage({ params }: { params: Promise<{ groupId: string }> }) {
  await requireAdmin();
  const { groupId } = await params;
  const group = isUuid(groupId) ? await getGroup(await getDb(), groupId) : null;
  if (!group) notFound();

  return (
    <main>
      <AdminHeader eyebrow={group.name} title="Armá el sorteo" />
      <DrawForm groupId={group.id} />
    </main>
  );
}
