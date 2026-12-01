/**
 * Genera las claves de la app.
 *   pnpm setup:keys          → las guarda en .env.local (desarrollo)
 *   pnpm setup:keys --print  → muestra otras, para cargar en Vercel (producción)
 * La clave de admin se muestra una sola vez y no se guarda en ningún archivo.
 */
import { createHash, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";

const adminKey = randomBytes(32).toString("base64url");
const env = [
  `ADMIN_KEY_HASH=${createHash("sha256").update(adminKey).digest("hex")}`,
  `SESSION_SECRET=${randomBytes(32).toString("base64url")}`,
  `RESULTS_KEY=${randomBytes(32).toString("base64")}`,
  "",
].join("\n");

if (process.argv.includes("--print")) {
  console.log("\nVariables para Vercel (marcalas como sensibles):\n");
  console.log(env);
  console.log("Guardá RESULTS_KEY en tu gestor de contraseñas: sin ella no se leen los resultados.");
} else {
  try {
    // "wx" falla si el archivo existe: nunca pisa claves que ya estén en uso.
    writeFileSync(".env.local", env, { flag: "wx", mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    console.error("Ya existe .env.local y no lo modifiqué. Para empezar de cero, renombralo antes.");
    process.exit(1);
  }
  console.log("\nGuardé la configuración en .env.local");
}

console.log("\nTu clave de admin (guardala ahora, no se vuelve a mostrar):\n");
console.log(adminKey + "\n");
