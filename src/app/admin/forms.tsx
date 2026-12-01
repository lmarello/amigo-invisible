"use client";

import { useActionState } from "react";
import { createGroup, login } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, null);
  return (
    <main className="dots-dark flex min-h-dvh items-center justify-center p-6">
      <form
        action={action}
        className="flex w-full max-w-sm flex-col gap-4 rounded-[28px] bg-white p-7 shadow-xl"
      >
        <h1 className="text-4xl leading-none">Entrar al panel</h1>
        <label className="flex flex-col gap-1.5 font-bold">
          Clave
          <input
            name="key"
            type="password"
            required
            autoComplete="current-password"
            className="field font-normal"
          />
        </label>
        {state && (
          <p role="alert" className="text-brick">
            {state.error}
          </p>
        )}
        <button type="submit" disabled={pending} className="btn bg-tomato text-white">
          {pending ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </main>
  );
}

export function GroupForm({ first }: { first: boolean }) {
  const [state, action, pending] = useActionState(createGroup, null);
  return (
    <form action={action} className="flex flex-col gap-3.5 rounded-3xl bg-white p-5 shadow-lg">
      <h2 className="text-2xl">{first ? "Creá tu primer grupo" : "Crear otro grupo"}</h2>
      <label className="flex flex-col gap-1.5 font-bold">
        Nombre del grupo
        <input
          name="name"
          required
          maxLength={60}
          placeholder="Familia"
          className="field font-normal"
        />
      </label>
      {state && (
        <p role="alert" className="text-brick">
          {state.error}
        </p>
      )}
      <button type="submit" disabled={pending} className="btn bg-forest text-white">
        {pending ? "Creando…" : "Crear grupo"}
      </button>
    </form>
  );
}
