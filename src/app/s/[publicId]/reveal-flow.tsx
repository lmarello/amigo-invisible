"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Bow } from "@/components/bow";
import type { PublicDraw } from "@/lib/draws";
import { formatBudget, formatDate } from "@/lib/format";
import { morph, pause, prefersCalm } from "@/lib/motion";

type Person = PublicDraw["people"][number];
type Screen = "list" | "confirm" | "gift" | "done";

const PAPERS = ["tomato", "sun", "mint", "forest", "forest", "tomato", "sun", "mint"];
const COLORS = ["#FFC94A", "#FF785F", "#A9DCC3", "#FFFFFF"];
// Explota hacia arriba y los costados, y después cae. Es fijo para que el HTML
// del servidor coincida con el del navegador.
const CONFETTI = Array.from({ length: 44 }, (_, i) => ({
  "--x": `${-178 + ((i * 139) % 357)}px`,
  "--y": `${-290 + ((i * i * 31 + i * 17) % 260)}px`,
  "--r": `${(i % 2 ? 1 : -1) * (180 + ((i * 47) % 360))}deg`,
  "--delay": `${(i * 13) % 120}ms`,
  background: COLORS[Math.floor(i / 3) % COLORS.length],
})) as CSSProperties[];

const ERRORS: Record<string, string> = {
  used: "Este nombre ya reveló su resultado. Si no fuiste vos, avisale a quien organiza.",
  cancelled: "Este sorteo fue anulado. Pedile el link nuevo a quien organiza.",
  not_found: "No encontramos este sorteo. Pedile el link de nuevo a quien organiza.",
};

function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

export function RevealFlow({ draw }: { draw: PublicDraw }) {
  const router = useRouter();
  const [screen, setScreen] = useState<Screen>("list");
  const [person, setPerson] = useState<Person | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ text: string; final: boolean } | null>(null);
  const [usedHere, setUsedHere] = useState<string[]>([]);
  // Animaciones de salida: la confirmación que baja y el regalo que se cierra.
  const [leaving, setLeaving] = useState(false);
  const [closing, setClosing] = useState(false);
  // Cambia al salir de la página: lo que estaba en curso ya no puede mostrar nada.
  const visit = useRef(0);
  // Vive solo en memoria: sirve para reintentar si se corta internet.
  const token = useRef<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  const paperOf = (id: string) =>
    PAPERS[Math.max(0, draw.people.findIndex((p) => p.id === id)) % PAPERS.length];

  useEffect(() => {
    if (screen === "confirm") dialog.current?.showModal();
  }, [screen]);

  const canRetry = error !== null && !error.final;
  useEffect(() => {
    if (!loading && !canRetry && result === null) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    // Si el navegador guarda la página para el botón "atrás", no guarda el nombre.
    const forget = () => {
      visit.current += 1;
      token.current = null;
      setResult(null);
      setLoading(false);
      setClosing(false);
      setError(null);
      setScreen("list");
    };
    window.addEventListener("beforeunload", warn);
    window.addEventListener("pagehide", forget);
    return () => {
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("pagehide", forget);
    };
  }, [loading, canRetry, result]);

  function backToList() {
    token.current = null;
    morph(() => {
      setResult(null);
      setError(null);
      setPerson(null);
      setScreen("list");
    });
    router.refresh();
  }

  /**
   * Baja la confirmación y, recién después, sigue. `leaving` vuelve a false al
   * elegir otro nombre: si cambiara acá, la ventana reaparecería un instante.
   */
  async function leaveConfirm(next: () => void) {
    if (leaving) return;
    setLeaving(true);
    await pause(200);
    next();
  }

  async function finish() {
    if (closing) return;
    const current = visit.current;
    setClosing(true);
    await pause(850);
    if (current !== visit.current) return;
    morph(() => {
      setResult(null);
      setClosing(false);
      setScreen("done");
    });
  }

  async function openGift() {
    if (!person || loading || result !== null) return;
    const current = visit.current;
    const startedAt = performance.now();
    token.current ??= newToken();
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/s/${draw.publicId}/reveal`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantId: person.id, retryToken: token.current }),
        cache: "no-store",
        signal: AbortSignal.timeout(20_000),
      });
      const data: { status: string; name?: string } = await response.json();
      if (current !== visit.current) return;
      if (data.status === "ok" && data.name) {
        token.current = null;
        // Que tiemble un poco aunque el servidor responda enseguida.
        await pause(800 - (performance.now() - startedAt));
        if (current !== visit.current) return;
        if (!prefersCalm()) navigator.vibrate?.([30, 50, 80]);
        setResult(data.name);
        setUsedHere((ids) => [...ids, person.id]);
      } else if (ERRORS[data.status]) {
        token.current = null;
        setError({ text: ERRORS[data.status], final: true });
      } else {
        throw new Error("Respuesta inesperada");
      }
    } catch {
      if (current !== visit.current) return;
      setError({
        text: "No pudimos traer tu resultado. No cierres ni recargues: tocá Reintentar antes de que pasen 2 minutos.",
        final: false,
      });
    } finally {
      if (current === visit.current) setLoading(false);
    }
  }

  const details = [
    draw.eventDate && formatDate(draw.eventDate),
    draw.budget && `hasta ${formatBudget(draw.budget)}`,
  ].filter(Boolean);

  if (screen === "gift" && person) {
    const revealed = result !== null;
    const open = revealed && !closing;
    const title = closing
      ? "Guardando el secreto…"
      : revealed
        ? "Le regalás a…"
        : "Tu amigo invisible está acá adentro";
    return (
      <main className="dots-dark min-h-dvh overflow-hidden text-white">
        <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-between gap-2 py-7">
          <header className="relative z-10 flex flex-col gap-2 px-6 text-center">
            <p className="text-[17px] font-bold wrap-anywhere text-sun">¡Hola, {person.name}!</p>
            <h1 key={title} className="appear text-4xl leading-[1.1]">
              {title}
            </h1>
          </header>

          <div
            data-open={open}
            data-closing={closing}
            data-shaking={loading}
            className={`parcel-${paperOf(person.id)} relative mx-auto h-[410px] w-[320px] shrink-0`}
          >
            <div aria-hidden="true" className="gift-burst absolute top-[42px] -left-5 size-[360px]" />
            {CONFETTI.map((style, i) => (
              <span
                key={i}
                aria-hidden="true"
                style={style}
                className="gift-confetti pointer-events-none absolute top-60 left-[156px] h-4 w-[9px] rounded-[3px]"
              />
            ))}
            <div
              role="status"
              className="gift-card absolute top-9 left-1.5 flex h-[178px] w-[308px] items-center justify-center rounded-[26px] bg-white p-4 text-center text-ink shadow-2xl"
            >
              <span
                data-testid="result"
                className={`font-display font-extrabold tracking-tight wrap-anywhere ${
                  (result?.length ?? 0) > 20
                    ? "text-3xl"
                    : (result?.length ?? 0) > 8
                      ? "text-[44px] leading-none"
                      : "text-6xl"
                }`}
              >
                {result}
              </span>
            </div>
            {/* Comparte nombre con el paquetito elegido: uno se transforma en el otro. */}
            <div
              aria-hidden="true"
              style={{ viewTransitionName: "gift" }}
              className="absolute top-[124px] left-[46px] h-[276px] w-[228px]"
            >
              <div className="gift-body absolute inset-0">
                <div className="gift-box absolute top-[108px] left-3.5 h-[168px] w-[200px] overflow-hidden rounded-t-lg rounded-b-3xl">
                  <div className="absolute left-[82px] h-full w-9 bg-(--ribbon)" />
                  <div className="absolute h-3.5 w-full bg-black/20" />
                </div>
                <div className="gift-lid absolute inset-x-0 top-0 h-[118px]">
                  <Bow
                    ribbon="var(--ribbon)"
                    knot="var(--knot)"
                    className="absolute top-2 left-[51px] h-[72px] w-[126px]"
                  />
                  <div className="gift-lid-top absolute top-[66px] h-[50px] w-full overflow-hidden rounded-[14px]">
                    <div className="absolute left-24 h-full w-9 bg-(--ribbon)" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div
            key={revealed ? "revealed" : "closed"}
            className="appear relative z-10 flex flex-col gap-3.5 px-6 text-center leading-snug"
          >
            {revealed ? (
              <>
                {details.length > 0 && <p className="font-bold">{details.join(" · ")}</p>}
                {draw.message && <p className="wrap-anywhere">{draw.message}</p>}
                <p className="text-mint">
                  Acordate del nombre. Si cerrás o recargás, no vas a poder verlo de nuevo.
                </p>
                <button
                  type="button"
                  className="btn bg-sun text-ink"
                  disabled={closing}
                  onClick={finish}
                >
                  Ya lo memoricé
                </button>
              </>
            ) : (
              <>
                {error ? (
                  <p role="alert" className="rounded-2xl bg-white p-4 text-ink">
                    {error.text}
                  </p>
                ) : (
                  <p className="text-mint">Mirá que no haya nadie cerca. Se muestra una sola vez.</p>
                )}
                {error?.final ? (
                  <button type="button" onClick={backToList} className="btn bg-sun text-ink">
                    Volver a la lista
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={openGift}
                    disabled={loading}
                    className="btn bg-sun text-ink"
                  >
                    {loading ? "Abriendo…" : error ? "Reintentar" : "Abrir mi regalo"}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    );
  }

  if (screen === "done") {
    return (
      <main className="stripes-sun min-h-dvh">
        <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-between gap-6 px-6 py-10">
          <div className="pop-in flex flex-col gap-3.5 rounded-[28px] bg-white p-7 shadow-xl">
            <h1 className="text-[44px] leading-none">Secreto guardado.</h1>
            <p className="text-lg leading-relaxed">
              Ahora a pensar el regalo.
              {draw.eventDate && ` Nos vemos el ${formatDate(draw.eventDate)}.`}
            </p>
          </div>
          <button type="button" onClick={backToList} className="btn bg-forest text-white">
            Volver a la lista
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh">
      <header className="dots-dark px-6 pt-7 pb-16 text-white">
        <div className="mx-auto flex max-w-md flex-col gap-2.5">
          <p className="font-bold wrap-anywhere text-sun">{draw.title}</p>
          <h1 className="text-[50px] leading-none">¿Quién sos?</h1>
          <p className="text-[17px] text-mint">Tocá el paquete con tu nombre.</p>
        </div>
      </header>

      <div className="relative mx-auto -mt-10 max-w-md px-5 pb-8">
        <ul className="grid grid-cols-2 gap-3">
          {draw.people.map((item, i) => {
            const used = item.revealed || usedHere.includes(item.id);
            const picked = screen === "confirm" && person?.id === item.id;
            return (
              <li
                key={item.id}
                className="parcel-in"
                style={{ "--i": Math.min(i, 11) } as CSSProperties}
              >
                <button
                  type="button"
                  disabled={used}
                  data-picked={picked}
                  style={picked ? { viewTransitionName: "gift" } : undefined}
                  onClick={() => {
                    setPerson(item);
                    setLeaving(false);
                    setError(null);
                    setScreen("confirm");
                  }}
                  className={`parcel parcel-${used ? "used" : paperOf(item.id)} relative flex h-full min-h-32 w-full flex-col items-center justify-end overflow-hidden rounded-[20px] px-2.5 pt-14 pb-4`}
                >
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-1/2 w-[18px] -translate-x-1/2 bg-(--ribbon)"
                  />
                  <Bow
                    ribbon="var(--ribbon)"
                    knot="var(--knot)"
                    className="parcel-bow absolute top-3 left-1/2 h-11 w-[76px] -translate-x-1/2"
                  />
                  <span
                    className={`relative flex max-w-full min-w-28 flex-col rounded-[10px] bg-white px-3 py-1.5 shadow-md ${used ? "text-muted" : ""}`}
                  >
                    <span className="text-lg leading-snug font-bold wrap-anywhere">{item.name}</span>
                    {used && <span className="text-[13px]">Ya reveló</span>}
                    {item.reenabled && (
                      <span className="text-[13px] font-bold text-brick">Se habilitó otra vez</span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <dl className="flex flex-wrap justify-between gap-4 px-1 pt-6">
          {draw.eventDate && (
            <div>
              <dt className="text-sm text-muted">Intercambio</dt>
              <dd className="text-[17px] font-bold">{formatDate(draw.eventDate)}</dd>
            </div>
          )}
          {draw.budget && (
            <div>
              <dt className="text-sm text-muted">Presupuesto</dt>
              <dd className="text-[17px] font-bold">{formatBudget(draw.budget)}</dd>
            </div>
          )}
        </dl>
        {draw.message && <p className="px-1 pt-4 leading-relaxed wrap-anywhere">{draw.message}</p>}
      </div>

      {screen === "confirm" && person && (
        <dialog
          ref={dialog}
          aria-labelledby="confirm-title"
          data-leaving={leaving}
          onCancel={(event) => {
            event.preventDefault();
            leaveConfirm(() => dialog.current?.close());
          }}
          onClose={() => setScreen((current) => (current === "confirm" ? "list" : current))}
          className="sheet mx-auto mt-auto mb-0 w-full max-w-md rounded-t-[32px] bg-white px-6 pt-8 pb-7 text-ink "
        >
          <div className="flex flex-col gap-4">
            <h2 id="confirm-title" className="text-[40px] leading-[1.05]">
              ¿Sos {person.name}?
            </h2>
            <p className="text-[17px] leading-relaxed text-muted">
              Fijate bien: si abrís el regalo de otra persona, vas a arruinar el sorteo.
            </p>
            {person.reenabled && (
              <p className="rounded-2xl bg-blush p-4 leading-snug">
                <strong>Quien organiza te rehabilitó</strong> para revelar otra vez. Si no lo
                pediste, preguntale qué pasó.
              </p>
            )}
            <p className="rounded-2xl bg-cream p-4 leading-snug">
              <strong>Se muestra una sola vez.</strong> Si cerrás o recargás, no vas a poder verlo
              de nuevo.
            </p>
            <button
              type="button"
              onClick={() => {
                token.current = null;
                leaveConfirm(() => morph(() => setScreen("gift")));
              }}
              className="btn bg-tomato text-white"
            >
              Sí, soy {person.name}
            </button>
            <button
              type="button"
              onClick={() => leaveConfirm(() => dialog.current?.close())}
              className="min-h-12 rounded-2xl text-[17px] font-bold"
            >
              No, volver
            </button>
          </div>
        </dialog>
      )}
    </main>
  );
}
