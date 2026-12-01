"use client";

import { useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { createDraw } from "@/app/admin/actions";
import { pause } from "@/lib/motion";
import { cleanText, MAX_NAME, MAX_PEOPLE, MIN_PEOPLE, nameKey } from "@/lib/validation";

type Chip = { id: number; name: string; leaving: boolean };

const TINTS = ["bg-blush", "bg-cream", "bg-mint", "bg-white"];

export function DrawForm({ groupId }: { groupId: string }) {
  const [chips, setChips] = useState<Chip[]>([]);
  // Un nombre que se está yendo todavía se ve, pero ya no entra en el sorteo.
  const names = chips.filter((chip) => !chip.leaving).map((chip) => chip.name);
  const nextId = useRef(0);
  const [draft, setDraft] = useState("");
  const [nameError, setNameError] = useState("");
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();
  const draftInput = useRef<HTMLInputElement>(null);

  function addName() {
    const name = cleanText(draft);
    draftInput.current?.focus();
    if (!name) return setNameError("Escribí un nombre.");
    if (names.some((n) => nameKey(n) === nameKey(name))) {
      return setNameError("Ese nombre ya está en la lista.");
    }
    if (names.length >= MAX_PEOPLE) {
      return setNameError(`Pueden participar hasta ${MAX_PEOPLE} personas.`);
    }
    const id = nextId.current++;
    setChips((all) => [...all, { id, name, leaving: false }]);
    setDraft("");
    setNameError("");
  }

  async function removeName(id: number) {
    // Se aplica ya mismo: "Sortear" nunca puede usar la lista anterior.
    flushSync(() =>
      setChips((all) => all.map((chip) => (chip.id === id ? { ...chip, leaving: true } : chip))),
    );
    await pause(180);
    setChips((all) => all.filter((chip) => chip.id !== id));
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (cleanText(draft)) {
      return setError(`Agregá o borrá "${cleanText(draft)}" antes de sortear.`);
    }
    if (names.length < MIN_PEOPLE) return setError(`Agregá al menos ${MIN_PEOPLE} personas.`);
    const form = new FormData(event.currentTarget);
    const input = {
      title: form.get("title"),
      eventDate: form.get("eventDate"),
      budget: form.get("budget"),
      message: form.get("message"),
      names,
    };
    startTransition(async () => {
      const result = await createDraw(groupId, input);
      if (result) setError(result.error);
    });
  }

  return (
    <form
      onSubmit={submit}
      className="relative mx-auto -mt-10 flex max-w-md flex-col gap-5 px-5 pb-8"
    >
      <section className="flex flex-col gap-3 rounded-3xl bg-white p-5 shadow-lg">
        <h2 className="text-2xl">¿Quiénes juegan?</h2>
        {chips.length > 0 && (
          <ul className="grid grid-cols-2 gap-2">
            {chips.map(({ id, name, leaving }) => (
              <li
                key={id}
                inert={leaving}
                className={`${leaving ? "pop-out" : "pop-in"} flex min-h-12 items-center justify-between rounded-[14px] border border-line pl-3.5 ${TINTS[id % TINTS.length]}`}
              >
                <strong className="min-w-0 py-1 wrap-anywhere">{name}</strong>
                <button
                  type="button"
                  aria-label={`Quitar a ${name}`}
                  onClick={() => removeName(id)}
                  className="flex size-11 shrink-0 items-center justify-center"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    className="size-4 fill-none stroke-current stroke-2"
                  >
                    <path d="M4 4l8 8M12 4l-8 8" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="new-name" className="font-bold">
            Agregar nombre
          </label>
          <div className="flex gap-2">
            <input
              id="new-name"
              ref={draftInput}
              value={draft}
              maxLength={MAX_NAME}
              autoComplete="off"
              enterKeyHint="done"
              onChange={(event) => {
                setDraft(event.target.value);
                setNameError("");
                setError("");
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  addName();
                }
              }}
              className="field"
            />
            <button
              type="button"
              onClick={addName}
              className="rounded-[14px] bg-forest px-4 font-bold text-white"
            >
              Agregar
            </button>
          </div>
          <p role="status" className="min-h-5 text-sm text-brick">
            {nameError}
          </p>
        </div>
      </section>

      <section className="flex flex-col gap-3.5 rounded-3xl bg-white p-5 shadow-lg">
        <h2 className="text-2xl">Los detalles</h2>
        <label className="flex flex-col gap-1.5 font-bold">
          Nombre del sorteo
          <input
            name="title"
            required
            maxLength={60}
            placeholder="Navidad 2026"
            className="field font-normal"
          />
        </label>
        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex min-w-0 flex-col gap-1.5 font-bold">
            Fecha
            <input name="eventDate" type="date" className="field font-normal" />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 font-bold">
            Presupuesto
            <input
              name="budget"
              inputMode="numeric"
              maxLength={16}
              placeholder="$30.000"
              className="field font-normal"
            />
          </label>
        </div>
        <label className="flex flex-col gap-1.5 font-bold">
          Mensaje (opcional)
          <textarea
            name="message"
            rows={2}
            maxLength={300}
            className="field resize-none font-normal"
          />
        </label>
      </section>

      {error && (
        <p role="alert" className="rounded-2xl bg-blush p-4">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn bg-tomato text-white">
        {pending ? "Sorteando…" : "Sortear"}
      </button>
    </form>
  );
}
