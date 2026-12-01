import { createHash } from "node:crypto";
import { cpus } from "node:os";
import { resolve } from "node:path";
import { defineConfig } from "@playwright/test";

const port = 3100;
const baseURL = `http://localhost:${port}`;

// Claves falsas, solo para los tests. La base vive en memoria y se borra al terminar.
export const TEST_ADMIN_KEY = "clave-solo-para-tests";

// Ver scripts/chrome-arm64.sh
const underRosetta =
  process.platform === "darwin" &&
  process.arch === "x64" &&
  Boolean(cpus()[0]?.model.startsWith("Apple"));
const browser = underRosetta
  ? { launchOptions: { executablePath: resolve("scripts/chrome-arm64.sh") } }
  : { channel: "chrome" };

export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL,
    ...browser,
    viewport: { width: 390, height: 844 },
    locale: "es-AR",
    permissions: ["clipboard-read", "clipboard-write"],
  },
  webServer: {
    command: `pnpm exec next dev -p ${port}`,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: "",
      PGLITE_DIR: "memory://",
      APP_URL: baseURL,
      ADMIN_KEY_HASH: createHash("sha256").update(TEST_ADMIN_KEY).digest("hex"),
      SESSION_SECRET: "secreto-falso-solo-para-los-tests-e2e",
      RESULTS_KEY: Buffer.alloc(32, 7).toString("base64"),
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
