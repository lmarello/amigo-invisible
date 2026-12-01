import { getDb } from "@/db";
import { reveal } from "@/lib/draws";
import { isPublicId, isRetryToken, isUuid } from "@/lib/validation";

const reply = (body: object, status: number) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store, private" } });

const STATUS = { ok: 200, not_found: 404, cancelled: 410, used: 409 } as const;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ publicId: string }> },
) {
  // Exigir JSON evita que un formulario de otro sitio gaste un intento.
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return reply({ status: "invalid" }, 415);
  }

  const { publicId } = await params;
  const body = await request.json().catch(() => null);
  const participantId: unknown = body?.participantId;
  const retryToken: unknown = body?.retryToken;
  if (!isPublicId(publicId) || !isUuid(participantId) || !isRetryToken(retryToken)) {
    return reply({ status: "invalid" }, 400);
  }

  try {
    const result = await reveal(await getDb(), { publicId, participantId, retryToken });
    return reply(result, STATUS[result.status]);
  } catch (error) {
    // Solo el tipo de error: el detalle podría incluir datos del sorteo.
    console.error("Falló el revelado:", error instanceof Error ? error.name : "desconocido");
    return reply({ status: "error" }, 500);
  }
}
