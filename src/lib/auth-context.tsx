"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { isDemoAuthAllowed } from "@/lib/auth-mode";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import {
  DEMO_USERS,
  type AppRole,
  type SessionUser,
} from "@/lib/types";
import { ROLE_HOME } from "@/lib/path-map";

const DEMO_STORAGE_KEY = "legitscan.demo.session";

type AuthContextValue = {
  user: SessionUser | null;
  loading: boolean;
  supabaseReady: boolean;
  demoAuthAllowed: boolean;
  signIn: (
    email: string,
    password: string,
  ) => Promise<{ error?: string; user?: SessionUser }>;
  signUp: (input: {
    email: string;
    password: string;
    fullName: string;
    role: AppRole;
    organization?: string;
    next?: string;
    carPersona?: import("@/lib/types").CarPersona;
  }) => Promise<{ error?: string; notice?: string; user?: SessionUser }>;
  signOut: () => Promise<void>;
  switchRole: (role: AppRole) => void;
  homeForRole: (role?: AppRole) => string;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function readDemoSession(): SessionUser | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SessionUser;
  } catch {
    return null;
  }
}

function writeDemoSession(user: SessionUser | null) {
  if (typeof window === "undefined") return;
  if (!user) localStorage.removeItem(DEMO_STORAGE_KEY);
  else localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(user));
}

async function loadProfileUser(
  userId: string,
  emailFallback: string,
): Promise<SessionUser> {
  const supabase = createClient();
  if (!supabase) {
    return {
      id: userId,
      email: emailFallback,
      fullName: "User",
      role: "STUDENT",
      tenantId: null,
      mode: "supabase",
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role, tenant_id, email")
    .eq("id", userId)
    .maybeSingle();

  const { data: auth } = await supabase.auth.getUser();
  const meta = (auth.user?.user_metadata || {}) as Record<string, unknown>;
  const metaRole = String(meta.role || "").toUpperCase();
  const profileRole = String(profile?.role || "").toUpperCase();
  const carOwner =
    meta.car_owner === true ||
    metaRole === "CAR_OWNER" ||
    profileRole === "CAR_OWNER";
  const role = (
    carOwner ? "CAR_OWNER" : profileRole || metaRole || "STUDENT"
  ) as AppRole;
  const carPersona =
    String(meta.car_persona || "").toUpperCase() === "DEALER"
      ? ("DEALER" as const)
      : carOwner
        ? ("OWNER" as const)
        : null;

  return {
    id: userId,
    email: profile?.email ?? emailFallback,
    fullName: profile?.full_name ?? String(auth.user?.user_metadata?.full_name || "User"),
    role,
    tenantId: profile?.tenant_id,
    mode: "supabase",
    carPersona,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const supabaseReady = isSupabaseConfigured();
  const demoAuthAllowed = isDemoAuthAllowed();

  useEffect(() => {
    let cancelled = false;

    async function boot() {
      if (!supabaseReady) {
        if (!cancelled) {
          setUser(demoAuthAllowed ? readDemoSession() : null);
          setLoading(false);
        }
        return;
      }

      const supabase = createClient();
      if (!supabase) {
        if (!cancelled) {
          setUser(demoAuthAllowed ? readDemoSession() : null);
          setLoading(false);
        }
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (cancelled) return;

      if (data.session?.user) {
        const sessionUser = await loadProfileUser(
          data.session.user.id,
          data.session.user.email ?? "",
        );
        if (!cancelled) setUser(sessionUser);
      } else if (demoAuthAllowed) {
        setUser(readDemoSession());
      } else {
        writeDemoSession(null);
        setUser(null);
      }
      setLoading(false);
    }

    void boot();

    const supabase = createClient();
    const {
      data: { subscription },
    } =
      supabase?.auth.onAuthStateChange(async (event, session) => {
        if (cancelled) return;
        if (session?.user) {
          const sessionUser = await loadProfileUser(
            session.user.id,
            session.user.email ?? "",
          );
          if (!cancelled) {
            writeDemoSession(null);
            setUser(sessionUser);
          }
          return;
        }
        if (event === "SIGNED_OUT") {
          if (demoAuthAllowed) {
            setUser(readDemoSession());
          } else {
            setUser(null);
          }
        }
      }) ?? { data: { subscription: { unsubscribe() {} } } };

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [supabaseReady, demoAuthAllowed]);

  const signIn = useCallback(
    async (email: string, password: string) => {
      const normalized = email.trim().toLowerCase();

      if (demoAuthAllowed) {
        const demo = DEMO_USERS.find(
          (u) =>
            u.email.toLowerCase() === normalized && u.password === password,
        );
        if (demo) {
          if (supabaseReady) {
            const supabase = createClient();
            await supabase?.auth.signOut();
          }
          const session: SessionUser = {
            id: demo.id,
            email: demo.email,
            fullName: demo.fullName,
            role: demo.role,
            tenantId: demo.tenantId,
            issuerCategory: demo.issuerCategory ?? null,
            mode: "demo",
          };
          writeDemoSession(session);
          setUser(session);
          return { user: session };
        }
      }

      if (!supabaseReady) {
        return {
          error: demoAuthAllowed
            ? "Unknown demo account. Try registrar@unilag.edu.ng or registrar@waec.gov.ng / demo1234."
            : "Authentication service is not configured.",
        };
      }

      const supabase = createClient();
      if (!supabase) return { error: "Supabase is not configured." };

      const { error } = await supabase.auth.signInWithPassword({
        email: normalized,
        password,
      });
      if (error) return { error: error.message };

      const { data } = await supabase.auth.getUser();
      if (!data.user) return { error: "Sign-in succeeded but no user returned." };

      writeDemoSession(null);
      const sessionUser = await loadProfileUser(
        data.user.id,
        data.user.email ?? normalized,
      );
      setUser(sessionUser);
      return { user: sessionUser };
    },
    [supabaseReady, demoAuthAllowed],
  );

  const signUp = useCallback(
    async (input: {
      email: string;
      password: string;
      fullName: string;
      role: AppRole;
      organization?: string;
      next?: string;
      carPersona?: import("@/lib/types").CarPersona;
    }) => {
      const normalized = input.email.trim().toLowerCase();

      if (!supabaseReady) {
        if (!demoAuthAllowed) {
          return { error: "Authentication service is not configured." };
        }
        const demo = DEMO_USERS.find((u) => u.role === input.role);
        const session: SessionUser = {
          id: demo?.id || `demo-${input.role}-${normalized}`,
          email: normalized || demo?.email || input.email,
          fullName: input.fullName || demo?.fullName || "User",
          role: input.role,
          tenantId: demo?.tenantId,
          issuerCategory: demo?.issuerCategory ?? null,
          mode: "demo",
          carPersona: input.carPersona || (input.role === "CAR_OWNER" ? "OWNER" : null),
        };
        writeDemoSession(session);
        setUser(session);
        return { user: session };
      }

      const supabase = createClient();
      if (!supabase) return { error: "Supabase is not configured." };

      const { data, error } = await supabase.auth.signUp({
        email: normalized,
        password: input.password,
        options: {
          data: {
            full_name: input.fullName.trim(),
            // profiles.app_role may not include CAR_OWNER until 015 is applied.
            role: input.role === "CAR_OWNER" ? "STUDENT" : input.role,
            car_owner: input.role === "CAR_OWNER",
            car_persona: input.carPersona || (input.role === "CAR_OWNER" ? "OWNER" : null),
            organization: input.organization || null,
          },
          emailRedirectTo:
            typeof window !== "undefined"
              ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(input.next || ROLE_HOME[input.role] || "/")}`
              : undefined,
        },
      });
      if (error) return { error: error.message };

      if (data.session?.user) {
        writeDemoSession(null);
        const sessionUser = await loadProfileUser(
          data.session.user.id,
          data.session.user.email ?? normalized,
        );
        setUser(sessionUser);
        return { user: sessionUser };
      }

      // Email confirmation may be required — this is success copy, not an error.
      return {
        notice:
          "Account created. Open the LegitScan email we just sent and tap Confirm my account. Then sign in to continue.",
      };
    },
    [supabaseReady, demoAuthAllowed],
  );

  const signOut = useCallback(async () => {
    writeDemoSession(null);
    try {
      await fetch("/api/auth/otp/clear", { method: "POST" });
    } catch {
      /* cookie clear is best-effort */
    }
    if (supabaseReady) {
      const supabase = createClient();
      await supabase?.auth.signOut();
    }
    setUser(null);
  }, [supabaseReady]);

  const switchRole = useCallback(
    (role: AppRole) => {
      if (!demoAuthAllowed) return;
      const demo = DEMO_USERS.find((u) => u.role === role);
      if (!demo) return;
      if (supabaseReady) {
        const supabase = createClient();
        void supabase?.auth.signOut();
      }
      const session: SessionUser = {
        id: demo.id,
        email: demo.email,
        fullName: demo.fullName,
        role: demo.role,
        tenantId: demo.tenantId,
        issuerCategory: demo.issuerCategory ?? null,
        mode: "demo",
      };
      writeDemoSession(session);
      setUser(session);
    },
    [demoAuthAllowed, supabaseReady],
  );

  const homeForRole = useCallback((role?: AppRole) => {
    const r = role ?? user?.role ?? "STUDENT";
    return ROLE_HOME[r] ?? "/";
  }, [user]);

  const value = useMemo(
    () => ({
      user,
      loading,
      supabaseReady,
      demoAuthAllowed,
      signIn,
      signUp,
      signOut,
      switchRole,
      homeForRole,
    }),
    [
      user,
      loading,
      supabaseReady,
      demoAuthAllowed,
      signIn,
      signUp,
      signOut,
      switchRole,
      homeForRole,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
