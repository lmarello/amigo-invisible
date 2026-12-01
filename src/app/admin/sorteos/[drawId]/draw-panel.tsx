"use client";

import { useState, useTransition } from "react";
import { redraw, reenable } from "@/app/admin/actions";
import type { PublicDraw } from "@/lib/draws";

type Person = PublicDraw["people"][number];
const COPIED = "¡Link copiado!";

type Confirming = { type: "redraw" } | { type: "reenable"; person: Person } | null;

const statusText = (person: Person) =>
  (person.revealed ? "Ya reveló" : "Falta revelar") + (person.reenabled ? " · Se habilitó otra vez" : "");

export function DrawPanel({
  drawId,
  active,
  link,
  people,
}: {
  drawId: string;
  active: boolean;
  link: string;
  people: Person[];
}) {
  const [copyLabel, setCopyLabel] = useState("Copiar link");
  const [confirming, setConfirming] = useState<Confirming>(null);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const revealed = people.filter((person) => person.revealed).length;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopyLabel(COPIED);
    } catch {
      setCopyLabel("Copialo desde arriba");
    }
    setTimeout(() => setCopyLabel("Copiar link"), 2500);
  }

  function confirm() {
    if (!confirming) return;
    setError("");
    startTransition(async () => {
      const result =
        confirming.type === "redraw"
          ? await redraw(drawId)
          : await reenable(drawId, confirming.person.id);
      if (result) setError(result.error);
      setConfirming(null);
    });
  }

  const confirmation = confirming && (
    <div role="alert" className="pop-in flex flex-col gap-3 rounded-[20px] bg-blush p-4 leading-snug">
      {confirming.type === "redraw" ? (
        <p>
          <strong>¿Volver a sortear?</strong> Los resultados actuales dejan de valer, aunque alguien
          ya los haya visto. Vas a tener que compartir un link nuevo.
        </p>
      ) : (
        <p>
          <strong>¿Rehabilitar a {confirming.person.name}?</strong> Va a poder ver su resultado una
          vez más. Todos los que entren al link van a ver un aviso.
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => setConfirming(null)}
          className="min-h-12 rounded-[14px] bg-white font-bold"
        >
          Cancelar
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={confirm}
          className="min-h-12 rounded-[14px] bg-brick px-2 font-bold text-white"
        >
          {pending ? "Un segundo…" : confirming.type === "redraw" ? "Sí, sortear" : "Sí, rehabilitar"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="relative mx-auto -mt-10 flex max-w-md flex-col gap-6 px-5 pb-8">
      {active ? (
        <section className="stripes-sun flex flex-col gap-3 rounded-3xl p-5 shadow-lg">
          <p data-testid="link" className="rounded-xl bg-white p-3.5 select-all wrap-anywhere">
            {link}
          </p>
          <button type="button" onClick={copy} className="btn bg-forest text-white">
            {copyLabel === COPIED && (
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                className="mr-2 size-5 fill-none stroke-sun stroke-3"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 10.5l4 4 8-9" className="draw-check" />
              </svg>
            )}
            <span aria-live="polite">{copyLabel}</span>
          </button>
        </section>
      ) : (
        <p className="rounded-3xl bg-white p-5 leading-relaxed shadow-lg">
          Este link ya no sirve. Buscá el sorteo activo en <strong>Mis grupos</strong>.
        </p>
      )}

      <section className="flex flex-col gap-2.5">
        <h2 className="text-2xl">
          {revealed} de {people.length} ya revelaron
        </h2>
        <ul className="divide-y divide-line rounded-[22px] bg-white px-4 py-1 shadow-md">
          {people.map((person) => (
            <li key={person.id} className="py-1.5">
              <div className="flex min-h-12 items-center justify-between gap-3">
                <div className="min-w-0">
                  <strong className="text-[17px] wrap-anywhere">{person.name}</strong>
                  <p className="text-sm text-muted">{statusText(person)}</p>
                </div>
                {active && person.revealed && (
                  <button
                    type="button"
                    disabled={pending}
                    aria-label={`Rehabilitar a ${person.name}`}
                    onClick={() => setConfirming({ type: "reenable", person })}
                    className="min-h-11 shrink-0 rounded-xl bg-mint px-3 font-bold text-forest"
                  >
                    Rehabilitar
                  </button>
                )}
              </div>
              {confirming?.type === "reenable" && confirming.person.id === person.id && confirmation}
            </li>
          ))}
        </ul>
      </section>

      {error && (
        <p role="alert" className="rounded-2xl bg-blush p-4">
          {error}
        </p>
      )}
      {active &&
        (confirming?.type === "redraw" ? (
          confirmation
        ) : (
          <button
            type="button"
            disabled={pending}
            onClick={() => setConfirming({ type: "redraw" })}
            className="min-h-13 rounded-2xl border-[1.5px] border-brick text-[17px] font-bold text-brick"
          >
            Volver a sortear
          </button>
        ))}
    </div>
  );
}
