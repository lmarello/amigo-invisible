import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createSessionToken, isValidSession, SESSION_SECONDS } from "./session";

const production = process.env.NODE_ENV === "production";
// __Host- obliga a usar HTTPS y a que la cookie sea solo de este dominio.
const COOKIE = production ? "__Host-admin" : "admin";
const options = {
  httpOnly: true,
  secure: production,
  sameSite: "lax",
  path: "/",
} as const;

export const isAdmin = async () => isValidSession((await cookies()).get(COOKIE)?.value);

/** Va primero en cada página y acción del panel: las acciones se pueden llamar por POST. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) redirect("/admin");
}

export async function startSession() {
  (await cookies()).set(COOKIE, createSessionToken(), { ...options, maxAge: SESSION_SECONDS });
}

export async function endSession() {
  (await cookies()).set(COOKIE, "", { ...options, maxAge: 0 });
}
