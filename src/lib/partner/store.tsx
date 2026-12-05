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
import {
  PARTNER_TARIFF,
  STORAGE_KEY,
  createSeedState,
  ledgerDerivedPartnerMetrics,
  normalizeState,
  randomPrefix,
} from "./demo-data";
import type {
  BrandMode,
  PartnerDemoState,
  PartnerEnv,
  PartnerInvoice,
  PartnerSchool,
  SchoolStatus,
  StreamEvent,
  StreamKind,
} from "./types";

type PartnerStoreValue = {
  ready: boolean;
  syncing: boolean;
  state: PartnerDemoState;
  reset: () => void;
  refreshLedger: () => Promise<void>;
  setEnv: (env: PartnerEnv) => void;
  pushStream: (
    event: Omit<StreamEvent, "id" | "at"> & { at?: string },
  ) => void;
  inviteSchool: (
    name: string,
    region: string,
    sisProduct: string,
    email?: string,
  ) => Promise<{ inviteUrl?: string; error?: string }>;
  setSchoolStatus: (id: string, status: SchoolStatus) => Promise<void>;
  bulkReauthorize: () => void;
  createApiKey: (
    label: string,
  ) => Promise<{ id: string; secret: string; error?: string }>;
  rollSecret: (id: string) => string;
  revokeApiKey: (id: string) => Promise<void>;
  refreshOps: () => Promise<void>;
  registerApplication: (name: string) => void;
  addWebhook: (name: string, url: string, events: string[]) => Promise<void>;
  toggleWebhook: (id: string) => void;
  sendTestPing: (id: string) => Promise<boolean>;
  retryDegradedWebhooks: () => void;
  clearDlq: () => void;
  updateMapping: (id: string, patch: { sisField?: string; transform?: string; targetClaim?: string }) => void;
  updateWhiteLabel: (patch: Partial<{
    schoolId: string;
    fqdn: string;
    brandMode: BrandMode;
    obfuscateMatric: boolean;
    lockGpa: boolean;
  }>) => void;
  saveWhiteLabelDraft: () => void;
  deployWhiteLabel: () => void;
  setSandboxScenario: (id: string) => void;
  setSandboxBatchSize: (n: number) => void;
  executeSandbox: () => void;
  resetSandbox: () => void;
};

const PartnerStoreContext = createContext<PartnerStoreValue | null>(null);

function loadState(): PartnerDemoState {
  if (typeof window === "undefined") return createSeedState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    return normalizeState(JSON.parse(raw) as Partial<PartnerDemoState>);
  } catch {
    return createSeedState();
  }
}

function persist(state: PartnerDemoState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function PartnerStoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [state, setState] = useState<PartnerDemoState>(createSeedState);

  const refreshLedger = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/credentials?scope=all");
      const data = await res.json();
      if (!res.ok || !data?.ok) return;

      const rows = (data.credentials || []) as Record<string, unknown>[];
      const stats = data.stats || {};
      const bySchool = new Map<string, { name: string; count: number }>();

      for (const r of rows) {
        const name =
          String(r.tenantName || "Connected issuer").trim() ||
          "Connected issuer";
        const cur = bySchool.get(name) || { name, count: 0 };
        cur.count += 1;
        bySchool.set(name, cur);
      }

      const schools: PartnerSchool[] = [...bySchool.values()]
        .sort((a, b) => b.count - a.count)
        .map((s, i) => {
          const slug = s.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .slice(0, 16);
          return {
            id: `ps-live-${slug || i}`,
            name: s.name,
            did: `did:sc:ng-${slug || i}`,
            region: "NG",
            status: "ACTIVE" as SchoolStatus,
            sisProduct: "LegitScan ledger",
            syncedRecords: s.count,
            lastHeartbeat: new Date().toISOString(),
          };
        });

      const total = Number(stats.total) || rows.length;
      const signed = Number(stats.signed) || 0;
      const verifyEvents = Number(stats.verifyEvents) || 0;
      const derived = ledgerDerivedPartnerMetrics({
        tenancies: schools.length,
        totalRecords: total,
        signedRecords: signed,
        verifyEvents,
      });
      const syncedAt = new Date().toISOString();
      const persistence = String(data.persistence || "file");
      const period = new Date().toISOString().slice(0, 7);
      const invoices: PartnerInvoice[] = schools.map((s, i) => ({
        id: `inv-live-${s.id}`,
        schoolId: s.id,
        schoolName: s.name,
        period,
        certs: s.syncedRecords,
        amountNgn: s.syncedRecords * PARTNER_TARIFF.retailNgn,
        status: (i === 0 ? "PENDING" : "DRAFT") as PartnerInvoice["status"],
      }));

      setState((prev) => ({
        ...prev,
        schools,
        invoices,
        kpis: derived.kpis,
        billing: {
          ...prev.billing,
          ...derived.billing,
        },
        integrityPct: derived.integrityPct,
        verifyEvents: derived.verifyEvents,
        ledgerPersistence: persistence,
        ledgerSyncedAt: syncedAt,
        stream: [
          {
            id: `st-ledger-${Date.now()}`,
            at: syncedAt,
            kind: "INGEST" as StreamKind,
            message: `Ledger sync · ${schools.length} tenancies · ${total} records · ${persistence}`,
          },
          ...rows.slice(0, 12).map((r) => ({
            id: `st-cred-${String(r.id)}`,
            at: String(r.issuedAt || r.createdAt || syncedAt),
            kind: (r.status === "REVOKED" ? "ERROR" : "INGEST") as StreamKind,
            message:
              r.status === "REVOKED"
                ? `Revoked · ${String(r.title || r.did)} · ${String(r.tenantName || "")}`
                : `Issued · ${String(r.title || r.did)} · ${String(r.tenantName || "")}`,
          })),
          ...prev.stream.filter(
            (e) =>
              !e.id.startsWith("st-ledger-") && !e.id.startsWith("st-cred-"),
          ),
        ].slice(0, 40),
      }));
    } catch {
      /* keep prior */
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    setState(loadState());
    setReady(true);
  }, []);

  const refreshOps = useCallback(async () => {
    try {
      const [schoolsRes, keysRes] = await Promise.all([
        fetch("/api/partner/schools"),
        fetch("/api/keys"),
      ]);
      const schoolsJson = await schoolsRes.json().catch(() => ({}));
      const keysJson = await keysRes.json().catch(() => ({}));

      setState((prev) => {
        let next = { ...prev };
        if (schoolsRes.ok && Array.isArray(schoolsJson.schools)) {
          const apiSchools: PartnerSchool[] = schoolsJson.schools.map(
            (s: Record<string, unknown>) => ({
              id: String(s.id),
              name: String(s.display_name || s.name || "School"),
              did: s.school_tenant_id
                ? `did:sc:tenant-${String(s.school_tenant_id).slice(0, 8)}`
                : `did:sc:invite-${String(s.id).slice(0, 8)}`,
              region: String(s.region || "NG"),
              status: (String(s.status || "PENDING") === "SUSPENDED"
                ? "PENDING"
                : String(s.status || "PENDING")) as SchoolStatus,
              sisProduct: String(s.sis_product || "SIS"),
              syncedRecords: 0,
              lastHeartbeat: String(s.activated_at || s.invited_at || s.created_at || new Date().toISOString()),
            }),
          );
          // Prefer durable partner_schools; keep ledger-derived only if API empty
          if (apiSchools.length > 0) {
            next = { ...next, schools: apiSchools };
          }
        }
        if (keysRes.ok && Array.isArray(keysJson.keys)) {
          next = {
            ...next,
            apiKeys: keysJson.keys.map((k: Record<string, unknown>) => ({
              id: String(k.id),
              label: String(k.name || "API key"),
              prefix: String(k.key_prefix || ""),
              kind: "API_KEY" as const,
              status: (k.revoked_at || k.status === "REVOKED"
                ? "REVOKED"
                : "ACTIVE") as "ACTIVE" | "REVOKED",
              rateLimit: "API rate limits apply",
              ips: ["*"],
              scopes: Array.isArray(k.scopes) ? k.scopes.map(String) : [],
              createdAt: String(k.created_at || new Date().toISOString()),
              lastUsedAt: k.last_used_at ? String(k.last_used_at) : null,
            })),
          };
        }
        return next;
      });
    } catch {
      /* keep prior */
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    void refreshLedger();
    void refreshOps();
    const id = window.setInterval(() => {
      void refreshLedger();
      void refreshOps();
    }, 30_000);
    return () => window.clearInterval(id);
  }, [ready, refreshLedger, refreshOps]);

  useEffect(() => {
    if (!ready) return;
    persist(state);
  }, [state, ready]);

  const reset = useCallback(() => {
    const seed = createSeedState();
    setState(seed);
    persist(seed);
    void refreshLedger();
  }, [refreshLedger]);

  const pushStream = useCallback(
    (event: Omit<StreamEvent, "id" | "at"> & { at?: string }) => {
      setState((prev) => ({
        ...prev,
        stream: [
          {
            id: `st-${Date.now()}`,
            at: event.at || new Date().toISOString(),
            kind: event.kind,
            message: event.message,
          },
          ...prev.stream,
        ].slice(0, 40),
      }));
    },
    [],
  );

  const setEnv = useCallback((env: PartnerEnv) => {
    setState((prev) => ({ ...prev, env }));
  }, []);

  const inviteSchool = useCallback(
    async (name: string, region: string, sisProduct: string, email?: string) => {
      try {
        const res = await fetch("/api/partner/schools", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            region,
            sisProduct,
            email: email || undefined,
          }),
        });
        const data = await res.json();
        if (!res.ok) return { error: data.error || "Invite failed" };
        await refreshOps();
        const now = new Date().toISOString();
        setState((prev) => ({
          ...prev,
          stream: [
            {
              id: `st-${Date.now()}`,
              at: now,
              kind: "AUTH" as StreamKind,
              message: `Invite sent · ${name} · pending`,
            },
            ...prev.stream,
          ].slice(0, 40),
        }));
        return { inviteUrl: data.inviteUrl as string | undefined };
      } catch {
        return { error: "Invite API unavailable" };
      }
    },
    [refreshOps],
  );

  const setSchoolStatus = useCallback(
    async (id: string, status: SchoolStatus) => {
      try {
        const res = await fetch(`/api/partner/schools/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        if (res.ok) {
          await refreshOps();
          return;
        }
      } catch {
        /* fall through local */
      }
      setState((prev) => ({
        ...prev,
        schools: prev.schools.map((s) => (s.id === id ? { ...s, status } : s)),
      }));
    },
    [refreshOps],
  );

  const bulkReauthorize = useCallback(() => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      schools: prev.schools.map((s) =>
        s.status === "PENDING"
          ? { ...s, status: "ACTIVE" as const, lastHeartbeat: now }
          : { ...s, lastHeartbeat: now },
      ),
      stream: [
        {
          id: `st-${Date.now()}`,
          at: now,
          kind: "AUTH" as StreamKind,
          message: "Bulk re-authorize completed for connected tenancies",
        },
        ...prev.stream,
      ].slice(0, 40),
    }));
  }, []);

  const createApiKey = useCallback(
    async (label: string) => {
      try {
        const res = await fetch("/api/keys", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: label }),
        });
        const data = await res.json();
        if (!res.ok || !data.secret) {
          return { id: "", secret: "", error: data.error || "Create failed" };
        }
        await refreshOps();
        const now = new Date().toISOString();
        setState((prev) => ({
          ...prev,
          stream: [
            {
              id: `st-${Date.now()}`,
              at: now,
              kind: "AUTH" as StreamKind,
              message: `API key created · ${label}`,
            },
            ...prev.stream,
          ].slice(0, 40),
        }));
        return { id: String(data.key.id), secret: String(data.secret) };
      } catch {
        return { id: "", secret: "", error: "API keys unavailable" };
      }
    },
    [refreshOps],
  );

  const rollSecret = useCallback((id: string) => {
    // Rolling = revoke + create is the durable path; local prefix-only roll is demo fallback
    const prefix = randomPrefix("live");
    const secret = `${prefix}${Math.random().toString(36).slice(2, 18)}`;
    setState((prev) => ({
      ...prev,
      apiKeys: prev.apiKeys.map((k) =>
        k.id === id
          ? { ...k, prefix, status: "ACTIVE" as const }
          : k,
      ),
    }));
    return secret;
  }, []);

  const revokeApiKey = useCallback(
    async (id: string) => {
      try {
        await fetch(`/api/keys/${id}/revoke`, { method: "POST" });
        await refreshOps();
      } catch {
        setState((prev) => ({
          ...prev,
          apiKeys: prev.apiKeys.map((k) =>
            k.id === id ? { ...k, status: "REVOKED" as const } : k,
          ),
        }));
      }
    },
    [refreshOps],
  );

  const registerApplication = useCallback((name: string) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      applications: [
        {
          id: `app-${Date.now().toString(36)}`,
          name,
          clientId: `app_${name.toLowerCase().replace(/\s+/g, "_").slice(0, 12)}_${Math.random().toString(16).slice(2, 8)}`,
          env: prev.env,
          schoolsAttached: 0,
          scopes: ["credential:register"],
          health: prev.env === "SANDBOX" ? "SANDBOX" : "HEALTHY",
          peakRps: 0,
        },
        ...prev.applications,
      ],
      stream: [
        {
          id: `st-${Date.now()}`,
          at: now,
          kind: "AUTH" as StreamKind,
          message: `Application registered · ${name}`,
        },
        ...prev.stream,
      ].slice(0, 40),
    }));
  }, []);

  const addWebhook = useCallback(
    async (name: string, url: string, events: string[]) => {
      let id = `wh-${Date.now().toString(36)}`;
      let secretMasked = `whsec_••••${Math.random().toString(16).slice(2, 6)}`;
      try {
        const res = await fetch("/api/webhooks", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url, events, name }),
        });
        const data = await res.json();
        if (res.ok && data?.webhook?.id) {
          id = String(data.webhook.id);
          if (data.webhook.secret) {
            secretMasked = `••••${String(data.webhook.secret).slice(-4)}`;
          }
        }
      } catch {
        /* local fallback */
      }
      setState((prev) => ({
        ...prev,
        webhooks: [
          {
            id,
            name,
            url,
            events,
            secretMasked,
            status: "ACTIVE",
            latencyMs: 0,
            lastSuccessAt: null,
          },
          ...prev.webhooks,
        ],
      }));
    },
    [],
  );

  const toggleWebhook = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      webhooks: prev.webhooks.map((w) =>
        w.id === id
          ? {
              ...w,
              status:
                w.status === "DISABLED"
                  ? ("ACTIVE" as const)
                  : ("DISABLED" as const),
            }
          : w,
      ),
    }));
  }, []);

  const sendTestPing = useCallback(async (id: string) => {
    const now = new Date().toISOString();
    let ok = false;
    let latencyMs = 0;
    try {
      const res = await fetch(`/api/webhooks/${id}`, { method: "POST" });
      const data = await res.json();
      ok = Boolean(data?.ok);
      latencyMs = Number(data?.delivery?.latencyMs) || 0;
    } catch {
      ok = false;
    }
    setState((prev) => {
      const wh = prev.webhooks.find((w) => w.id === id);
      if (!wh || wh.status === "DISABLED") return prev;
      return {
        ...prev,
        webhooks: prev.webhooks.map((w) =>
          w.id === id
            ? {
                ...w,
                lastSuccessAt: ok ? now : w.lastSuccessAt,
                latencyMs: latencyMs || w.latencyMs,
                failReason: ok ? undefined : "Delivery failed",
                status: ok ? ("ACTIVE" as const) : ("DEGRADED" as const),
              }
            : w,
        ),
        stream: [
          {
            id: `st-${Date.now()}`,
            at: now,
            kind: "WEBHOOK" as StreamKind,
            message: ok
              ? `Test ping OK · ${wh.name} · ${latencyMs}ms`
              : `Test ping failed · ${wh.name}`,
          },
          ...prev.stream,
        ].slice(0, 40),
      };
    });
    return ok;
  }, []);

  const retryDegradedWebhooks = useCallback(() => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      webhooks: prev.webhooks.map((w) =>
        w.status === "DEGRADED"
          ? {
              ...w,
              status: "ACTIVE" as const,
              failReason: undefined,
              lastSuccessAt: now,
              latencyMs: 48,
            }
          : w,
      ),
      dlqCount: 0,
      stream: [
        {
          id: `st-${Date.now()}`,
          at: now,
          kind: "WEBHOOK" as StreamKind,
          message: "Retried degraded webhooks · DLQ drained",
        },
        ...prev.stream,
      ].slice(0, 40),
    }));
  }, []);

  const clearDlq = useCallback(() => {
    setState((prev) => ({ ...prev, dlqCount: 0 }));
  }, []);

  const updateMapping = useCallback(
    (
      id: string,
      patch: { sisField?: string; transform?: string; targetClaim?: string },
    ) => {
      setState((prev) => ({
        ...prev,
        mappings: prev.mappings.map((m) =>
          m.id === id ? { ...m, ...patch } : m,
        ),
      }));
    },
    [],
  );

  const updateWhiteLabel = useCallback(
    (
      patch: Partial<{
        schoolId: string;
        fqdn: string;
        brandMode: BrandMode;
        obfuscateMatric: boolean;
        lockGpa: boolean;
      }>,
    ) => {
      setState((prev) => ({
        ...prev,
        whiteLabel: {
          ...prev.whiteLabel,
          ...patch,
          deployStatus: "DRAFT",
          updatedAt: new Date().toISOString(),
        },
      }));
    },
    [],
  );

  const saveWhiteLabelDraft = useCallback(() => {
    setState((prev) => ({
      ...prev,
      whiteLabel: {
        ...prev.whiteLabel,
        deployStatus: "DRAFT",
        updatedAt: new Date().toISOString(),
      },
    }));
  }, []);

  const deployWhiteLabel = useCallback(() => {
    setState((prev) => ({
      ...prev,
      whiteLabel: {
        ...prev.whiteLabel,
        deployStatus: "LIVE",
        updatedAt: new Date().toISOString(),
      },
      stream: [
        {
          id: `st-${Date.now()}`,
          at: new Date().toISOString(),
          kind: "AUTH" as StreamKind,
          message: `White-label deployed · ${prev.whiteLabel.fqdn}`,
        },
        ...prev.stream,
      ].slice(0, 40),
    }));
  }, []);

  const setSandboxScenario = useCallback((id: string) => {
    setState((prev) => ({ ...prev, selectedScenarioId: id }));
  }, []);

  const setSandboxBatchSize = useCallback((n: number) => {
    setState((prev) => ({
      ...prev,
      sandboxBatchSize: Math.min(5000, Math.max(50, n)),
    }));
  }, []);

  const executeSandbox = useCallback(() => {
    const now = new Date().toISOString();
    setState((prev) => {
      const scenario = prev.sandboxScenarios.find(
        (s) => s.id === prev.selectedScenarioId,
      );
      const failRate =
        prev.selectedScenarioId === "sc-banner"
          ? 0
          : prev.selectedScenarioId === "sc-quorum"
            ? 1
            : 0.08;
      const failed = Math.round(prev.sandboxBatchSize * failRate);
      const success = prev.sandboxBatchSize - failed;
      return {
        ...prev,
        sandboxRuns: [
          {
            id: `sr-${Date.now().toString(36)}`,
            scenarioId: prev.selectedScenarioId,
            at: now,
            batchSize: prev.sandboxBatchSize,
            success,
            failed,
            note: scenario?.title || "Simulation",
          },
          ...prev.sandboxRuns,
        ].slice(0, 20),
        stream: [
          {
            id: `st-${Date.now()}`,
            at: now,
            kind: "SANDBOX" as StreamKind,
            message: `Sandbox run · ${scenario?.title || "scenario"} · ${success}/${prev.sandboxBatchSize}`,
          },
          ...prev.stream,
        ].slice(0, 40),
        logEvents: [
          {
            id: `lg-${Date.now()}`,
            at: now,
            school: "Sandbox Tenancy",
            connector: "Simulation Runner",
            method: "POST",
            path: "/v1/sandbox/execute",
            status: failed === prev.sandboxBatchSize ? 500 : 200,
            latencyMs: 40 + Math.floor(Math.random() * 80),
            detail: `${success} ok · ${failed} failed`,
          },
          ...prev.logEvents,
        ].slice(0, 50),
      };
    });
  }, []);

  const resetSandbox = useCallback(() => {
    setState((prev) => ({
      ...prev,
      sandboxRuns: [],
      selectedScenarioId: "sc-banner",
      sandboxBatchSize: 1250,
    }));
  }, []);

  const value = useMemo(
    () => ({
      ready,
      syncing,
      state,
      reset,
      refreshLedger,
      setEnv,
      pushStream,
      inviteSchool,
      setSchoolStatus,
      bulkReauthorize,
      createApiKey,
      rollSecret,
      revokeApiKey,
      refreshOps,
      registerApplication,
      addWebhook,
      toggleWebhook,
      sendTestPing,
      retryDegradedWebhooks,
      clearDlq,
      updateMapping,
      updateWhiteLabel,
      saveWhiteLabelDraft,
      deployWhiteLabel,
      setSandboxScenario,
      setSandboxBatchSize,
      executeSandbox,
      resetSandbox,
    }),
    [
      ready,
      syncing,
      state,
      reset,
      refreshLedger,
      setEnv,
      pushStream,
      inviteSchool,
      setSchoolStatus,
      bulkReauthorize,
      createApiKey,
      rollSecret,
      revokeApiKey,
      refreshOps,
      registerApplication,
      addWebhook,
      toggleWebhook,
      sendTestPing,
      retryDegradedWebhooks,
      clearDlq,
      updateMapping,
      updateWhiteLabel,
      saveWhiteLabelDraft,
      deployWhiteLabel,
      setSandboxScenario,
      setSandboxBatchSize,
      executeSandbox,
      resetSandbox,
    ],
  );

  return (
    <PartnerStoreContext.Provider value={value}>
      {children}
    </PartnerStoreContext.Provider>
  );
}

export function usePartnerStore() {
  const ctx = useContext(PartnerStoreContext);
  if (!ctx) {
    throw new Error("usePartnerStore must be used within PartnerStoreProvider");
  }
  return ctx;
}
