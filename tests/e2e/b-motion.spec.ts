import { expect, test, type Browser, type Page } from "@playwright/test";
// Corre antes que flow.spec.ts, que termina bloqueando el ingreso a propósito.
import { TEST_ADMIN_KEY } from "../../playwright.config";

const NAMES = ["Ana", "Juan", "Sofi", "Martín"];
const shots = process.env.SCREENSHOT_DIR;
let link: string;

test.beforeAll(async ({ browser, baseURL }) => {
  const page = await browser.newPage({ baseURL });
  await page.goto("/admin");
  await page.getByLabel("Clave").fill(TEST_ADMIN_KEY);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByLabel("Nombre del grupo").fill("Animaciones");
  await page.getByRole("button", { name: "Crear grupo" }).click();
  for (const name of [...NAMES, "Sobra"]) {
    await page.getByLabel("Agregar nombre").fill(name);
    await page.getByLabel("Agregar nombre").press("Enter");
  }
  await page.getByLabel("Nombre del sorteo").fill("Navidad 2026");
  // Quita un nombre y sortea en el mismo instante, antes de que termine de irse.
  await page.evaluate(() => {
    document.querySelector<HTMLButtonElement>('[aria-label="Quitar a Sobra"]')!.click();
    document.querySelector<HTMLButtonElement>('form button[type="submit"].btn')!.click();
  });
  await expect(page.getByRole("heading", { name: "0 de 4 ya revelaron" })).toBeVisible();
  await expect(page.getByText("Sobra")).toHaveCount(0);
  link = (await page.getByTestId("link").innerText()).trim();
  await page.close();
});

async function open(browser: Browser, name: string, options = {}, before?: (page: Page) => Promise<unknown>) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, ...options });
  const page = await context.newPage();
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(error.message));
  await before?.(page);
  await page.goto(link);
  await page.getByRole("button", { name }).click();
  return { page, problems };
}

test("el paquetito se convierte en el regalo y todo el recorrido termina bien", async ({ browser }) => {
  const { page, problems } = await open(browser, "Juan", {}, (p) =>
    p.addInitScript(() => {
      const w = window as unknown as { transitions: string[]; sheetShown: boolean };
      w.transitions = [];
      const original = document.startViewTransition.bind(document);
      document.startViewTransition = ((update: () => void) => {
        w.sheetShown = Boolean(document.querySelector('dialog:not([data-leaving="true"])'));
        const transition = original(update);
        transition.ready.then(
          () => {
            const names = document
              .getAnimations()
              .map((a) => (a.effect as KeyframeEffect).pseudoElement ?? "");
            w.transitions.push(names.some((n) => n.includes("group(gift)")) ? "gift" : "root");
          },
          (error) => w.transitions.push(`falló: ${error}`),
        );
        return transition;
      }) as typeof document.startViewTransition;
    }),
  );
  const wrap = () =>
    page.evaluate(() =>
      getComputedStyle(document.querySelector('[data-picked="true"], [data-shaking]')!).getPropertyValue("--wrap"),
    );
  await page.waitForTimeout(500);
  const chosen = await wrap();

  // Cancelar con Escape y volver a elegir.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.getByRole("button", { name: "Juan" }).click();
  await page.waitForTimeout(400);

  await page.getByRole("button", { name: "Sí, soy Juan" }).click();
  await expect(page.getByRole("button", { name: "Abrir mi regalo" })).toBeVisible();
  await page.waitForTimeout(700);
  expect(await wrap()).toBe(chosen);
  expect(
    await page.evaluate(() => {
      const w = window as unknown as { transitions: string[]; sheetShown: boolean };
      return [w.transitions, w.sheetShown];
    }),
  ).toEqual([["gift"], false]);
  if (shots) await page.screenshot({ path: `${shots}/m1-regalo.png` });

  const started = Date.now();
  await page.getByRole("button", { name: "Abrir mi regalo" }).click();
  await expect(page.locator('[data-shaking="true"]')).toBeVisible();
  await expect(page.getByTestId("result")).not.toBeEmpty();
  expect(Date.now() - started).toBeGreaterThan(700);
  if (shots) {
    for (const [i, wait] of [150, 250, 500, 700].entries()) {
      await page.waitForTimeout(wait);
      await page.screenshot({ path: `${shots}/m${i + 2}-apertura.png` });
    }
  }
  await page.waitForTimeout(2600);
  await page.getByRole("button", { name: "Ya lo memoricé" }).click();
  await expect(page.getByText("Guardando el secreto…")).toBeVisible();
  if (shots) {
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${shots}/m6-cierre.png` });
  }
  await expect(page.getByText("Secreto guardado.")).toBeVisible();
  await expect(page.getByTestId("result")).toHaveCount(0);
  await page.getByRole("button", { name: "Volver a la lista" }).click();
  await expect(page.getByRole("button", { name: "Juan" })).toBeDisabled();
  expect(problems).toEqual([]);
});

test("si falla internet, deja de temblar; si se sale, el nombre no aparece después", async ({ browser }) => {
  const { page, problems } = await open(browser, "Ana");
  await page.getByRole("button", { name: "Sí, soy Ana" }).click();

  await page.route("**/reveal", (route) => route.abort());
  await page.getByRole("button", { name: "Abrir mi regalo" }).click();
  await expect(page.getByRole("button", { name: "Reintentar" })).toBeEnabled();
  await expect(page.locator('[data-shaking="true"]')).toHaveCount(0);
  await expect(page.getByTestId("result")).toBeEmpty();
  await page.unroute("**/reveal");

  // La respuesta ya llegó, pero se sale de la página durante el suspenso.
  const response = page.waitForResponse((r) => r.url().endsWith("/reveal"));
  await page.getByRole("button", { name: "Reintentar" }).click();
  const { name } = await (await response).json();
  expect(NAMES).toContain(name);
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await expect(page.getByRole("heading", { name: "¿Quién sos?" })).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(page.getByTestId("result")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "¿Quién sos?" })).toBeVisible();
  expect(problems).toEqual([]);
});

test("con Reducir movimiento no se anima nada ni vibra", async ({ browser }) => {
  const { page, problems } = await open(browser, "Sofi", { reducedMotion: "reduce" }, (p) =>
    p.addInitScript(() => {
      const w = window as unknown as { effects: string[] };
      w.effects = [];
      navigator.vibrate = () => Boolean(w.effects.push("vibrar"));
      document.startViewTransition = (() => w.effects.push("transición")) as never;
    }),
  );
  const running = () =>
    page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running").length);
  expect(await running()).toBe(0);
  await page.getByRole("button", { name: "Sí, soy Sofi" }).click();
  expect(await running()).toBe(0);
  await page.getByRole("button", { name: "Abrir mi regalo" }).click();
  await expect(page.getByTestId("result")).not.toBeEmpty();
  expect(await running()).toBe(0);
  await expect(page.locator(".gift-card")).toHaveCSS("opacity", "1");
  await expect(page.locator(".gift-confetti").first()).toHaveCSS("opacity", "0");
  if (shots) await page.screenshot({ path: `${shots}/m7-sin-movimiento.png` });
  await page.getByRole("button", { name: "Ya lo memoricé" }).click();
  await expect(page.getByText("Secreto guardado.")).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { effects: string[] }).effects)).toEqual([]);
  expect(problems).toEqual([]);
});

test("sin soporte para transiciones, funciona igual", async ({ browser }) => {
  const { page, problems } = await open(browser, "Martín", {}, (p) =>
    p.addInitScript(() => {
      delete (Document.prototype as Partial<Document>).startViewTransition;
    }),
  );
  expect(await page.evaluate(() => "startViewTransition" in document)).toBe(false);
  await page.getByRole("button", { name: "Sí, soy Martín" }).click();
  if (shots) {
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${shots}/m8-verde.png` });
  }
  await page.getByRole("button", { name: "Abrir mi regalo" }).click();
  await expect(page.getByTestId("result")).not.toBeEmpty();
  await page.getByRole("button", { name: "Ya lo memoricé" }).click();
  await expect(page.getByText("Secreto guardado.")).toBeVisible();
  expect(problems).toEqual([]);
});
