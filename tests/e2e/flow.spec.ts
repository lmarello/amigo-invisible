import { expect, test, type Page } from "@playwright/test";
import { TEST_ADMIN_KEY } from "../../playwright.config";

const NAMES = ["Ana", "Juan", "Sofi", "Abuela Rosa"];
const shots = process.env.SCREENSHOT_DIR;
const shot = async (page: Page, name: string) => {
  if (!shots) return;
  await page.waitForTimeout(1200); // que termine la animación
  await page.screenshot({ path: `${shots}/${name}.png`, fullPage: true });
};

async function login(page: Page) {
  await page.goto("/admin");
  await page.getByLabel("Clave").fill(TEST_ADMIN_KEY);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByRole("heading", { name: "Mis grupos" })).toBeVisible();
}

async function createGroup(page: Page, name: string) {
  await page.getByLabel("Nombre del grupo").fill(name);
  await page.getByRole("button", { name: "Crear grupo" }).click();
  await expect(page.getByRole("heading", { name: "Armá el sorteo" })).toBeVisible();
}

async function createDraw(page: Page, group: string) {
  await login(page);
  await createGroup(page, group);
  for (const name of NAMES) {
    await page.getByLabel("Agregar nombre").fill(name);
    await page.getByLabel("Agregar nombre").press("Enter");
  }
  await page.getByLabel("Nombre del sorteo").fill("Navidad 2026");
  await page.getByLabel("Fecha").fill("2026-12-24");
  await page.getByLabel("Presupuesto").fill("30.000");
  await shot(page, "1-crear");
  await page.getByRole("button", { name: "Sortear", exact: true }).click();
  await expect(page.getByRole("heading", { name: "¡Ya está sorteado!" })).toBeVisible();
  return (await page.getByTestId("link").innerText()).trim();
}

async function choose(page: Page, name: string) {
  await page.getByRole("button", { name }).click();
  await page.getByRole("button", { name: `Sí, soy ${name}` }).click();
}

test("flujo completo: revelar, rehabilitar y volver a sortear", async ({ page, browser }) => {
  const link = await createDraw(page, "Familia");
  await page.getByRole("button", { name: "Copiar link" }).click();
  await expect(page.getByText("¡Link copiado!")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

  const family = await (await browser.newContext()).newPage();
  const problems: string[] = [];
  family.on("pageerror", (error) => problems.push(error.message));
  family.on("console", (msg) => msg.type() === "error" && problems.push(msg.text()));
  const reveals: string[] = [];
  family.on("request", (r) => r.url().endsWith("/reveal") && reveals.push(r.url()));

  const html = await (await family.goto(link))!.text();
  expect(html).not.toMatch(/sealed|retryHash|receiver/i);
  await shot(family, "2-lista");

  await family.getByRole("button", { name: "Ana" }).click();
  await shot(family, "3-confirmar");
  await family.keyboard.press("Escape");
  await expect(family.getByRole("dialog")).toBeHidden();

  await choose(family, "Ana");
  await shot(family, "4-regalo");
  // Elegir el nombre y confirmar no revela ni gasta nada.
  expect(reveals).toHaveLength(0);
  await expect(family.getByTestId("result")).toBeEmpty();

  const responsePromise = family.waitForResponse((r) => r.url().endsWith("/reveal"));
  await family.getByRole("button", { name: "Abrir mi regalo" }).click();
  const response = await responsePromise;
  expect(response.headers()["cache-control"]).toContain("no-store");
  const body = await response.json();
  expect(Object.keys(body).sort()).toEqual(["name", "status"]);
  expect(NAMES.filter((n) => n !== "Ana")).toContain(body.name);
  await expect(family.getByTestId("result")).toHaveText(body.name);
  await shot(family, "5-resultado");

  await family.getByRole("button", { name: "Ya lo memoricé" }).click();
  await expect(family.getByText("Secreto guardado.")).toBeVisible();
  await expect(family.getByTestId("result")).toHaveCount(0);
  await shot(family, "6-fin");
  await family.reload();
  await expect(family.getByRole("button", { name: "Ana" })).toBeDisabled();

  await page.reload();
  await expect(page.getByRole("heading", { name: "1 de 4 ya revelaron" })).toBeVisible();
  await shot(page, "7-panel");
  await page.getByRole("button", { name: "Rehabilitar a Ana" }).click();
  await page.getByRole("button", { name: "Sí, rehabilitar" }).click();
  await expect(page.getByText("Falta revelar · Se habilitó otra vez")).toBeVisible();

  await family.reload();
  await family.getByRole("button", { name: "Ana" }).click();
  await expect(family.getByText("Quien organiza te rehabilitó")).toBeVisible();
  await shot(family, "8-rehabilitado");

  await page.getByRole("button", { name: "Volver a sortear" }).click();
  await page.getByRole("button", { name: "Sí, sortear" }).click();
  await expect(page.getByTestId("link")).not.toHaveText(link);

  // Una pestaña que quedó abierta con el sorteo viejo tampoco puede revelar.
  await family.getByRole("button", { name: "Sí, soy Ana" }).click();
  await family.getByRole("button", { name: "Abrir mi regalo" }).click();
  await expect(family.getByText("Este sorteo fue anulado")).toBeVisible();
  await family.goto(link);
  await expect(family.getByRole("heading", { name: "Sorteo anulado" })).toBeVisible();

  // El 410 de la pestaña vieja es el único error esperado.
  expect(problems.filter((p) => !p.includes("410"))).toEqual([]);
});

test("si se corta la conexión después de revelar, se puede reintentar", async ({ page, browser }) => {
  const link = await createDraw(page, "Cortes");
  const family = await (await browser.newContext()).newPage();
  await family.goto(link);
  await choose(family, "Juan");

  const tokens: string[] = [];
  let serverName = "";
  await family.route("**/reveal", async (route) => {
    tokens.push(route.request().postDataJSON().retryToken);
    const response = await route.fetch();
    if (tokens.length === 1) {
      // El server ya lo marcó como revelado, pero la respuesta nunca llega.
      serverName = (await response.json()).name;
      return route.abort("connectionreset");
    }
    return route.fulfill({ response });
  });
  await family.getByRole("button", { name: "Abrir mi regalo" }).click();
  await family.getByRole("button", { name: "Reintentar" }).click();
  await expect(family.getByTestId("result")).toHaveText(serverName);
  expect(tokens).toHaveLength(2);
  expect(tokens[0]).toBe(tokens[1]);
});

test("el panel y sus acciones están protegidos", async ({ page, playwright, baseURL }) => {
  await login(page);
  const requestPromise = page.waitForRequest(
    (r) => r.method() === "POST" && Boolean(r.headers()["next-action"]),
  );
  await createGroup(page, "Privado");
  const original = await requestPromise;

  // Repite la misma acción de "Crear grupo", pero sin la cookie.
  const anonymous = await playwright.request.newContext({ baseURL });
  const headers = original.headers();
  const replay = await anonymous.post("/admin", {
    headers: {
      "next-action": headers["next-action"],
      "content-type": headers["content-type"],
      accept: headers.accept,
      origin: baseURL!,
    },
    data: original.postDataBuffer()!,
    maxRedirects: 0,
  });
  // Tiene que llegar a la acción y que la corte requireAdmin (redirige a /admin).
  expect(replay.headers()["x-action-redirect"] ?? replay.headers().location).toContain("/admin");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Privado" })).toHaveCount(1);

  const cookie = (await page.context().cookies()).find((c) => c.name === "admin");
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });

  await page.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(page.getByLabel("Clave")).toBeVisible();
  await page.goto("/admin/sorteos/00000000-0000-4000-8000-000000000000");
  await expect(page).toHaveURL(/\/admin$/);

  await page.getByLabel("Clave").fill("incorrecta");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("La clave no es correcta.")).toBeVisible();
  for (let i = 0; i < 10; i++) {
    const done = page.waitForResponse((r) => r.request().method() === "POST");
    await page.getByLabel("Clave").fill("incorrecta");
    await page.getByRole("button", { name: "Entrar" }).click();
    await done;
    await expect(page.getByRole("button", { name: "Entrar", exact: true })).toBeEnabled();
  }
  // Pasado el límite, ni la clave correcta sirve.
  await page.getByLabel("Clave").fill(TEST_ADMIN_KEY);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("Demasiados intentos")).toBeVisible();
});
