"use client";

import { FullScreenMessage } from "@/components/full-screen-message";

export default function ErrorPage() {
  return (
    <FullScreenMessage title="Algo salió mal">
      <p>Probá de nuevo en un ratito.</p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="btn bg-forest text-white"
      >
        Reintentar
      </button>
    </FullScreenMessage>
  );
}
