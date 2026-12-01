import "server-only";
import * as schema from "./schema";
import type { Db } from "./types";

// Una sola conexión por proceso, aunque Next recargue los módulos en desarrollo.
const store = globalThis as typeof globalThis & { __db?: Promise<Db> };

async function connect(): Promise<Db> {
  const url = process.env.DATABASE_URL;

  if (url) {
    const { Pool } = await import("pg");
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const pool = new Pool({ connectionString: url, max: 5, idleTimeoutMillis: 5_000 });
    // Sin este listener, una conexión inactiva que se corta tira abajo el proceso.
    pool.on("error", () => console.error("Se cortó una conexión inactiva con la base"));
    return drizzle(pool, { schema }) as unknown as Db;
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error("Falta DATABASE_URL");
  }

  // Desarrollo: Postgres embebido, sin instalar nada.
  const { mkdir } = await import("node:fs/promises");
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  const dir = process.env.PGLITE_DIR ?? ".data/pglite";
  if (!dir.startsWith("memory://")) await mkdir(dir, { recursive: true });
  const db = drizzle(new PGlite(dir), { schema });
  await migrate(db, { migrationsFolder: "drizzle" });
  return db as unknown as Db;
}

export function getDb(): Promise<Db> {
  store.__db ??= connect().catch((error) => {
    store.__db = undefined;
    throw error;
  });
  return store.__db;
}
