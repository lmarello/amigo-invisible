import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Todo depende de datos en vivo: no usamos Cache Components a propósito.
  serverExternalPackages: ["pg", "@electric-sql/pglite"],
  poweredByHeader: false,
  experimental: {
    // Al reiniciar, la caché en disco de `next dev` podía servir CSS viejo.
    turbopackFileSystemCacheForDev: false,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          // El link del sorteo no se filtra a otros sitios.
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;
