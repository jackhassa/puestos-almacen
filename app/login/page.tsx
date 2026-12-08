"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        setMessage("Correo o contraseña incorrectos.");
        return;
      }

      setPassword("");
      router.replace("/");
      router.refresh();
    } catch {
      setMessage("No se ha podido iniciar sesión. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 py-10">
      <form
        onSubmit={login}
        className="w-full max-w-md rounded-2xl bg-white p-7 shadow-2xl"
      >
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">
          Puestos Almacén
        </p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">
          Acceso de gestión
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Inicia sesión con tu cuenta autorizada.
        </p>

        <label
          htmlFor="email"
          className="mt-6 block text-sm font-medium text-slate-700"
        >
          Correo electrónico
        </label>
        <input
          id="email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="username"
          autoFocus
          required
          className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none focus:border-slate-900"
        />

        <label
          htmlFor="password"
          className="mt-4 block text-sm font-medium text-slate-700"
        >
          Contraseña
        </label>
        <input
          id="password"
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          required
          className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-slate-900 outline-none focus:border-slate-900"
        />

        {message ? (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {message}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={busy}
          className="mt-6 w-full rounded-xl bg-slate-900 px-5 py-3 font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Iniciando sesión..." : "Entrar"}
        </button>

        <p className="mt-5 text-center text-xs text-slate-400">
          Las cuentas de gestión se habilitan desde Supabase Auth.
        </p>
      </form>
    </main>
  );
}
