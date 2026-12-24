import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  isDemoAuthAllowedServer,
  isSupabaseConfiguredServer,
} from "@/lib/auth-mode";

const PROTECTED_PREFIXES = [
  "/institution",
  "/partner",
  "/admin",
  "/verifier",
  "/passport",
];

function isProtectedPath(pathname: string) {
  return PROTECTED_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

const AFF_COOKIE = "ls_aff";

function applyAffiliateCookie(request: NextRequest, response: NextResponse) {
  const ref = request.nextUrl.searchParams.get("ref")?.trim().toUpperCase();
  if (ref && /^LS-[A-Z0-9]{4,12}$/.test(ref)) {
    response.cookies.set(AFF_COOKIE, ref, {
      maxAge: 60 * 24 * 60 * 60,
      path: "/",
      sameSite: "lax",
    });
  }
  return response;
}

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: { headers: request.headers },
  });
  response = applyAffiliateCookie(request, response);

  if (!isSupabaseConfiguredServer()) {
    return response;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
        response = applyAffiliateCookie(request, response);
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // When demo auth is disabled, portals require a real Supabase session.
  if (
    !isDemoAuthAllowedServer() &&
    isProtectedPath(request.nextUrl.pathname) &&
    !user
  ) {
    const login = new URL("/login", request.url);
    login.searchParams.set(
      "next",
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
    );
    return NextResponse.redirect(login);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
