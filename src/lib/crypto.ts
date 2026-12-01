import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";

function resultsKey(): Buffer {
  const key = Buffer.from(process.env.RESULTS_KEY ?? "", "base64");
  if (key.length !== 32) throw new Error("RESULTS_KEY tiene que ser de 32 bytes en base64");
  return key;
}

// Ata el texto cifrado a su fila: copiado a otra persona o sorteo, no se puede abrir.
const context = (drawId: string, participantId: string) =>
  Buffer.from(`amigo-invisible:v1:${drawId}:${participantId}`);

export function sealResult(drawId: string, participantId: string, receiverId: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", resultsKey(), iv, { authTagLength: 16 });
  cipher.setAAD(context(drawId, participantId));
  const body = Buffer.concat([cipher.update(receiverId, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), body]
    .map((part) => (typeof part === "string" ? part : part.toString("base64url")))
    .join(".");
}

export function openResult(drawId: string, participantId: string, sealed: string): string {
  const [version, iv, tag, body, ...rest] = sealed.split(".");
  if (version !== "v1" || !iv || !tag || !body || rest.length) {
    throw new Error("Resultado cifrado inválido");
  }
  const decipher = createDecipheriv("aes-256-gcm", resultsKey(), Buffer.from(iv, "base64url"), {
    authTagLength: 16,
  });
  decipher.setAAD(context(drawId, participantId));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(body, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** Compara sin revelar, por el tiempo que tarda, cuánto coincide. */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(Buffer.from(sha256(a), "hex"), Buffer.from(sha256(b), "hex"));
}
