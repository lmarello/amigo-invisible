export const MIN_PEOPLE = 3;
export const MAX_PEOPLE = 50;
export const MAX_NAME = 40;

export class InputError extends Error {}

export const cleanText = (value: unknown) =>
  typeof value === "string" ? value.normalize("NFC").replace(/\s+/g, " ").trim() : "";

/** "Ana", " ana " y "ANA" cuentan como el mismo nombre. */
export const nameKey = (name: string) =>
  cleanText(name).normalize("NFKC").toLocaleLowerCase("es-AR");

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string =>
  typeof value === "string" && UUID.test(value);

/** 16 bytes aleatorios en base64url. */
export const isPublicId = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{22}$/.test(value);

/** 32 bytes aleatorios en base64url. */
export const isRetryToken = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{43}$/.test(value);

function required(value: unknown, label: string, max: number): string {
  const text = cleanText(value);
  if (!text) throw new InputError(`Completá ${label}.`);
  if (text.length > max) throw new InputError(`Usá hasta ${max} caracteres para ${label}.`);
  return text;
}

export function parseGroup(input: { name: unknown }) {
  return { name: required(input.name, "el nombre del grupo", 60) };
}

export type DrawInput = {
  title: string;
  eventDate: string | null;
  budget: number | null;
  message: string | null;
  names: string[];
};

export function parseDraw(raw: unknown): DrawInput {
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const title = required(input.title, "el nombre del sorteo", 60);

  if (!Array.isArray(input.names)) throw new InputError("Agregá participantes.");
  if (input.names.length < MIN_PEOPLE) {
    throw new InputError(`Agregá al menos ${MIN_PEOPLE} personas.`);
  }
  if (input.names.length > MAX_PEOPLE) {
    throw new InputError(`Pueden participar hasta ${MAX_PEOPLE} personas.`);
  }
  const names = input.names.map((name) => required(name, "todos los nombres", MAX_NAME));
  if (new Set(names.map(nameKey)).size !== names.length) {
    throw new InputError("Hay nombres repetidos.");
  }

  const eventDate = cleanText(input.eventDate) || null;
  if (eventDate) {
    const parsed = new Date(`${eventDate}T00:00:00Z`);
    const valid =
      /^\d{4}-\d{2}-\d{2}$/.test(eventDate) &&
      !Number.isNaN(parsed.getTime()) &&
      parsed.toISOString().startsWith(eventDate);
    if (!valid) throw new InputError("Revisá la fecha.");
  }

  // Acepta "30000", "30.000" y "$30.000".
  const rawBudget = cleanText(input.budget);
  let budget: number | null = null;
  if (rawBudget) {
    if (!/^\$?\s?(\d+|\d{1,3}(\.\d{3})+)$/.test(rawBudget)) {
      throw new InputError("Escribí el presupuesto sin centavos, por ejemplo 30.000.");
    }
    budget = Number(rawBudget.replace(/\D/g, ""));
    if (budget < 1 || budget > 2_000_000_000) throw new InputError("Revisá el presupuesto.");
  }

  const message = cleanText(input.message) || null;
  if (message && message.length > 300) {
    throw new InputError("Usá hasta 300 caracteres para el mensaje.");
  }

  return { title, eventDate, budget, message, names };
}
