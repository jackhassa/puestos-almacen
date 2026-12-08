"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

import { supabase } from "@/lib/supabase";

const PUBLIC_PREFIXES = ["/terminal", "/monitor", "/login", "/access-denied"];

function isPublicPath(pathname: string) {
  return PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

export function ManagerAccessGate({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const publicPath = isPublicPath(pathname);
  const [session, setSession] = useState<{
    pathname: string;
    email: string;
  } | null>(null);

  useEffect(() => {
    if (publicPath) return;

    let active = true;

    void supabase.auth.getUser().then(({ data, error }) => {
      if (!active) return;

      if (error || !data.user) {
        router.replace("/login");
        return;
      }

      window.localStorage.removeItem("warehouse-management-session-token");
      setSession({ pathname, email: data.user.email ?? "Gestor" });
    });

    return () => {
      active = false;
    };
  }, [pathname, publicPath, router]);

  async function logout() {
    await supabase.auth.signOut();
    setSession(null);
    router.replace("/login");
    router.refresh();
  }

  if (publicPath) return <>{children}</>;

  if (!session || session.pathname !== pathname) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 text-white">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 px-8 py-7 text-center shadow-xl">
          <p className="text-sm uppercase tracking-[0.2em] text-slate-400">
            Puestos Almacén
          </p>
          <p className="mt-3 text-lg font-semibold">
            Comprobando acceso de gestión...
          </p>
        </div>
      </main>
    );
  }

  return (
    <>
      <div className="fixed right-3 top-3 z-[100] flex items-center gap-2 rounded-xl border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-md backdrop-blur">
        <span className="max-w-40 truncate font-semibold text-slate-700">
          {session.email}
        </span>
        {pathname !== "/" ? (
          <Link
            href="/"
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-semibold text-slate-700"
          >
            Inicio
          </Link>
        ) : null}
        <button
          type="button"
          onClick={() => void logout()}
          className="rounded-lg bg-slate-900 px-3 py-1.5 font-semibold text-white"
        >
          Cerrar sesión
        </button>
      </div>
      {children}
    </>
  );
}
