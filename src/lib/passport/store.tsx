"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/lib/auth-context";
import { filterClaimedCredentials } from "./claim";
import {
  STORAGE_KEY,
  createSeedState,
  normalizeState,
  randomToken,
} from "./demo-data";
import type { PassportDemoState, ShareLink } from "./types";

type CreateShareInput = {
  credentialId: string;
  revealedFields: string[];
  maxViews: number;
  expiresInDays: number | null;
};

type PassportStoreValue = {
  ready: boolean;
  syncing: boolean;
  state: PassportDemoState;
  reset: () => void;
  refreshVault: () => Promise<void>;
  /** Creates locally and persists to the shared share ledger when possible. */
  createShare: (input: CreateShareInput) => Promise<ShareLink>;
  revokeShare: (id: string) => Promise<void>;
  recordView: (shareId: string) => void;
};

const PassportStoreContext = createContext<PassportStoreValue | null>(null);

function loadState(): PassportDemoState {
  if (typeof window === "undefined") return createSeedState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    return normalizeState(JSON.parse(raw) as Partial<PassportDemoState>);
  } catch {
    return createSeedState();
  }
}

function persist(state: PassportDemoState) {
  try {
    // Keep shares/activity/profile; credentials always come from ledger
    const { credentials: _c, ...rest } = state;
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...rest, credentials: [] }),
    );
  } catch {
    /* ignore */
  }
}

export function PassportStoreProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [ready, setReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [state, setState] = useState<PassportDemoState>(createSeedState);

  const refreshVault = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/credentials?scope=all");
      const data = await res.json();
      if (!res.ok || !data?.ok) return;

      const rows = (data.credentials || []) as Record<string, unknown>[];
      setState((prev) => {
        const holderEmail = user?.email || prev.holderEmail;
        const holderName = user?.fullName || prev.holderName;
        const claimed = filterClaimedCredentials(rows, holderEmail, holderName);
        const issuer =
          claimed[0]?.issuer || prev.university || "Holder passport vault";
        const activity =
          claimed.length && prev.activity.length === 0
            ? claimed.slice(0, 8).map((c) => ({
                id: `pa-claim-${c.id}`,
                at: c.issuedAt,
                kind: "ISSUE" as const,
                label: "Claimed from ledger",
                detail: `${c.title} · ${c.issuer}`,
                credentialId: c.id,
              }))
            : prev.activity;
        return {
          ...prev,
          holderName,
          holderEmail,
          university: issuer,
          credentials: claimed,
          activity: activity.slice(0, 50),
        };
      });
    } catch {
      /* keep prior */
    } finally {
      setSyncing(false);
    }
  }, [user?.email, user?.fullName]);

  useEffect(() => {
    setState(loadState());
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    void refreshVault();
    const id = window.setInterval(() => {
      void refreshVault();
    }, 30_000);
    return () => window.clearInterval(id);
  }, [ready, refreshVault]);

  useEffect(() => {
    if (!ready) return;
    persist(state);
  }, [state, ready]);

  const reset = useCallback(() => {
    const seed = createSeedState();
    setState(seed);
    persist(seed);
    void refreshVault();
  }, [refreshVault]);

  const createShare = useCallback(
    async (input: CreateShareInput) => {
      const now = new Date();
      const cred = state.credentials.find((c) => c.id === input.credentialId);
      let share: ShareLink = {
        id: `sh-${Date.now().toString(36)}`,
        credentialId: input.credentialId,
        token: randomToken(),
        revealedFields: input.revealedFields,
        expiresAt: input.expiresInDays
          ? new Date(
              now.getTime() + input.expiresInDays * 24 * 60 * 60 * 1000,
            ).toISOString()
          : null,
        maxViews: input.maxViews,
        viewCount: 0,
        revokedAt: null,
        createdAt: now.toISOString(),
      };
      let persistenceNote = "local";

      if (cred?.did) {
        try {
          const res = await fetch("/api/shares/create", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              did: cred.did,
              credentialId: input.credentialId,
              revealedFields: input.revealedFields,
              maxViews: input.maxViews,
              expiresInDays: input.expiresInDays,
            }),
          });
          const data = await res.json();
          if (res.ok && data?.share) {
            share = {
              id: data.share.id || share.id,
              credentialId: input.credentialId,
              token: data.share.token,
              revealedFields:
                data.share.revealedFields || input.revealedFields,
              expiresAt: data.share.expiresAt,
              maxViews: data.share.maxViews ?? input.maxViews,
              viewCount: data.share.viewCount ?? 0,
              revokedAt: null,
              createdAt: data.share.createdAt || share.createdAt,
            };
            persistenceNote = data.persistence || "ledger";
          }
        } catch {
          persistenceNote = "local-fallback";
        }
      }

      setState((prev) => ({
        ...prev,
        shares: [share, ...prev.shares],
        activity: [
          {
            id: `pa-${Date.now()}`,
            at: now.toISOString(),
            kind: "SHARE" as const,
            label: "Share created",
            detail: `Token ${share.token} · ${share.maxViews} max views · ${persistenceNote}`,
            credentialId: input.credentialId,
          },
          ...prev.activity,
        ].slice(0, 50),
      }));
      return share;
    },
    [state.credentials],
  );

  const revokeShare = useCallback(
    async (id: string) => {
      const now = new Date().toISOString();
      const existing = state.shares.find((s) => s.id === id);

      try {
        await fetch("/api/shares/revoke", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: existing?.id,
            token: existing?.token,
          }),
        });
      } catch {
        /* local revoke still applies */
      }

      setState((prev) => {
        const share = prev.shares.find((s) => s.id === id);
        return {
          ...prev,
          shares: prev.shares.map((s) =>
            s.id === id ? { ...s, revokedAt: now } : s,
          ),
          activity: [
            {
              id: `pa-${Date.now()}`,
              at: now,
              kind: "REVOKE_SHARE" as const,
              label: "Share revoked",
              detail: share ? `Token ${share.token} disabled` : "Share disabled",
              credentialId: share?.credentialId,
            },
            ...prev.activity,
          ].slice(0, 50),
        };
      });
    },
    [state.shares],
  );

  const recordView = useCallback((shareId: string) => {
    const now = new Date().toISOString();
    setState((prev) => {
      const share = prev.shares.find((s) => s.id === shareId);
      if (!share || share.revokedAt) return prev;
      return {
        ...prev,
        shares: prev.shares.map((s) =>
          s.id === shareId ? { ...s, viewCount: s.viewCount + 1 } : s,
        ),
        activity: [
          {
            id: `pa-${Date.now()}`,
            at: now,
            kind: "VIEW" as const,
            label: "Share link opened",
            detail: "View ping recorded",
            credentialId: share.credentialId,
          },
          ...prev.activity,
        ].slice(0, 50),
      };
    });
  }, []);

  const value = useMemo(
    () => ({
      ready,
      syncing,
      state,
      reset,
      refreshVault,
      createShare,
      revokeShare,
      recordView,
    }),
    [
      ready,
      syncing,
      state,
      reset,
      refreshVault,
      createShare,
      revokeShare,
      recordView,
    ],
  );

  return (
    <PassportStoreContext.Provider value={value}>
      {children}
    </PassportStoreContext.Provider>
  );
}

export function usePassportStore() {
  const ctx = useContext(PassportStoreContext);
  if (!ctx) {
    throw new Error("usePassportStore must be used within PassportStoreProvider");
  }
  return ctx;
}
