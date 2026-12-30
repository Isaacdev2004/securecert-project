export const TWO_FACTOR_COOKIE = "ls_2fa";
export const TWO_FACTOR_COOKIE_LEGACY = "ls_cars_2fa";

export const TWO_FACTOR_PREFIXES = [
  "/institution",
  "/partner",
  "/admin",
  "/verifier",
  "/passport",
  "/cars/app",
];

export function pathNeedsTwoFactor(pathname: string) {
  return TWO_FACTOR_PREFIXES.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );
}

export function twoFactorCookieNames() {
  return [TWO_FACTOR_COOKIE, TWO_FACTOR_COOKIE_LEGACY] as const;
}

export function twoFactorCookieFrom(
  get: (name: string) => { value: string } | undefined,
) {
  return get(TWO_FACTOR_COOKIE)?.value || get(TWO_FACTOR_COOKIE_LEGACY)?.value;
}
