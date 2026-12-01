import { randomBytes, randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { draws, groups, participants } from "@/db/schema";
import type { Db } from "@/db/types";
import { openResult, safeEqual, sealResult, sha256 } from "./crypto";
import { assignReceivers } from "./shuffle";
import { nameKey, type DrawInput } from "./validation";

export const RETRY_WINDOW_MS = 2 * 60 * 1000;

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

async function insertDraw(tx: Tx, groupId: string, input: DrawInput) {
  const drawId = randomUUID();
  const publicId = randomBytes(16).toString("base64url");
  const ids = input.names.map(() => randomUUID() as string);
  const receivers = assignReceivers(ids);

  await tx.insert(draws).values({
    id: drawId,
    groupId,
    publicId,
    title: input.title,
    eventDate: input.eventDate,
    budget: input.budget,
    message: input.message,
  });
  await tx.insert(participants).values(
    input.names.map((name, i) => ({
      id: ids[i],
      drawId,
      position: i,
      name,
      nameKey: nameKey(name),
      sealedResult: sealResult(drawId, ids[i], receivers[i]),
    })),
  );
  return { id: drawId, publicId };
}

export const createDraw = (db: Db, groupId: string, input: DrawInput) =>
  db.transaction((tx) => insertDraw(tx, groupId, input));

/** Anula el sorteo y crea otro, con link nuevo. Devuelve null si ya no estaba activo. */
export const redraw = (db: Db, drawId: string) =>
  db.transaction(async (tx) => {
    const [old] = await tx.select().from(draws).where(eq(draws.id, drawId)).for("update");
    if (!old || old.status !== "active") return null;

    const people = await tx
      .select({ name: participants.name })
      .from(participants)
      .where(eq(participants.drawId, drawId))
      .orderBy(asc(participants.position));

    await tx.update(draws).set({ status: "cancelled" }).where(eq(draws.id, drawId));
    return insertDraw(tx, old.groupId, { ...old, names: people.map((p) => p.name) });
  });

/** Permite revelar una vez más. La marca queda visible para todos. */
export const reenable = (db: Db, drawId: string, participantId: string) =>
  db.transaction(async (tx) => {
    const [draw] = await tx
      .select({ status: draws.status })
      .from(draws)
      .where(eq(draws.id, drawId))
      .for("share");
    if (draw?.status !== "active") return false;

    const [person] = await tx
      .select({ revealedAt: participants.revealedAt })
      .from(participants)
      .where(and(eq(participants.id, participantId), eq(participants.drawId, drawId)))
      .for("update");
    if (!person?.revealedAt) return false;

    await tx
      .update(participants)
      .set({ revealedAt: null, reenabledAt: new Date(), retryHash: null, retryUntil: null })
      .where(eq(participants.id, participantId));
    return true;
  });

export type RevealResult =
  | { status: "ok"; name: string }
  | { status: "not_found" | "cancelled" | "used" };

/**
 * Revela una sola vez. El bloqueo de filas evita que dos pedidos simultáneos
 * ganen, y si algo falla la transacción se revierte sin gastar el intento.
 */
export const reveal = (
  db: Db,
  input: { publicId: string; participantId: string; retryToken: string },
  now = new Date(),
): Promise<RevealResult> =>
  db.transaction(async (tx): Promise<RevealResult> => {
    const [draw] = await tx
      .select({ id: draws.id, status: draws.status })
      .from(draws)
      .where(eq(draws.publicId, input.publicId))
      .for("share");
    if (!draw) return { status: "not_found" };
    if (draw.status !== "active") return { status: "cancelled" };

    // Filtrar también por sorteo impide usar el link de un grupo para ver otro.
    const [person] = await tx
      .select()
      .from(participants)
      .where(and(eq(participants.id, input.participantId), eq(participants.drawId, draw.id)))
      .for("update");
    if (!person) return { status: "not_found" };

    const retryHash = sha256(input.retryToken);
    if (person.revealedAt) {
      const canRetry =
        person.retryHash !== null &&
        person.retryUntil !== null &&
        person.retryUntil > now &&
        safeEqual(person.retryHash, retryHash);
      if (!canRetry) return { status: "used" };
    }

    const receiverId = openResult(draw.id, person.id, person.sealedResult);
    const [receiver] = await tx
      .select({ name: participants.name })
      .from(participants)
      .where(and(eq(participants.id, receiverId), eq(participants.drawId, draw.id)));
    if (!receiver) throw new Error("El resultado no corresponde a este sorteo");

    if (!person.revealedAt) {
      await tx
        .update(participants)
        .set({
          revealedAt: now,
          retryHash,
          retryUntil: new Date(now.getTime() + RETRY_WINDOW_MS),
        })
        .where(eq(participants.id, person.id));
    }
    return { status: "ok", name: receiver.name };
  });

// Las lecturas eligen columna por columna: sealedResult nunca sale de este archivo.
const listPeople = async (db: Db, drawId: string) => {
  const rows = await db
    .select({
      id: participants.id,
      name: participants.name,
      revealedAt: participants.revealedAt,
      reenabledAt: participants.reenabledAt,
    })
    .from(participants)
    .where(eq(participants.drawId, drawId))
    .orderBy(asc(participants.position));
  return rows.map((p) => ({
    id: p.id,
    name: p.name,
    revealed: p.revealedAt !== null,
    reenabled: p.reenabledAt !== null,
  }));
};

const drawFields = {
  id: draws.id,
  publicId: draws.publicId,
  status: draws.status,
  title: draws.title,
  eventDate: draws.eventDate,
  budget: draws.budget,
  message: draws.message,
  groupId: groups.id,
  groupName: groups.name,
};

/** Datos generales, sin participantes: para la vista previa del link. */
export async function getDrawInfo(db: Db, publicId: string) {
  const [draw] = await db
    .select(drawFields)
    .from(draws)
    .innerJoin(groups, eq(groups.id, draws.groupId))
    .where(eq(draws.publicId, publicId));
  return draw ?? null;
}

/** Lo único que recibe el navegador de la familia. */
export async function getPublicDraw(db: Db, publicId: string) {
  const draw = await getDrawInfo(db, publicId);
  if (!draw) return null;
  if (draw.status !== "active") return { status: "cancelled" as const };
  return {
    status: "active" as const,
    publicId: draw.publicId,
    title: draw.title,
    eventDate: draw.eventDate,
    budget: draw.budget,
    message: draw.message,
    people: await listPeople(db, draw.id),
  };
}

export type PublicDraw = Extract<
  NonNullable<Awaited<ReturnType<typeof getPublicDraw>>>,
  { status: "active" }
>;

export async function getAdminDraw(db: Db, drawId: string) {
  const [draw] = await db
    .select(drawFields)
    .from(draws)
    .innerJoin(groups, eq(groups.id, draws.groupId))
    .where(eq(draws.id, drawId));
  return draw ? { ...draw, people: await listPeople(db, draw.id) } : null;
}

export async function getGroup(db: Db, groupId: string) {
  const [group] = await db.select().from(groups).where(eq(groups.id, groupId));
  return group ?? null;
}

export async function createGroup(db: Db, input: { name: string }) {
  const [group] = await db.insert(groups).values(input).returning({ id: groups.id });
  return group;
}

export async function listGroups(db: Db) {
  const allGroups = await db.select().from(groups).orderBy(desc(groups.createdAt));
  if (!allGroups.length) return [];
  const allDraws = await db
    .select({
      id: draws.id,
      groupId: draws.groupId,
      title: draws.title,
      status: draws.status,
    })
    .from(draws)
    .where(inArray(draws.groupId, allGroups.map((g) => g.id)))
    .orderBy(desc(draws.createdAt));
  return allGroups.map((g) => ({
    id: g.id,
    name: g.name,
    draws: allDraws.filter((d) => d.groupId === g.id),
  }));
}
