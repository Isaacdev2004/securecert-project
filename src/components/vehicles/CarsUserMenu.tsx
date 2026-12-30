"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth-context";

function initials(name: string, email: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  if (parts[0]) return parts[0].slice(0, 2).toUpperCase();
  return email.slice(0, 2).toUpperCase() || "LS";
}

export function CarsUserMenu() {
  const { user, loading, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [open]);

  if (loading) return <span className="h-9 w-9 rounded-full bg-gray-100" />;

  if (!user) {
    return (
      <Link
        href="/cars/signup"
        className="inline-flex h-9 items-center rounded-full px-4 bg-[#0f766e] text-white text-[14px] font-semibold"
      >
        Sign in
      </Link>
    );
  }

  const persona =
    user.carPersona === "DEALER"
      ? "Car dealer"
      : user.carPersona === "INSURER"
        ? "Insurer"
        : "Car owner";

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white pl-1 pr-3 py-1 hover:border-[#0f766e]/40"
        aria-label="Account menu"
      >
        <span className="h-8 w-8 rounded-full bg-[#0f766e] text-white text-[11px] font-bold inline-flex items-center justify-center">
          {initials(user.fullName, user.email)}
        </span>
        <span className="hidden sm:block text-left max-w-[140px]">
          <span className="block text-[12px] font-bold truncate leading-tight">
            {user.fullName}
          </span>
          <span className="block text-[10px] text-[#0f766e] font-semibold uppercase tracking-wide">
            {persona}
          </span>
        </span>
      </button>
      {open && (
        <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-56 rounded-2xl border border-gray-100 bg-white shadow-xl p-2">
          <p className="px-3 py-2 text-[12px] text-gray-500 truncate">{user.email}</p>
          <Link
            href="/cars/app"
            className="block rounded-xl px-3 py-2 text-[14px] font-semibold hover:bg-[#f0fdfa]"
            onClick={() => setOpen(false)}
          >
            My garage
          </Link>
          <Link
            href="/cars/app/billing"
            className="block rounded-xl px-3 py-2 text-[14px] font-semibold hover:bg-[#f0fdfa]"
            onClick={() => setOpen(false)}
          >
            Billing
          </Link>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              void signOut().then(() => {
                window.location.assign("/cars/signup");
              });
            }}
            className="w-full text-left rounded-xl px-3 py-2 text-[14px] font-semibold text-red-600 hover:bg-red-50"
          >
            Sign out
          </button>
        </div>
      )}
    </div>
  );
}
