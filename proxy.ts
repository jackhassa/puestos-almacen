import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PUBLIC_PREFIXES = ["/terminal", "/monitor"];

function isPublicPath(pathname: string) {
  return PUBLIC_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function copySupabaseResponse(source: NextResponse, destination: NextResponse) {
  source.cookies.getAll().forEach((cookie) => destination.cookies.set(cookie));

  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = source.headers.get(header);
    if (value) destination.headers.set(header, value);
  }

  return destination;
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicPath(pathname) || pathname === "/access-denied") {
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            supabaseResponse.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  const { data, error } = await supabase.auth.getClaims();
  const isAuthenticated = !error && Boolean(data?.claims);
  let isManagementUser = false;

  if (isAuthenticated) {
    const { data: managementAccess, error: accessError } = await supabase.rpc(
      "warehouse_is_management_user",
    );
    isManagementUser = !accessError && managementAccess === true;
  }

  if (pathname === "/login" && isManagementUser) {
    return copySupabaseResponse(
      supabaseResponse,
      NextResponse.redirect(new URL("/", request.url)),
    );
  }

  if (pathname === "/login" && isAuthenticated && !isManagementUser) {
    return copySupabaseResponse(
      supabaseResponse,
      NextResponse.redirect(new URL("/access-denied", request.url)),
    );
  }

  if (pathname !== "/login" && !isAuthenticated) {
    const loginUrl = new URL("/login", request.url);
    return copySupabaseResponse(
      supabaseResponse,
      NextResponse.redirect(loginUrl),
    );
  }

  if (pathname !== "/login" && !isManagementUser) {
    return copySupabaseResponse(
      supabaseResponse,
      NextResponse.redirect(new URL("/access-denied", request.url)),
    );
  }

  return supabaseResponse;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
