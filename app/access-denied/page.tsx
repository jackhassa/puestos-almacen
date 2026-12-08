import Link from "next/link";

export default function AccessDeniedPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 py-10">
      <section className="w-full max-w-md rounded-2xl bg-white p-7 text-center shadow-2xl">
        <p className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-500">
          Puestos Almacén
        </p>
        <h1 className="mt-2 text-3xl font-bold text-slate-900">
          Acceso no autorizado
        </h1>
        <p className="mt-3 text-sm text-slate-600">
          Esta cuenta todavía no tiene acceso de gestión. Contacta con el
          administrador del proyecto.
        </p>
        <Link
          href="/login"
          className="mt-6 inline-flex rounded-xl bg-slate-900 px-5 py-3 font-semibold text-white"
        >
          Volver al inicio de sesión
        </Link>
      </section>
    </main>
  );
}
