import { randomInt } from "node:crypto";

/**
 * Asigna a cada ID otro ID distinto. Mezcla (Fisher–Yates) y repite si alguien
 * se sacó a sí mismo: así todas las combinaciones válidas son igual de probables.
 */
export function assignReceivers(ids: readonly string[]): string[] {
  if (ids.length < 2 || new Set(ids).size !== ids.length) {
    throw new Error("Se necesitan al menos dos IDs, sin repetir");
  }
  for (;;) {
    const result = [...ids];
    for (let i = result.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [result[i], result[j]] = [result[j], result[i]];
    }
    if (result.every((id, i) => id !== ids[i])) return result;
  }
}
