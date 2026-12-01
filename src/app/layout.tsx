import type { Metadata, Viewport } from "next";
import "@fontsource/bricolage-grotesque/latin-800.css";
import "@fontsource/dm-sans/latin-400.css";
import "@fontsource/dm-sans/latin-700.css";
import "./globals.css";

const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.APP_URL ?? (host ? `https://${host}` : `http://localhost:${process.env.PORT ?? 3000}`),
  ),
  title: "Amigo Invisible",
  description: "Sorteá el amigo invisible con tu familia o tus amigos.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#0E4B3C" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR">
      <body className="min-h-dvh antialiased">{children}</body>
    </html>
  );
}
