import { randomBytes, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { openResult, sealResult, sha256 } from "@/lib/crypto";
import { createSessionToken, isAdminKey, isValidSession, SESSION_SECONDS } from "@/lib/session";
import { assignReceivers } from "@/lib/shuffle";
import { parseDraw } from "@/lib/validation";

beforeEach(() => {
  process.env.RESULTS_KEY = randomBytes(32).toString("base64");
  process.env.SESSION_SECRET = randomBytes(32).toString("base64url");
  process.env.ADMIN_KEY_HASH = sha256("clave-de-prueba");
});

describe("sorteo", () => {
  it("todos regalan y reciben una vez, y nadie se saca a sí mismo", () => {
    for (let n = 3; n <= 50; n++) {
      const ids = Array.from({ length: n }, () => randomUUID() as string);
      for (let run = 0; run < 100; run++) {
        const result = assignReceivers(ids);
        expect(new Set(result)).toEqual(new Set(ids));
        expect(result).toHaveLength(n);
        expect(result.some((id, i) => id === ids[i])).toBe(false);
      }
    }
  });

  it("reparte parejo las 9 combinaciones posibles entre 4 personas", () => {
    const counts = new Map<string, number>();
    const runs = 18_000;
    for (let i = 0; i < runs; i++) {
      const key = assignReceivers(["a", "b", "c", "d"]).join("");
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    expect(counts.size).toBe(9);
    // Se esperan 2000 de cada una; ±300 son unos 7 desvíos estándar.
    for (const count of counts.values()) expect(Math.abs(count - runs / 9)).toBeLessThan(300);
  });

  it("rechaza listas imposibles en vez de quedarse en un bucle", () => {
    expect(() => assignReceivers(["a"])).toThrow();
    expect(() => assignReceivers(["a", "a"])).toThrow();
  });
});

describe("cifrado", () => {
  const [draw, person, receiver] = [randomUUID(), randomUUID(), randomUUID()];

  it("descifra lo que cifró, sin dejar el ID a la vista ni repetir el texto", () => {
    const sealed = sealResult(draw, person, receiver);
    expect(openResult(draw, person, sealed)).toBe(receiver);
    expect(sealed).not.toContain(receiver);
    expect(sealResult(draw, person, receiver)).not.toBe(sealed);
    expect(sealResult(draw, person, randomUUID())).toHaveLength(sealed.length);
  });

  it("falla con otra persona, otro sorteo, otra clave o datos alterados", () => {
    const sealed = sealResult(draw, person, receiver);
    expect(() => openResult(draw, randomUUID(), sealed)).toThrow();
    expect(() => openResult(randomUUID(), person, sealed)).toThrow();
    const parts = sealed.split(".");
    parts[3] = (parts[3][0] === "A" ? "B" : "A") + parts[3].slice(1);
    expect(() => openResult(draw, person, parts.join("."))).toThrow();
    process.env.RESULTS_KEY = randomBytes(32).toString("base64");
    expect(() => openResult(draw, person, sealed)).toThrow();
  });

  it("no funciona sin una clave válida", () => {
    process.env.RESULTS_KEY = "corta";
    expect(() => sealResult(draw, person, receiver)).toThrow("RESULTS_KEY");
  });
});

describe("sesión de admin", () => {
  it("acepta solo la clave correcta", () => {
    expect(isAdminKey("clave-de-prueba")).toBe(true);
    expect(isAdminKey("otra")).toBe(false);
    expect(isAdminKey("")).toBe(false);
  });

  it("vence y rechaza tokens inventados o modificados", () => {
    const now = Date.now();
    const token = createSessionToken(now);
    const [expires, signature] = token.split(".");
    expect(isValidSession(token, now)).toBe(true);
    expect(isValidSession(token, now + (SESSION_SECONDS + 1) * 1000)).toBe(false);
    expect(isValidSession(`${Number(expires) + 1000}.${signature}`, now)).toBe(false);
    for (const bad of [undefined, "", ".", "x.y", `${expires}.`, `${token}.x`]) {
      expect(isValidSession(bad, now)).toBe(false);
    }
  });

  it("se cierra si cambia la clave o SESSION_SECRET", () => {
    const token = createSessionToken();
    process.env.ADMIN_KEY_HASH = sha256("clave-nueva");
    expect(isValidSession(token)).toBe(false);
    process.env.ADMIN_KEY_HASH = sha256("clave-de-prueba");
    expect(isValidSession(token)).toBe(true);
    process.env.SESSION_SECRET = randomBytes(32).toString("base64url");
    expect(isValidSession(token)).toBe(false);
  });

  it("sin configuración, no deja entrar a nadie", () => {
    delete process.env.ADMIN_KEY_HASH;
    expect(() => isAdminKey("")).toThrow("ADMIN_KEY_HASH");
  });
});

describe("validación", () => {
  const base = { title: "Navidad", names: ["Ana", "Juan", "Sofi"] };

  it("limpia los datos", () => {
    expect(
      parseDraw({ ...base, names: [" Ana ", "Abuela  Rosa", "Juan"], budget: "$30.000", eventDate: "2026-12-24" }),
    ).toEqual({
      title: "Navidad",
      names: ["Ana", "Abuela Rosa", "Juan"],
      budget: 30000,
      eventDate: "2026-12-24",
      message: null,
    });
  });

  it.each([
    ["pocas personas", { names: ["Ana", "Juan"] }],
    ["nombres repetidos", { names: ["Ana", " ANA ", "Juan"] }],
    ["acentos escritos distinto", { names: ["José", "José", "Ana"] }],
    ["nombre vacío", { names: ["Ana", "Juan", "  "] }],
    ["fecha imposible", { eventDate: "2026-02-31" }],
    ["presupuesto con centavos", { budget: "30,50" }],
    ["presupuesto ambiguo", { budget: "30.50" }],
    ["sin título", { title: "" }],
  ])("rechaza: %s", (_label, change) => {
    expect(() => parseDraw({ ...base, ...change })).toThrow();
  });
});
