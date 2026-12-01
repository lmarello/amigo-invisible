import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { connection } from "next/server";
import { getDb } from "@/db";
import { getDrawInfo } from "@/lib/draws";
import { isPublicId } from "@/lib/validation";

export const alt = "Un regalo y la pregunta: ¿A quién le regalás?";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const fonts = Promise.all([
  readFile(join(process.cwd(), "assets/bricolage-grotesque-latin-800-normal.woff")),
  readFile(join(process.cwd(), "assets/dm-sans-latin-700-normal.woff")),
]);

// Nunca incluye participantes: cualquiera que vea el mensaje ve esta imagen.
export default async function Image({ params }: { params: Promise<{ publicId: string }> }) {
  await connection();
  const { publicId } = await params;
  const draw = isPublicId(publicId) ? await getDrawInfo(await getDb(), publicId) : null;
  if (!draw) return new Response("No encontrado", { status: 404 });
  const [display, sans] = await fonts;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          backgroundColor: "#0E4B3C",
          color: "white",
          fontFamily: "DM Sans",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 72,
            top: 0,
            width: 640,
            height: 630,
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            gap: 28,
          }}
        >
          <div style={{ display: "flex", fontSize: 38, color: "#FFC94A" }}>{draw.title}</div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontFamily: "Bricolage",
              fontSize: 100,
              lineHeight: 1,
              letterSpacing: -3,
            }}
          >
            <span>¿A quién</span>
            <span>le regalás?</span>
          </div>
          <div style={{ display: "flex", fontSize: 38, color: "#D5EBDD" }}>
            {draw.status === "cancelled" ? "Este sorteo fue anulado." : "Entrá y abrí tu regalo."}
          </div>
        </div>
        <svg
          width="410"
          height="520"
          viewBox="0 0 410 520"
          style={{ position: "absolute", left: 735, top: 50, transform: "rotate(5deg)" }}
        >
          <rect x="29" y="220" width="352" height="284" rx="34" fill="#D1341B" />
          {Array.from({ length: 30 }, (_, i) => (
            <circle
              key={i}
              cx={60 + (i % 6) * 58}
              cy={260 + Math.floor(i / 6) * 48}
              r="7"
              fill="#E67B69"
            />
          ))}
          <rect x="173" y="220" width="64" height="284" fill="#FFC94A" />
          <rect x="5" y="146" width="400" height="90" rx="24" fill="#E8472C" />
          <rect x="173" y="146" width="64" height="90" fill="#FFC94A" />
          <path
            d="M205 130C171 56 103 45 100 90C97 136 160 147 205 130Z"
            fill="#FFC94A"
            transform="translate(0 14)"
          />
          <path
            d="M205 130C239 56 307 45 310 90C313 136 250 147 205 130Z"
            fill="#FFC94A"
            transform="translate(0 14)"
          />
          <rect x="180" y="112" width="50" height="50" rx="16" fill="#E5A91D" />
        </svg>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Bricolage", data: display, weight: 800, style: "normal" },
        { name: "DM Sans", data: sans, weight: 700, style: "normal" },
      ],
    },
  );
}
