import { defineConfig } from "drizzle-kit";

// Las credenciales para migrar van aparte, así el desarrollo local
// nunca se conecta sin querer a la base real.
try {
  process.loadEnvFile(".env.migrate");
} catch {
  // Alcanza con tener DATABASE_URL en el entorno. Para `generate` no hace falta.
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
});
