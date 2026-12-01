import { randomBytes } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import type { Db } from "@/db/types";
import * as service from "@/lib/draws";
import { LOGIN_LIMIT, takeAttempt } from "@/lib/rate-limit";

const names = ["Ana", "Juan", "Sofi", "Martín", "Caro"];
const input = { title: "Navidad", eventDate: "2026-12-24", budget: 30000, message: null, names };
const token = () => randomBytes(32).toString("base64url");

let client: PGlite;
let db: Db;
let groupId: string;
let draw: { id: string; publicId: string };

const people = async (drawId = draw.id) => (await service.getAdminDraw(db, drawId))!.people;

beforeAll(async () => {
  process.env.RESULTS_KEY = randomBytes(32).toString("base64");
  client = new PGlite();
  const local = drizzle(client, { schema });
  await migrate(local, { migrationsFolder: "drizzle" });
  db = local as unknown as Db;
});
afterAll(() => client.close());

beforeEach(async () => {
  ({ id: groupId } = await service.createGroup(db, { name: "Familia" }));
  draw = await service.createDraw(db, groupId, input);
});

describe("revelar", () => {
  it("entre todos salen todos los nombres y nadie se saca a sí mismo", async () => {
    const results: string[] = [];
    for (const person of await people()) {
      const result = await service.reveal(db, {
        publicId: draw.publicId,
        participantId: person.id,
        retryToken: token(),
      });
      expect(result.status).toBe("ok");
      if (result.status === "ok") {
        expect(result.name).not.toBe(person.name);
        results.push(result.name);
      }
    }
    expect(results.sort()).toEqual([...names].sort());
  });

  it("con pedidos simultáneos, funciona uno solo", async () => {
    const [person] = await people();
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        service.reveal(db, {
          publicId: draw.publicId,
          participantId: person.id,
          retryToken: token(),
        }),
      ),
    );
    expect(results.filter((r) => r.status === "ok")).toHaveLength(1);
    expect(results.filter((r) => r.status === "used")).toHaveLength(9);
  });

  it("reintenta solo con el mismo token y durante dos minutos", async () => {
    const [person] = await people();
    const request = { publicId: draw.publicId, participantId: person.id, retryToken: token() };
    const start = new Date();
    const at = (ms: number) => new Date(start.getTime() + ms);

    const first = await service.reveal(db, request, start);
    expect(first.status).toBe("ok");
    expect(await service.reveal(db, request, at(60_000))).toEqual(first);
    expect((await service.reveal(db, { ...request, retryToken: token() }, at(60_000))).status).toBe("used");
    // Reintentar no extiende el plazo.
    expect((await service.reveal(db, request, at(service.RETRY_WINDOW_MS))).status).toBe("used");
  });

  it("no acepta a una persona con el link de otro grupo", async () => {
    const other = await service.createGroup(db, { name: "Amigos" });
    const otherDraw = await service.createDraw(db, other.id, input);
    const [person] = await people();
    const result = await service.reveal(db, {
      publicId: otherDraw.publicId,
      participantId: person.id,
      retryToken: token(),
    });
    expect(result).toEqual({ status: "not_found" });
    expect((await people())[0].revealed).toBe(false);
  });

  it("si falla el descifrado, no gasta el intento", async () => {
    const [person, another] = await people();
    const [{ sealedResult }] = await db
      .select({ sealedResult: schema.participants.sealedResult })
      .from(schema.participants)
      .where(eq(schema.participants.id, another.id));
    await db
      .update(schema.participants)
      .set({ sealedResult })
      .where(eq(schema.participants.id, person.id));
    await expect(
      service.reveal(db, {
        publicId: draw.publicId,
        participantId: person.id,
        retryToken: token(),
      }),
    ).rejects.toThrow();
    expect((await people())[0].revealed).toBe(false);
  });
});

describe("administrar", () => {
  it("rehabilitar permite otra vez, anula el token viejo y deja una marca permanente", async () => {
    const [person] = await people();
    const request = { publicId: draw.publicId, participantId: person.id, retryToken: token() };
    expect(await service.reenable(db, draw.id, person.id)).toBe(false);
    const first = await service.reveal(db, request);
    expect(await service.reenable(db, draw.id, person.id)).toBe(true);
    expect((await people())[0]).toMatchObject({ revealed: false, reenabled: true });

    expect(await service.reveal(db, { ...request, retryToken: token() })).toEqual(first);
    expect((await service.reveal(db, request)).status).toBe("used");
    expect((await people())[0]).toMatchObject({ revealed: true, reenabled: true });
  });

  it("volver a sortear anula el link anterior y crea uno solo", async () => {
    const [person] = await people();
    const results = await Promise.all([service.redraw(db, draw.id), service.redraw(db, draw.id)]);
    const created = results.filter((r) => r !== null);
    expect(created).toHaveLength(1);
    expect(created[0].publicId).not.toBe(draw.publicId);

    expect(await service.getPublicDraw(db, draw.publicId)).toEqual({ status: "cancelled" });
    expect(
      await service.reveal(db, {
        publicId: draw.publicId,
        participantId: person.id,
        retryToken: token(),
      }),
    ).toEqual({ status: "cancelled" });
    expect(await service.reenable(db, draw.id, person.id)).toBe(false);

    const fresh = await people(created[0].id);
    expect(fresh.map((p) => p.name)).toEqual(names);
    expect(fresh.every((p) => !p.revealed && !p.reenabled)).toBe(true);
  });

  it("ni la web pública ni el panel reciben resultados o tokens", async () => {
    const [person] = await people();
    await service.reveal(db, {
      publicId: draw.publicId,
      participantId: person.id,
      retryToken: token(),
    });
    const data = [
      await service.getPublicDraw(db, draw.publicId),
      await service.getAdminDraw(db, draw.id),
    ];
    for (const view of data) {
      expect(JSON.stringify(view)).not.toMatch(/sealed|retry|v1\./i);
      expect(Object.keys((view as { people: object[] }).people[0]).sort()).toEqual([
        "id",
        "name",
        "reenabled",
        "revealed",
      ]);
    }
  });

  it("guarda grupos y sorteos por separado", async () => {
    const other = await service.createGroup(db, { name: "Amigos" });
    const otherDraw = await service.createDraw(db, other.id, input);
    const groups = await service.listGroups(db);
    expect(groups.find((g) => g.id === groupId)?.draws.map((d) => d.id)).toEqual([draw.id]);
    expect(groups.find((g) => g.id === other.id)?.draws.map((d) => d.id)).toEqual([otherDraw.id]);
  });
});

describe("límite de intentos", () => {
  it("bloquea al superar el límite y se libera cuando pasa el tiempo", async () => {
    const key = `prueba:${token()}`;
    const now = new Date();
    for (let i = 0; i < LOGIN_LIMIT; i++) expect(await takeAttempt(db, key, now)).toBe(true);
    expect(await takeAttempt(db, key, now)).toBe(false);
    expect(await takeAttempt(db, key, new Date(now.getTime() + 16 * 60_000))).toBe(true);
  });
});
