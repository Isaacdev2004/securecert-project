import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import {
  isDemoAuthAllowedServer,
  isSupabaseConfiguredServer,
} from "@/lib/auth-mode";
import {
  pathNeedsTwoFactor,
  twoFactorCookieFrom,
} from "@/lib/auth/two-factor-gate";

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

function carsRewritePath(request: NextRequest): string | null {
  const host = request.headers.get("host") || "";
  if (!host.split(":")[0].toLowerCase().startsWith("cars.")) return null;
  const { pathname } = request.nextUrl;
  if (
    pathname.startsWith("/cars") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/brand") ||
    pathname.startsWith("/auth")
  ) {
    return null;
  }
  return pathname === "/" ? "/cars" : `/cars${pathname}`;
}

export async function middleware(request: NextRequest) {
  const carsPath = carsRewritePath(request);
  const effectivePath = carsPath || request.nextUrl.pathname;

  let response = carsPath
    ? NextResponse.rewrite(new URL(carsPath + request.nextUrl.search, request.url))
    : NextResponse.next({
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
        response = carsPath
          ? NextResponse.rewrite(
              new URL(carsPath + request.nextUrl.search, request.url),
            )
          : NextResponse.next({ request });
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
    isProtectedPath(effectivePath) &&
    !user
  ) {
    const login = new URL("/login", request.url);
    login.searchParams.set(
      "next",
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
    );
    return NextResponse.redirect(login);
  }

  if (
    user &&
    pathNeedsTwoFactor(effectivePath) &&
    !twoFactorCookieFrom((name) => request.cookies.get(name))
  ) {
    const verify = new URL(
      effectivePath.startsWith("/cars") ? "/cars/verify" : "/login/verify",
      request.url,
    );
    verify.searchParams.set(
      "next",
      `${request.nextUrl.pathname}${request.nextUrl.search}`,
    );
    return NextResponse.redirect(verify);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
