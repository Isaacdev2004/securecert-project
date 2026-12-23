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
  STORAGE_KEY,
  createSeedState,
  makeDid,
  normalizeState,
  randomMerkle,
} from "./demo-data";
import type {
  CertificateTemplate,
  CredentialStatus,
  DemoCredential,
  InstitutionDemoState,
  IssueInput,
  RecipientInput,
  StreamEvent,
  TeamMember,
  TeamRole,
} from "./types";

/** Thrown when the ledger refuses an issue (e.g. duplicate email) so the UI can explain why. */
export class IssueRejectedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "IssueRejectedError";
  }
}

type InstitutionStoreValue = {
  ready: boolean;
  syncing: boolean;
  state: InstitutionDemoState;
  reset: () => void;
  refreshLedger: () => Promise<void>;
  /** Issues locally and persists to the shared server ledger (file / Supabase). */
  issueCredential: (
    input: IssueInput,
  ) => Promise<{
    id: string;
    recipientPasscode: string | null;
    emailStatus: "sent" | "skipped" | "failed" | "none";
  }>;
  revokeCredential: (id: string, reason?: string) => Promise<void>;
  updateCredentialStatus: (
    id: string,
    status: "ISSUED" | "REVOKED" | "SUSPENDED",
    opts?: {
      reason?: string;
      expiresAt?: string | null;
      renew?: boolean;
      clearExpiry?: boolean;
    },
  ) => Promise<void>;
  pushStream: (event: Omit<StreamEvent, "id" | "at"> & { at?: string }) => void;
  setCredentialStatus: (id: string, status: CredentialStatus) => void;
  addRecipient: (input: RecipientInput) => Promise<string>;
  removeRecipient: (id: string) => Promise<void>;
  enqueueBulkJob: (
    name: string,
    rowCount: number,
    csvRows?: IssueInput[],
  ) => string;
  runBulkJob: (id: string) => Promise<void>;
  setActiveTemplate: (id: string) => void;
  updateTemplate: (id: string, patch: Partial<CertificateTemplate>) => void;
  inviteTeamMember: (
    fullName: string,
    email: string,
    role: TeamRole,
  ) => Promise<{ acceptUrl?: string; error?: string }>;
  updateTeamRole: (id: string, role: TeamRole) => void;
  removeTeamMember: (id: string) => void;
  createApiKey: (
    name: string,
  ) => Promise<{ id: string; secret: string; error?: string }>;
  revokeApiKey: (id: string) => Promise<void>;
  refreshTeamAndKeys: () => Promise<void>;
  toggleWebhook: (id: string) => void;
  addWebhook: (url: string, events: string[]) => Promise<void>;
  updateMapping: (id: string, sisField: string, legitscanField: string) => void;
};

const InstitutionStoreContext = createContext<InstitutionStoreValue | null>(
  null,
);

function loadState(): InstitutionDemoState {
  if (typeof window === "undefined") return createSeedState();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    return normalizeState(JSON.parse(raw) as Partial<InstitutionDemoState>);
  } catch {
    return createSeedState();
  }
}

function persist(state: InstitutionDemoState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function InstitutionStoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [state, setState] = useState<InstitutionDemoState>(createSeedState);

  const refreshLedger = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/credentials");
      const data = await res.json();
      if (!res.ok || !data?.ok) return;

      const railOf = (raw: unknown): DemoCredential["rail"] => {
        const v = String(raw || "EDUCATION").toUpperCase();
        if (
          v === "GOVERNMENT" ||
          v === "ID_CARD" ||
          v === "MEDICAL" ||
          v === "WEDDING" ||
          v === "PRODUCT"
        ) {
          return v;
        }
        return "EDUCATION";
      };
      const credentials = (data.credentials || []).map(
        (c: Record<string, unknown>) => ({
          id: String(c.id),
          recipientId: String(c.recipientId || c.id),
          did: String(c.did),
          status: (c.status as CredentialStatus) || "ISSUED",
          rail: railOf(c.rail),
          educationLevel: (c.educationLevel as DemoCredential["educationLevel"]) ?? null,
          credentialType: String(c.credentialType || "UniversityDegreeCredential"),
          title: String(c.title || ""),
          classification: c.classification ? String(c.classification) : undefined,
          photoUrl: c.photoUrl ? String(c.photoUrl) : null,
          imageUrl: c.imageUrl ? String(c.imageUrl) : null,
          idCardSector:
            c.idCardSector === "BUSINESS" || c.idCardSector === "EDUCATION"
              ? c.idCardSector
              : null,
          batchCode: c.batchCode ? String(c.batchCode) : null,
          issuedAt: c.issuedAt ? String(c.issuedAt) : null,
          expiresAt: c.expiresAt ? String(c.expiresAt) : null,
          revokedAt: c.revokedAt ? String(c.revokedAt) : null,
          revokeReason: c.revokeReason ? String(c.revokeReason) : null,
          merkleRoot: String(c.merkleRoot || ""),
          signature: c.signature ? String(c.signature) : null,
          signingKeyId: c.signingKeyId ? String(c.signingKeyId) : null,
          signingAlg: c.signingAlg === "Ed25519" ? ("Ed25519" as const) : null,
          createdAt: String(c.createdAt || c.issuedAt || new Date().toISOString()),
        }),
      ) as DemoCredential[];

      const recipients = (data.recipients || []).map(
        (r: Record<string, unknown>) => ({
          id: String(r.id),
          fullName: String(r.fullName || ""),
          email: String(r.email || ""),
          matricNumber: String(r.matricNumber || ""),
          program: String(r.program || ""),
          graduationYear: Number(r.graduationYear) || 0,
        }),
      );

      const stats = data.stats || {};
      const total = Number(stats.total) || credentials.length;
      const revoked = Number(stats.revoked) || 0;
      const signed = Number(stats.signed) || 0;
      const integrityRate =
        total > 0 ? Math.round((revoked / total) * 10000) / 100 : 0;

      const stream: StreamEvent[] = credentials.slice(0, 20).map((c) => ({
        id: `ledger-${c.id}`,
        at: c.createdAt || c.issuedAt || new Date().toISOString(),
        kind: c.status === "REVOKED" ? ("REVOKE" as const) : ("ISSUE" as const),
        message:
          c.status === "REVOKED"
            ? `Revoked · ${c.title} · ${c.did}`
            : `Issued · ${c.title} · ${c.signature ? "Ed25519" : "unsigned"}`,
      }));

      const tenantName =
        (data.credentials?.[0]?.tenantName as string) ||
        "University of Lagos";

      setState((prev) => ({
        ...prev,
        tenantName,
        chainId: "LegitScan ledger",
        credentials,
        recipients,
        stream,
        kpis: {
          authenticatedRecords: total,
          publicQueries: Number(stats.verifyEvents) || 0,
          connectedPortals:
            (Number(stats.education) > 0 ? 1 : 0) +
            (Number(stats.government) > 0 ? 1 : 0),
          integrityRate,
        },
        ledgerPersistence: data.persistence || "file",
        ledgerSyncedAt: new Date().toISOString(),
      }));
    } catch {
      /* keep prior state */
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    setState(loadState());
    setReady(true);
  }, []);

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
            id: `evt-${Date.now()}`,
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

  const issueCredential = useCallback(async (input: IssueInput) => {
    const now = new Date().toISOString();
    const rail = input.rail ?? "EDUCATION";
    const idCardSector =
      rail === "ID_CARD" ? (input.idCardSector ?? "EDUCATION") : null;
    const educationLevel =
      rail === "EDUCATION"
        ? (input.educationLevel ?? "UNIVERSITY")
        : rail === "ID_CARD"
          ? (input.educationLevel ??
            (idCardSector === "EDUCATION" ? "UNIVERSITY" : null))
          : null;
    const credentialType =
      rail === "GOVERNMENT"
        ? "GovernmentRecordCredential"
        : rail === "ID_CARD"
          ? idCardSector === "BUSINESS"
            ? "BusinessIdentityCard"
            : "EducationIdentityCard"
          : rail === "MEDICAL" || rail === "WEDDING"
            ? "MedicalReportCredential"
            : rail === "PRODUCT"
              ? "ManufacturingBatchCredential"
              : educationLevel === "PRIMARY"
                ? "PrimarySchoolCertificate"
                : educationLevel === "SECONDARY"
                  ? "SecondarySchoolCertificate"
                  : educationLevel === "PROFESSIONAL"
                    ? "ProfessionalQualificationCredential"
                    : "UniversityDegreeCredential";

    let credentialId = `cred-${Date.now().toString(36)}`;
    let recipientId = `rec-${Date.now().toString(36)}`;
    let did = makeDid(input.matricNumber);
    let merkleRoot = randomMerkle();
    let signature: string | null = null;
    let signingKeyId: string | null = null;
    let signingAlg: "Ed25519" | null = null;
    let issuedPasscode: string | null = null;
    let emailStatus: "sent" | "skipped" | "failed" | "none" = "none";

    try {
      const res = await fetch("/api/credentials/issue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: input.fullName,
          email: input.email,
          matricNumber: input.matricNumber,
          program: input.program,
          graduationYear: input.graduationYear,
          title: input.title,
          classification: input.classification,
          family: rail,
          rail,
          educationLevel,
          photoUrl: input.photoUrl || null,
          imageUrl: input.imageUrl || null,
          idCardSector,
          batchCode: input.batchCode || null,
          validityEnabled: input.validityEnabled === true,
          expiresAt:
            input.validityEnabled === true ? input.expiresAt || null : null,
          renewalReminderEnabled:
            input.validityEnabled === true &&
            input.renewalReminderEnabled !== false,
          recipientPasscode: input.recipientPasscode || null,
          tenantName: state.tenantName || "University of Lagos",
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        // Duplicate email / reference — nothing was issued, so stop here.
        throw new IssueRejectedError(
          data?.error || "A credential already exists for this holder.",
        );
      }
      if (res.ok && data?.credential) {
        credentialId = data.credential.id;
        recipientId = data.credential.recipientId || recipientId;
        did = data.credential.did || did;
        merkleRoot = data.credential.merkleRoot || merkleRoot;
        signature = data.credential.signature ?? null;
        signingKeyId = data.credential.signingKeyId ?? null;
        signingAlg = data.credential.signingAlg ?? null;
        if (typeof data.recipientPasscode === "string") {
          issuedPasscode = data.recipientPasscode;
        }
        if (
          data.emailStatus === "sent" ||
          data.emailStatus === "skipped" ||
          data.emailStatus === "failed"
        ) {
          emailStatus = data.emailStatus;
        }
      }
    } catch (err) {
      if (err instanceof IssueRejectedError) throw err;
      /* keep local id if API unavailable */
    }

    setState((prev) => ({
      ...prev,
      recipients: [
        {
          id: recipientId,
          fullName: input.fullName,
          email: input.email,
          matricNumber: input.matricNumber,
          program: input.program,
          graduationYear: input.graduationYear,
        },
        ...prev.recipients,
      ],
      credentials: [
        {
          id: credentialId,
          recipientId,
          did,
          status: "ISSUED" as const,
          rail,
          educationLevel,
          credentialType,
          title: input.title,
          classification: input.classification,
          photoUrl: input.photoUrl || null,
          imageUrl: input.imageUrl || null,
          idCardSector,
          batchCode: input.batchCode || null,
          issuedAt: now,
          expiresAt:
            input.validityEnabled === true ? input.expiresAt || null : null,
          revokedAt: null,
          revokeReason: null,
          merkleRoot,
          signature,
          signingKeyId,
          signingAlg,
          createdAt: now,
        },
        ...prev.credentials,
      ],
      kpis: {
        ...prev.kpis,
        authenticatedRecords: prev.kpis.authenticatedRecords + 1,
      },
      stream: [
        {
          id: `evt-${Date.now()}`,
          at: now,
          kind: "ISSUE" as const,
          message: `Credential sealed · ${credentialId} · ${input.fullName}`,
        },
        ...prev.stream,
      ].slice(0, 40),
    }));
    void refreshLedger();
    return { id: credentialId, recipientPasscode: issuedPasscode, emailStatus };
  }, [refreshLedger, state.tenantName]);

  const revokeCredential = useCallback(async (id: string, reason?: string) => {
    const now = new Date().toISOString();
    const revokeReason = reason || "Revoked by registrar";

    const res = await fetch("/api/credentials/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, reason: revokeReason }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || "Revoke was not allowed.");
    }

    setState((prev) => ({
      ...prev,
      credentials: prev.credentials.map((c) =>
        c.id === id
          ? {
              ...c,
              status: "REVOKED" as const,
              revokedAt: now,
              revokeReason,
            }
          : c,
      ),
      stream: [
        {
          id: `evt-${Date.now()}`,
          at: now,
          kind: "REVOKE" as const,
          message: `Credential revoked · ${id}`,
        },
        ...prev.stream,
      ].slice(0, 40),
    }));
    void refreshLedger();
  }, [refreshLedger]);

  const updateCredentialStatus = useCallback(
    async (
      id: string,
      status: "ISSUED" | "REVOKED" | "SUSPENDED",
      opts?: {
        reason?: string;
        expiresAt?: string | null;
        renew?: boolean;
        clearExpiry?: boolean;
      },
    ) => {
      const now = new Date().toISOString();
      const res = await fetch("/api/credentials/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          status,
          reason: opts?.reason,
          expiresAt: opts?.expiresAt,
          renew: opts?.renew,
          clearExpiry: opts?.clearExpiry,
          validityEnabled: opts?.renew,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "This change was not allowed.");
      }

      setState((prev) => ({
        ...prev,
        credentials: prev.credentials.map((c) =>
          c.id === id
            ? {
                ...c,
                status,
                revokedAt: status === "REVOKED" ? now : null,
                revokeReason:
                  status === "REVOKED"
                    ? opts?.reason || "Revoked by registrar"
                    : null,
                expiresAt:
                  opts?.renew === true
                    ? opts.expiresAt || c.expiresAt || null
                    : opts?.clearExpiry
                      ? null
                      : c.expiresAt,
              }
            : c,
        ),
        stream: [
          {
            id: `evt-${Date.now()}`,
            at: now,
            kind: status === "REVOKED" ? ("REVOKE" as const) : ("ISSUE" as const),
            message:
              status === "ISSUED"
                ? `Credential re-validated · ${id}`
                : status === "SUSPENDED"
                  ? `Credential suspended · ${id}`
                  : `Credential revoked · ${id}`,
          },
          ...prev.stream,
        ].slice(0, 40),
      }));
      void refreshLedger();
    },
    [refreshLedger],
  );

  const setCredentialStatus = useCallback(
    (id: string, status: CredentialStatus) => {
      setState((prev) => ({
        ...prev,
        credentials: prev.credentials.map((c) =>
          c.id === id ? { ...c, status } : c,
        ),
      }));
    },
    [],
  );

  const addRecipient = useCallback(async (input: RecipientInput) => {
    let id = `rec-${Date.now().toString(36)}`;
    try {
      const res = await fetch("/api/recipients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      });
      const data = await res.json();
      if (res.ok && data?.recipient?.id) {
        id = String(data.recipient.id);
      }
    } catch {
      /* local fallback when API/auth unavailable */
    }
    setState((prev) => ({
      ...prev,
      recipients: [{ id, ...input }, ...prev.recipients],
    }));
    return id;
  }, []);

  const removeRecipient = useCallback(async (id: string) => {
    try {
      await fetch(`/api/recipients/${id}`, { method: "DELETE" });
    } catch {
      /* local remove still applies */
    }
    setState((prev) => ({
      ...prev,
      recipients: prev.recipients.filter((r) => r.id !== id),
    }));
  }, []);

  const enqueueBulkJob = useCallback(
    (name: string, rowCount: number, csvRows?: IssueInput[]) => {
      const id = `bulk-${Date.now().toString(36)}`;
      const count = csvRows?.length || rowCount;
      setState((prev) => ({
        ...prev,
        bulkJobs: [
          {
            id,
            name,
            rowCount: count,
            successCount: 0,
            failCount: 0,
            status: "QUEUED" as const,
            createdAt: new Date().toISOString(),
            completedAt: null,
            csvRows: csvRows?.length ? csvRows : undefined,
          },
          ...prev.bulkJobs,
        ],
        stream: [
          {
            id: `evt-${Date.now()}`,
            at: new Date().toISOString(),
            kind: "SYNC" as const,
            message: `Bulk job queued · ${name} · ${count} rows`,
          },
          ...prev.stream,
        ].slice(0, 40),
      }));
      return id;
    },
    [],
  );

  const runBulkJob = useCallback(
    async (id: string) => {
      let jobName = "Bulk job";
      let rowCount = 0;
      let csvRows: IssueInput[] | undefined;
      setState((prev) => {
        const job = prev.bulkJobs.find((j) => j.id === id);
        jobName = job?.name || jobName;
        rowCount = job?.rowCount || 0;
        csvRows = job?.csvRows;
        return {
          ...prev,
          bulkJobs: prev.bulkJobs.map((j) =>
            j.id === id ? { ...j, status: "RUNNING" as const } : j,
          ),
        };
      });

      const MAX = 100;
      let successCount = 0;
      let failCount = 0;
      const year = new Date().getFullYear();

      const payloads: IssueInput[] =
        csvRows && csvRows.length > 0
          ? csvRows.slice(0, MAX)
          : Array.from(
              { length: Math.min(Math.max(1, rowCount), MAX) },
              (_, i) => {
                const matric = `BULK-${Date.now().toString(36)}-${i}`;
                return {
                  fullName: `${jobName} Recipient ${i + 1}`,
                  email: `bulk.${matric.toLowerCase()}@cohort.local`,
                  matricNumber: matric,
                  program: jobName,
                  graduationYear: year,
                  title: `${jobName} credential`,
                  classification: "Bulk cohort",
                  rail: "EDUCATION" as const,
                  educationLevel: "UNIVERSITY" as const,
                };
              },
            );

      for (const input of payloads) {
        try {
          const res = await fetch("/api/credentials/issue", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              fullName: input.fullName,
              email: input.email,
              matricNumber: input.matricNumber,
              program: input.program,
              graduationYear: input.graduationYear,
              title: input.title,
              classification: input.classification,
              family: input.rail || "EDUCATION",
              rail: input.rail || "EDUCATION",
              educationLevel: input.educationLevel || "UNIVERSITY",
              photoUrl: input.photoUrl,
              imageUrl: input.imageUrl,
              idCardSector: input.idCardSector,
              batchCode: input.batchCode,
            }),
          });
          if (res.ok) successCount += 1;
          else failCount += 1;
        } catch {
          failCount += 1;
        }
      }

      const requested = csvRows?.length || rowCount;
      const skipped = Math.max(0, requested - payloads.length);
      setState((prev) => ({
        ...prev,
        bulkJobs: prev.bulkJobs.map((j) =>
          j.id === id
            ? {
                ...j,
                status: (failCount === payloads.length && payloads.length > 0
                  ? "FAILED"
                  : "COMPLETED") as "FAILED" | "COMPLETED",
                successCount,
                failCount: failCount + skipped,
                completedAt: new Date().toISOString(),
                csvRows: undefined,
              }
            : j,
        ),
        stream: [
          {
            id: `evt-${Date.now()}`,
            at: new Date().toISOString(),
            kind: "ISSUE" as const,
            message: `Bulk complete · ${jobName} · ${successCount} sealed on ledger${
              skipped ? ` · ${skipped} capped` : ""
            }`,
          },
          ...prev.stream,
        ].slice(0, 40),
      }));
      void refreshLedger();
    },
    [refreshLedger],
  );

  const setActiveTemplate = useCallback((id: string) => {
    setState((prev) => ({ ...prev, activeTemplateId: id }));
  }, []);

  const updateTemplate = useCallback(
    (id: string, patch: Partial<CertificateTemplate>) => {
      setState((prev) => ({
        ...prev,
        templates: prev.templates.map((t) =>
          t.id === id
            ? { ...t, ...patch, updatedAt: new Date().toISOString() }
            : t,
        ),
      }));
    },
    [],
  );

  const refreshTeamAndKeys = useCallback(async () => {
    try {
      const [membersRes, keysRes, invitesRes] = await Promise.all([
        fetch("/api/members"),
        fetch("/api/keys"),
        fetch("/api/invites"),
      ]);
      const membersJson = await membersRes.json().catch(() => ({}));
      const keysJson = await keysRes.json().catch(() => ({}));
      const invitesJson = await invitesRes.json().catch(() => ({}));

      setState((prev) => {
        let next = { ...prev };
        if (membersRes.ok && Array.isArray(membersJson.members)) {
          const fromMembers: TeamMember[] = membersJson.members.map(
            (m: Record<string, unknown>) => ({
              id: String(m.id || m.user_id),
              fullName: String(m.full_name || "Member"),
              email: String(m.email || ""),
              role: (String(m.org_role || "OPERATOR") as TeamRole),
              status: (String(m.status || "ACTIVE") === "INVITED"
                ? "INVITED"
                : "ACTIVE") as TeamMember["status"],
            }),
          );
          const pendingInvites: TeamMember[] = (
            Array.isArray(invitesJson.invites) ? invitesJson.invites : []
          )
            .filter((i: Record<string, unknown>) => !i.accepted_at)
            .map((i: Record<string, unknown>) => ({
              id: `inv-${String(i.id)}`,
              fullName: String(i.email || "Invite"),
              email: String(i.email || ""),
              role: (String(i.org_role || "OPERATOR") as TeamRole),
              status: "INVITED" as const,
            }));
          next = {
            ...next,
            team: [...fromMembers, ...pendingInvites],
          };
        }
        if (keysRes.ok && Array.isArray(keysJson.keys)) {
          next = {
            ...next,
            apiKeys: keysJson.keys.map((k: Record<string, unknown>) => ({
              id: String(k.id),
              name: String(k.name || "API key"),
              prefix: String(k.key_prefix || ""),
              createdAt: String(k.created_at || new Date().toISOString()),
              lastUsedAt: k.last_used_at ? String(k.last_used_at) : null,
              status: (k.revoked_at || k.status === "REVOKED"
                ? "REVOKED"
                : "ACTIVE") as "ACTIVE" | "REVOKED",
            })),
          };
        }
        return next;
      });
    } catch {
      /* keep */
    }
  }, []);

  const inviteTeamMember = useCallback(
    async (fullName: string, email: string, role: TeamRole) => {
      try {
        const res = await fetch("/api/invites", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email,
            appRole: "INSTITUTION",
            orgRole: role,
          }),
        });
        const data = await res.json();
        if (!res.ok) return { error: data.error || "Invite failed" };
        await refreshTeamAndKeys();
        // Keep name hint in local list until accept
        setState((prev) => ({
          ...prev,
          team: [
            ...prev.team.filter((m) => m.email !== email),
            {
              id: `inv-${data.invite?.id || Date.now()}`,
              fullName: fullName || email,
              email,
              role,
              status: "INVITED" as const,
            },
          ],
        }));
        return { acceptUrl: data.acceptUrl as string | undefined };
      } catch {
        return { error: "Invite API unavailable" };
      }
    },
    [refreshTeamAndKeys],
  );

  const updateTeamRole = useCallback((id: string, role: TeamRole) => {
    setState((prev) => ({
      ...prev,
      team: prev.team.map((m) => (m.id === id ? { ...m, role } : m)),
    }));
  }, []);

  const removeTeamMember = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      team: prev.team.filter((m) => m.id !== id),
    }));
  }, []);

  const createApiKey = useCallback(
    async (name: string) => {
      try {
        const res = await fetch("/api/keys", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name }),
        });
        const data = await res.json();
        if (!res.ok || !data.secret) {
          return { id: "", secret: "", error: data.error || "Create failed" };
        }
        await refreshTeamAndKeys();
        return { id: String(data.key.id), secret: String(data.secret) };
      } catch {
        return { id: "", secret: "", error: "API keys unavailable" };
      }
    },
    [refreshTeamAndKeys],
  );

  const revokeApiKey = useCallback(
    async (id: string) => {
      try {
        await fetch(`/api/keys/${id}/revoke`, { method: "POST" });
        await refreshTeamAndKeys();
      } catch {
        setState((prev) => ({
          ...prev,
          apiKeys: prev.apiKeys.map((k) =>
            k.id === id ? { ...k, status: "REVOKED" as const } : k,
          ),
        }));
      }
    },
    [refreshTeamAndKeys],
  );

  useEffect(() => {
    if (!ready) return;
    void refreshLedger();
    void refreshTeamAndKeys();
    const id = window.setInterval(() => {
      void refreshLedger();
      void refreshTeamAndKeys();
    }, 30_000);
    return () => window.clearInterval(id);
  }, [ready, refreshLedger, refreshTeamAndKeys]);

  const toggleWebhook = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      webhooks: prev.webhooks.map((w) => {
        if (w.id !== id) return w;
        const status = w.status === "ACTIVE" ? ("PAUSED" as const) : ("ACTIVE" as const);
        return { ...w, status };
      }),
    }));
  }, []);

  const addWebhook = useCallback(async (url: string, events: string[]) => {
    let id = `wh-${Date.now().toString(36)}`;
    try {
      const res = await fetch("/api/webhooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, events }),
      });
      const data = await res.json();
      if (res.ok && data?.webhook?.id) id = String(data.webhook.id);
    } catch {
      /* local fallback */
    }
    setState((prev) => ({
      ...prev,
      webhooks: [
        {
          id,
          url,
          events,
          status: "ACTIVE" as const,
          lastDelivery: null,
        },
        ...prev.webhooks,
      ],
    }));
  }, []);

  const updateMapping = useCallback(
    (id: string, sisField: string, legitscanField: string) => {
      setState((prev) => ({
        ...prev,
        fieldMappings: prev.fieldMappings.map((m) =>
          m.id === id ? { ...m, sisField, legitscanField } : m,
        ),
      }));
    },
    [],
  );

  const value = useMemo(
    () => ({
      ready,
      syncing,
      state,
      reset,
      refreshLedger,
      issueCredential,
      revokeCredential,
      updateCredentialStatus,
      pushStream,
      setCredentialStatus,
      addRecipient,
      removeRecipient,
      enqueueBulkJob,
      runBulkJob,
      setActiveTemplate,
      updateTemplate,
      inviteTeamMember,
      updateTeamRole,
      removeTeamMember,
      createApiKey,
      revokeApiKey,
      refreshTeamAndKeys,
      toggleWebhook,
      addWebhook,
      updateMapping,
    }),
    [
      ready,
      syncing,
      state,
      reset,
      refreshLedger,
      issueCredential,
      revokeCredential,
      updateCredentialStatus,
      pushStream,
      setCredentialStatus,
      addRecipient,
      removeRecipient,
      enqueueBulkJob,
      runBulkJob,
      setActiveTemplate,
      updateTemplate,
      inviteTeamMember,
      updateTeamRole,
      removeTeamMember,
      createApiKey,
      revokeApiKey,
      refreshTeamAndKeys,
      toggleWebhook,
      addWebhook,
      updateMapping,
    ],
  );

  return (
    <InstitutionStoreContext.Provider value={value}>
      {children}
    </InstitutionStoreContext.Provider>
  );
}

export function useInstitutionStore() {
  const ctx = useContext(InstitutionStoreContext);
  if (!ctx) {
    throw new Error(
      "useInstitutionStore must be used within InstitutionStoreProvider",
    );
  }
  return ctx;
}
