import { writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { TEST_ADMIN_KEY } from "../../playwright.config";

test("preview de WhatsApp y pedidos inválidos", async ({ page, request }) => {
  await page.goto("/admin");
  await page.getByLabel("Clave").fill(TEST_ADMIN_KEY);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByLabel("Nombre del grupo").fill("Preview");
  await page.getByRole("button", { name: "Crear grupo" }).click();
  for (const name of ["Zulema", "Ximena", "Wanda"]) {
    await page.getByLabel("Agregar nombre").fill(name);
    await page.getByRole("button", { name: "Agregar" }).click();
  }
  await page.getByLabel("Nombre del sorteo").fill("Navidad 2026");
  await page.getByLabel("Fecha").fill("2026-12-24");
  await page.getByRole("button", { name: "Sortear", exact: true }).click();
  const link = (await page.getByTestId("link").innerText()).trim();

  // WhatsApp no ejecuta JavaScript: los metadatos tienen que venir en el <head>.
  const response = await request.get(link, { headers: { "User-Agent": "WhatsApp/2.23.20.0" } });
  expect(response.headers()["x-robots-tag"]).toContain("noindex");
  const head = (await response.text()).split("</head>")[0];
  expect(head).toContain('property="og:title" content="Amigo Invisible · Navidad 2026"');
  expect(head).toContain("Intercambio: 24/12.");
  expect(head).not.toMatch(/Zulema|Ximena|Wanda/);

  const imageUrl = head.match(/property="og:image" content="([^"]+)"/)![1].replaceAll("&amp;", "&");
  expect(imageUrl).toMatch(/^https?:\/\//);
  const image = await request.get(imageUrl);
  expect(image.status()).toBe(200);
  expect(image.headers()["content-type"]).toContain("image/png");
  const png = await image.body();
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(png.length).toBeLessThan(300_000);
  if (process.env.SCREENSHOT_DIR) await writeFile(`${process.env.SCREENSHOT_DIR}/9-whatsapp.png`, png);

  // Abrir el link y su preview no reveló nada.
  await page.reload();
  await expect(page.getByRole("heading", { name: "0 de 3 ya revelaron" })).toBeVisible();

  const api = `/api/s/${link.split("/").pop()}/reveal`;
  expect((await request.get(api)).status()).toBe(405);
  expect((await request.post(api, { form: { participantId: "x" } })).status()).toBe(415);
  expect((await request.post(api, { data: { participantId: "x", retryToken: "x" } })).status()).toBe(400);
  expect((await request.post(api, { data: {} })).status()).toBe(400);
  expect((await request.get("/s/AAAAAAAAAAAAAAAAAAAAAA")).status()).toBe(404);
});
