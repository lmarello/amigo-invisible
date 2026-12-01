import { createHmac } from "node:crypto";
import { safeEqual, sha256 } from "./crypto";

export const SESSION_SECONDS = 30 * 24 * 60 * 60;

function adminKeyHash(): string {
  const hash = process.env.ADMIN_KEY_HASH ?? "";
  if (!/^[0-9a-f]{64}$/.test(hash)) throw new Error("Falta ADMIN_KEY_HASH o no es válido");
  return hash;
}

function sessionSecret(): string {
  const secret = process.env.SESSION_SECRET ?? "";
  if (secret.length < 32) throw new Error("SESSION_SECRET tiene que tener al menos 32 caracteres");
  return secret;
}

export const hmac = (value: string) =>
  createHmac("sha256", sessionSecret()).update(value).digest("base64url");

// SHA-256 alcanza porque la clave son 32 bytes aleatorios, no una contraseña
// elegida por una persona.
export const isAdminKey = (key: string) => safeEqual(sha256(key), adminKeyHash());

// La firma incluye el hash de la clave: si cambia la clave, se cierran las sesiones.
const sign = (expires: string) => hmac(`admin-session:${expires}:${adminKeyHash()}`);

export function createSessionToken(now = Date.now()): string {
  const expires = String(Math.floor(now / 1000) + SESSION_SECONDS);
  return `${expires}.${sign(expires)}`;
}

export function isValidSession(token: string | undefined, now = Date.now()): boolean {
  const [expires, signature, ...rest] = (token ?? "").split(".");
  if (!/^\d{1,12}$/.test(expires) || !signature || rest.length) return false;
  return safeEqual(signature, sign(expires)) && Number(expires) * 1000 > now;
}
