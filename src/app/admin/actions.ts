"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db";
import { endSession, requireAdmin, startSession } from "@/lib/auth";
import * as service from "@/lib/draws";
import { clearAttempts, takeAttempt } from "@/lib/rate-limit";
import { hmac, isAdminKey } from "@/lib/session";
import { InputError, isUuid, parseDraw, parseGroup } from "@/lib/validation";

export type FormState = { error: string } | null;

export async function login(_state: FormState, form: FormData): Promise<FormState> {
  const requestHeaders = await headers();
  // Vercel define este header; quien visita la web no lo puede falsificar.
  const ip = requestHeaders.get("x-vercel-forwarded-for") ?? "local";
  // Guardamos un HMAC de la IP, no la IP.
  const limitKey = `login:${hmac(`ip:${ip}`)}`;
  const db = await getDb();

  if (!(await takeAttempt(db, limitKey))) {
    return { error: "Demasiados intentos. Probá de nuevo en 15 minutos." };
  }
  const key = form.get("key");
  if (typeof key !== "string" || key.length > 200 || !isAdminKey(key.trim())) {
    return { error: "La clave no es correcta." };
  }
  await clearAttempts(db, limitKey);
  await startSession();
  redirect("/admin");
}

export async function logout() {
  await endSession();
  redirect("/admin");
}

export async function createGroup(_state: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  let id: string;
  try {
    const input = parseGroup({ name: form.get("name") });
    ({ id } = await service.createGroup(await getDb(), input));
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    throw error;
  }
  redirect(`/admin/grupos/${id}/nuevo`);
}

export async function createDraw(groupId: string, input: unknown): Promise<FormState> {
  await requireAdmin();
  const db = await getDb();
  if (!isUuid(groupId) || !(await service.getGroup(db, groupId))) {
    return { error: "No encontramos ese grupo." };
  }
  let id: string;
  try {
    ({ id } = await service.createDraw(db, groupId, parseDraw(input)));
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    throw error;
  }
  redirect(`/admin/sorteos/${id}`);
}

export async function redraw(drawId: string): Promise<FormState> {
  await requireAdmin();
  const created = isUuid(drawId) ? await service.redraw(await getDb(), drawId) : null;
  if (!created) return { error: "Este sorteo ya no está activo. Recargá la página." };
  redirect(`/admin/sorteos/${created.id}`);
}

export async function reenable(drawId: string, participantId: string): Promise<FormState> {
  await requireAdmin();
  const done =
    isUuid(drawId) &&
    isUuid(participantId) &&
    (await service.reenable(await getDb(), drawId, participantId));
  if (!done) return { error: "No se pudo rehabilitar. Recargá la página." };
  revalidatePath(`/admin/sorteos/${drawId}`);
  return null;
}
