import { flushSync } from "react-dom";

// Solo para el navegador: se usa en eventos, nunca al renderizar.

export const prefersCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Pausa para que se vea una animación. Con "Reducir movimiento" no espera. */
export const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, prefersCalm() ? 0 : Math.max(0, ms)));

/**
 * Cambia de pantalla con una transición. Lo que comparte `view-transition-name`
 * se transforma de una pantalla a la otra. Sin soporte, el cambio es inmediato.
 */
export function morph(update: () => void) {
  const apply = () => {
    flushSync(update);
    window.scrollTo(0, 0);
  };
  if (prefersCalm() || !("startViewTransition" in document)) return apply();
  const transition = document.startViewTransition(apply);
  // Si el navegador saltea la animación, el cambio se aplica igual.
  transition.ready.catch(() => {});
  transition.finished.catch(() => {});
}
