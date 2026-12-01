import { eq, lt, sql } from "drizzle-orm";
import { rateLimits } from "@/db/schema";
import type { Db } from "@/db/types";

export const LOGIN_LIMIT = 10;
const WINDOW_MS = 15 * 60 * 1000;

/** Suma un intento y dice si está permitido. Es un solo upsert, así que es atómico. */
export async function takeAttempt(db: Db, key: string, now = new Date()): Promise<boolean> {
  await db.delete(rateLimits).where(lt(rateLimits.resetAt, now));
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, resetAt: new Date(now.getTime() + WINDOW_MS) })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });
  return row.count <= LOGIN_LIMIT;
}

export const clearAttempts = (db: Db, key: string) =>
  db.delete(rateLimits).where(eq(rateLimits.key, key));
