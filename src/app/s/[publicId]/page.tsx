import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { FullScreenMessage } from "@/components/full-screen-message";
import { getDb } from "@/db";
import { getDrawInfo, getPublicDraw } from "@/lib/draws";
import { formatShortDate } from "@/lib/format";
import { isPublicId } from "@/lib/validation";
import { RevealFlow } from "./reveal-flow";

type Props = { params: Promise<{ publicId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await connection();
  const { publicId } = await params;
  const draw = isPublicId(publicId) ? await getDrawInfo(await getDb(), publicId) : null;
  if (!draw) return {};

  const title = `Amigo Invisible · ${draw.title}`;
  const description =
    draw.status === "cancelled"
      ? "Este sorteo fue anulado."
      : "Entrá y descubrí a quién le regalás." +
        (draw.eventDate ? ` Intercambio: ${formatShortDate(draw.eventDate)}.` : "");
  return {
    title,
    description,
    openGraph: { title, description, type: "website", locale: "es_AR", url: `/s/${publicId}` },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function DrawPage({ params }: Props) {
  await connection();
  const { publicId } = await params;
  if (!isPublicId(publicId)) notFound();

  const draw = await getPublicDraw(await getDb(), publicId);
  if (!draw) notFound();
  if (draw.status === "cancelled") {
    return (
      <FullScreenMessage title="Sorteo anulado">
        <p>
          Se volvió a sortear, así que <strong>el resultado anterior ya no vale</strong>. Pedile el
          link nuevo a quien organiza.
        </p>
      </FullScreenMessage>
    );
  }
  return <RevealFlow draw={draw} />;
}
