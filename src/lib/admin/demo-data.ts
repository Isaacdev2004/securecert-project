import type {
  AdminDemoState,
  AdminShard,
  AdminTenant,
  CeremonyCustodian,
  ClearingSplit,
  GovernanceEvent,
  HsmEnclave,
  QuotaAllocation,
  RootKey,
  ShardMigration,
  TariffTier,
} from "./types";

export const STORAGE_KEY = "legitscan.admin.demo.v3";

/** Published wholesale numbers used only to estimate clearing from ledger volume. */
export const ADMIN_TARIFF = {
  wholesaleAvgNgn: 250,
  mintNgn: 120,
  unitMarginNgn: 130,
} as const;

export const SEED_TENANTS: AdminTenant[] = [
  {
    id: "tn-unilag",
    name: "University of Lagos",
    did: "did:ls:ng-unilag-01",
    sector: "ACADEMIA",
    domain: "verify.unilag.edu.ng",
    hsmNode: "HSM-NG-LAGOS-01",
    algo: "Ed25519 + Poseidon-2",
    anchoredCerts: 482100,
    partner: "EduTech Global",
    status: "COMPLIANT",
    rateLimit: "5,000 req/min",
    established: "1962",
  },
  {
    id: "tn-waec",
    name: "WAEC Nigeria",
    did: "did:ls:ng-waec-01",
    sector: "EXAM",
    domain: "verify.waec.org.ng",
    hsmNode: "GOV-HSM-ABUJA-01",
    algo: "BLS12-381",
    anchoredCerts: 610400,
    partner: "National Exam Bridge",
    status: "COMPLIANT",
    rateLimit: "12,000 req/min",
    established: "1952",
  },
  {
    id: "tn-edo",
    name: "Edo State DiCert",
    did: "did:ls:ng-edo-gov-01",
    sector: "GOV",
    domain: "verify.edostate.gov.ng",
    hsmNode: "GOV-HSM-ABUJA-01",
    algo: "Ed25519",
    anchoredCerts: 128500,
    partner: "State EMIS",
    status: "COMPLIANT",
    rateLimit: "2,000 req/min",
    established: "2019",
  },
  {
    id: "tn-laspo",
    name: "Lagos State Polytechnic",
    did: "did:ls:ng-laspo-02",
    sector: "ACADEMIA",
    domain: "verify.mylaspotech.edu.ng",
    hsmNode: "HSM-NG-LAGOS-01",
    algo: "Ed25519",
    anchoredCerts: 94200,
    partner: "EduTech Global",
    status: "COMPLIANT",
    rateLimit: "1,500 req/min",
    established: "1978",
  },
  {
    id: "tn-fme",
    name: "Federal Ministry of Education",
    did: "did:ls:ng-fme-01",
    sector: "GOV",
    domain: "credentials.education.gov.ng",
    hsmNode: "GOV-HSM-ABUJA-01",
    algo: "RSA-4096",
    anchoredCerts: 88000,
    partner: "Direct",
    status: "COMPLIANT",
    rateLimit: "3,000 req/min",
    established: "1988",
  },
  {
    id: "tn-caleb",
    name: "Caleb University",
    did: "did:ls:ng-caleb-06",
    sector: "ACADEMIA",
    domain: "verify.calebuniversity.edu.ng",
    hsmNode: "HSM-NG-LAGOS-01",
    algo: "Ed25519",
    anchoredCerts: 24100,
    partner: "EduTech Global",
    status: "WARNING",
    rateLimit: "800 req/min",
    established: "2007",
  },
  {
    id: "tn-apex",
    name: "Apex Institute",
    did: "did:ls:ng-apex-04",
    sector: "ACADEMIA",
    domain: "verify.apex.ng",
    hsmNode: "HSM-NG-ABUJA-02",
    algo: "Ed25519",
    anchoredCerts: 1200,
    partner: "Apex Portal Bridge",
    status: "STAGING",
    rateLimit: "200 req/min",
    established: "2024",
  },
  {
    id: "tn-edutech",
    name: "EduTech Global (Reseller)",
    did: "did:ls:ng-etg-partner-01",
    sector: "PARTNER",
    domain: "partner.edutech.global",
    hsmNode: "HSM-NG-LAGOS-01",
    algo: "Ed25519",
    anchoredCerts: 0,
    partner: "Self",
    status: "COMPLIANT",
    rateLimit: "10,000 req/min",
    established: "2021",
  },
  {
    id: "tn-lagos-bldg",
    name: "Lagos State Building Authority",
    did: "did:ls:ng-lagos-bldg-01",
    sector: "GOV",
    domain: "approvals.lagosstate.gov.ng",
    hsmNode: "GOV-HSM-ABUJA-01",
    algo: "Ed25519",
    anchoredCerts: 91200,
    partner: "Direct",
    status: "COMPLIANT",
    rateLimit: "2,500 req/min",
    established: "2008",
  },
];

export const SEED_SHARDS: AdminShard[] = [
  {
    id: "sh-1",
    code: "Shard-01",
    label: "NG-LAGOS-PRIMARY",
    status: "PRIMARY",
    tenantCount: 48,
    storageUsedTb: 1.4,
    capacityTb: 4.0,
    iops: 12400,
    records: 620000,
  },
  {
    id: "sh-2",
    code: "Shard-02",
    label: "NG-ABUJA-CENTRAL",
    status: "PRIMARY",
    tenantCount: 36,
    storageUsedTb: 0.84,
    capacityTb: 4.0,
    iops: 9800,
    records: 410000,
  },
  {
    id: "sh-3",
    code: "Shard-03",
    label: "NG-NORTH-KANO",
    status: "SECONDARY",
    tenantCount: 28,
    storageUsedTb: 0.62,
    capacityTb: 3.0,
    iops: 7200,
    records: 280000,
  },
  {
    id: "sh-4",
    code: "Shard-04",
    label: "NG-EAST-ENUGU",
    status: "DEGRADED",
    tenantCount: 22,
    storageUsedTb: 0.51,
    capacityTb: 3.0,
    iops: 4100,
    records: 179200,
  },
];

export const SEED_MIGRATIONS: ShardMigration[] = [
  {
    id: "mg-1",
    tenantName: "University of Nigeria Nsukka",
    source: "Shard-04",
    target: "Shard-05",
    payloadGb: 184.2,
    leaves: 1240000,
    progressPct: 68,
    state: "WAL_REPLAY",
  },
  {
    id: "mg-2",
    tenantName: "Ahmadu Bello University",
    source: "Shard-03",
    target: "Shard-02",
    payloadGb: 96.4,
    leaves: 640000,
    progressPct: 100,
    state: "READY_CUTOVER",
  },
  {
    id: "mg-3",
    tenantName: "Lagos State University",
    source: "Shard-01",
    target: "Shard-05",
    payloadGb: 72.1,
    leaves: 410000,
    progressPct: 12,
    state: "PENDING_LOCK",
  },
];

export const SEED_ENCLAVES: HsmEnclave[] = [
  {
    id: "en-1",
    name: "ABJ-HSM-ROOT-01",
    role: "PRIMARY",
    fipsLevel: "FIPS 140-3 L4",
    hardware: "Thales Luna Network HSM",
    status: "ONLINE",
    tempC: 34,
    sigs30d: 980400,
  },
  {
    id: "en-2",
    name: "LOS-HSM-ROOT-02",
    role: "PRIMARY",
    fipsLevel: "FIPS 140-3 L4",
    hardware: "Thales Luna Network HSM",
    status: "ONLINE",
    tempC: 36,
    sigs30d: 1248910,
  },
  {
    id: "en-3",
    name: "KAN-HSM-ROOT-03",
    role: "STANDBY",
    fipsLevel: "FIPS 140-3 L3",
    hardware: "Utimaco CryptoServer",
    status: "STANDBY",
    tempC: 31,
    sigs30d: 12000,
  },
  {
    id: "en-4",
    name: "ABJ-VAULT-COLD-01",
    role: "COLD",
    fipsLevel: "FIPS 140-3 L4",
    hardware: "Air-gapped vault",
    status: "ISOLATED",
    tempC: 22,
    sigs30d: 0,
  },
];

export const SEED_KEYS: RootKey[] = [
  {
    id: "rk-1",
    kid: "ROOT-GENESIS-2024-V1",
    suite: "Ed25519 + Poseidon-2",
    quorum: "3 of 5",
    slot: "Slot-0",
    state: "ACTIVE",
    publicHash: "0x9af2…c81e",
  },
  {
    id: "rk-2",
    kid: "NUC-ACCREDITATION-MASTER",
    suite: "RSA-4096",
    quorum: "3 of 5",
    slot: "Slot-1",
    state: "ACTIVE",
    publicHash: "0x44de…91a0",
  },
  {
    id: "rk-3",
    kid: "UNILAG-SENATE-CONFERMENT-V2",
    suite: "Ed25519",
    quorum: "3 of 5",
    slot: "Partition #4",
    state: "ACTIVE",
    publicHash: "0x82b4…31fc",
  },
  {
    id: "rk-4",
    kid: "WAEC-NECO-BRIDGE-ROOT",
    suite: "BLS12-381",
    quorum: "3 of 5",
    slot: "Slot-3",
    state: "ROTATING",
    publicHash: "0xbb18…de44",
  },
];

export const SEED_CUSTODIANS: CeremonyCustodian[] = [
  {
    id: "cu-1",
    name: "Dr. H. Ibrahim",
    org: "LegitScan Trust Office",
    tokenId: "YK-9941",
    state: "ARMED",
  },
  {
    id: "cu-2",
    name: "Dir. ICT",
    org: "Federal Ministry of Education",
    tokenId: "YK-2201",
    state: "ARMED",
  },
  {
    id: "cu-3",
    name: "CVCNU Delegate",
    org: "Committee of VCs",
    tokenId: "YK-7710",
    state: "STANDBY",
  },
  {
    id: "cu-4",
    name: "NIMC Custodian",
    org: "NIMC",
    tokenId: "YK-1108",
    state: "STANDBY",
  },
  {
    id: "cu-5",
    name: "NSA Air-gap Officer",
    org: "NSA",
    tokenId: "YK-AIR-01",
    state: "AIR_GAPPED",
  },
];

export const SEED_TARIFFS: TariffTier[] = [
  {
    id: "tr-a",
    code: "A",
    label: "Federal / Tier-A",
    mintNgn: 85,
    queryNgn: 150,
    discountPct: 40,
    burstRpm: 50000,
    tenancyCount: 42,
    examples: ["UNILAG", "ABU", "UNN", "UI"],
  },
  {
    id: "tr-b",
    code: "B",
    label: "State / Tier-B",
    mintNgn: 125,
    queryNgn: 250,
    discountPct: 28,
    burstRpm: 15000,
    tenancyCount: 58,
    examples: ["LASPOTECH", "Edo DiCert"],
  },
  {
    id: "tr-c",
    code: "C",
    label: "Private / Tier-C",
    mintNgn: 190,
    queryNgn: 350,
    discountPct: 12,
    burstRpm: 5000,
    tenancyCount: 30,
    examples: ["Caleb", "Covenant"],
  },
  {
    id: "tr-fx",
    code: "FX",
    label: "FX Evaluator",
    mintNgn: 7200,
    queryNgn: 7200,
    queryUsd: 4.5,
    discountPct: 0,
    burstRpm: 8000,
    tenancyCount: 12,
    examples: ["WES Canada", "UK ENIC"],
  },
];

export const SEED_QUOTAS: QuotaAllocation[] = [
  {
    id: "q-1",
    tenantName: "University of Lagos",
    tier: "A",
    monthlyQuota: 25000,
    consumed: 18420,
    currency: "NGN",
    nearCeiling: false,
  },
  {
    id: "q-2",
    tenantName: "Covenant University",
    tier: "C",
    monthlyQuota: 8000,
    consumed: 5120,
    currency: "NGN",
    nearCeiling: false,
  },
  {
    id: "q-3",
    tenantName: "EduTech Partner Pool",
    tier: "B",
    monthlyQuota: 50000,
    consumed: 34890,
    currency: "NGN",
    nearCeiling: false,
  },
  {
    id: "q-4",
    tenantName: "Apex Polytechnic",
    tier: "C",
    monthlyQuota: 5000,
    consumed: 4980,
    currency: "NGN",
    nearCeiling: true,
  },
  {
    id: "q-5",
    tenantName: "WES Canada",
    tier: "FX",
    monthlyQuota: 20000,
    consumed: 12410,
    currency: "USD",
    nearCeiling: false,
  },
];

export const SEED_CLEARING: ClearingSplit[] = [
  { id: "cl-1", label: "Institutions", amountNgn: 92400000, pct: 64.7 },
  { id: "cl-2", label: "NUC", amountNgn: 7140000, pct: 5.0 },
  { id: "cl-3", label: "NBTE", amountNgn: 2860000, pct: 2.0 },
  { id: "cl-4", label: "LegitScan HSM", amountNgn: 40400000, pct: 28.3 },
];

export const SEED_EVENTS: GovernanceEvent[] = [
  {
    id: "ev-1",
    at: "2026-11-16T21:40:00.000Z",
    kind: "NOTICE",
    message: "TLS renewed · Edo State DiCert · DigiCert DV",
  },
  {
    id: "ev-2",
    at: "2026-11-16T18:12:00.000Z",
    kind: "WARNING",
    message: "CNAME spike Caleb University · edge RTT 140ms",
  },
  {
    id: "ev-3",
    at: "2026-11-15T09:00:00.000Z",
    kind: "AUDIT",
    message: "DID allocated · did:ls:ng-noun-09 · Noun University",
  },
  {
    id: "ev-4",
    at: "2026-11-14T14:22:00.000Z",
    kind: "HSM",
    message: "Batch seal · 240 certs in 4.2ms · LOS-HSM-ROOT-02",
  },
];

export function createSeedState(): AdminDemoState {
  return {
    officer: "Dr. H. Ibrahim",
    title: "Chief Trust Officer",
    // Tenants / KPIs / quotas hydrate from GET /api/credentials
    tenants: [],
    shards: [],
    migrations: [],
    enclaves: [],
    rootKeys: [],
    custodians: [],
    tariffs: structuredClone(SEED_TARIFFS).map((t) => ({
      ...t,
      tenancyCount: 0,
    })),
    quotas: [],
    clearing: [],
    events: [],
    selectedTenantId: null,
    kpis: {
      activeTenants: 0,
      domains: 0,
      anchors: 0,
      ndpaPct: 100,
      shardLagMs: 0,
      hsmSyncMs: 0,
      mintRunRate: 0,
      wholesaleAvgNgn: ADMIN_TARIFF.wholesaleAvgNgn,
      clearingPoolNgn: 0,
      escrowNgn: 0,
      sigsPerSec: 0,
      rotationDaysLeft: 0,
    },
    economics: {
      grads: 0,
      sisMarginPct: 25,
      dividendPerGrad: ADMIN_TARIFF.unitMarginNgn,
      annualSurplus: 0,
    },
    ledgerPersistence: null,
    ledgerSyncedAt: null,
    signedAnchors: 0,
    verifyEvents: 0,
  };
}

export function normalizeState(
  partial: Partial<AdminDemoState> | null,
): AdminDemoState {
  const seed = createSeedState();
  if (!partial) return seed;
  return {
    ...seed,
    officer: partial.officer || seed.officer,
    title: partial.title || seed.title,
    // Volume surfaces always re-hydrate from the ledger API
    tenants: [],
    shards: [],
    migrations: Array.isArray(partial.migrations) ? partial.migrations : [],
    enclaves: [],
    rootKeys: [],
    custodians: [],
    tariffs: seed.tariffs,
    quotas: [],
    clearing: [],
    events: [],
    selectedTenantId: null,
    kpis: { ...seed.kpis },
    economics: {
      ...seed.economics,
      sisMarginPct: partial.economics?.sisMarginPct ?? seed.economics.sisMarginPct,
    },
    ledgerPersistence: null,
    ledgerSyncedAt: null,
    signedAnchors: 0,
    verifyEvents: 0,
  };
}

/** Build admin control-plane surfaces from ledger credential rows. */
export function ledgerRowsToAdminSurface(
  rows: Record<string, unknown>[],
  stats: Record<string, unknown>,
) {
  const byTenant = new Map<
    string,
    { name: string; count: number; gov: number; edu: number; signed: number }
  >();

  for (const r of rows) {
    const name =
      String(r.tenantName || "Unknown issuer").trim() || "Unknown issuer";
    const cur = byTenant.get(name) || {
      name,
      count: 0,
      gov: 0,
      edu: 0,
      signed: 0,
    };
    cur.count += 1;
    if (r.rail === "GOVERNMENT") cur.gov += 1;
    else cur.edu += 1;
    if (r.signature) cur.signed += 1;
    byTenant.set(name, cur);
  }

  const tenants: AdminTenant[] = [...byTenant.values()]
    .sort((a, b) => b.count - a.count)
    .map((t, i) => {
      const slug = t.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .slice(0, 18);
      return {
        id: `tn-live-${slug || i}`,
        name: t.name,
        did: `did:sc:ng-${slug || i}`,
        sector: (t.gov > t.edu ? "GOV" : "ACADEMIA") as AdminTenant["sector"],
        domain: `${slug || "issuer"}.legitscan.ng`,
        hsmNode: "LEDGER-ED25519",
        algo: "Ed25519",
        anchoredCerts: t.count,
        partner: "Ledger",
        status: "COMPLIANT" as AdminTenant["status"],
        rateLimit: "500 req/min",
        established: String(new Date().getFullYear()),
      };
    });

  const total = Number(stats.total) || rows.length;
  const signed = Number(stats.signed) || 0;
  const verifyEvents = Number(stats.verifyEvents) || 0;
  const issued = Number(stats.issued) || total;
  const ndpaPct =
    total > 0 ? Math.round((signed / total) * 10000) / 100 : 100;

  const quotas: QuotaAllocation[] = tenants.map((t) => ({
    id: `q-${t.id}`,
    tenantName: t.name,
    tier: "Ledger",
    monthlyQuota: Math.max(t.anchoredCerts, 100),
    consumed: t.anchoredCerts,
    currency: "NGN" as const,
    nearCeiling: t.anchoredCerts >= Math.max(t.anchoredCerts, 100) * 0.85,
  }));

  const clearingPoolNgn = total * ADMIN_TARIFF.wholesaleAvgNgn;
  const escrowNgn = total * ADMIN_TARIFF.mintNgn;
  const clearing: ClearingSplit[] = [
    {
      id: "cl-mint",
      label: "Mint / COGS",
      amountNgn: escrowNgn,
      pct: total > 0 ? Math.round((ADMIN_TARIFF.mintNgn / ADMIN_TARIFF.wholesaleAvgNgn) * 100) : 0,
    },
    {
      id: "cl-margin",
      label: "Network margin",
      amountNgn: total * ADMIN_TARIFF.unitMarginNgn,
      pct: total > 0 ? Math.round((ADMIN_TARIFF.unitMarginNgn / ADMIN_TARIFF.wholesaleAvgNgn) * 100) : 0,
    },
  ];

  const shards: AdminShard[] = [
    {
      id: "sh-ledger",
      code: "LEDGER-01",
      label: "Shared authenticity ledger",
      status: "PRIMARY",
      tenantCount: tenants.length,
      storageUsedTb: 0,
      capacityTb: 1,
      iops: 0,
      records: total,
    },
  ];

  const enclaves: HsmEnclave[] = [
    {
      id: "enc-ledger",
      name: "Ed25519 ledger signer",
      role: "PRIMARY",
      fipsLevel: "software",
      hardware: "LEGITSCAN_SIGNING_PRIVATE_KEY",
      status: "ONLINE",
      tempC: 0,
      sigs30d: signed,
    },
  ];

  const rootKeys: RootKey[] = [
    {
      id: "rk-ledger",
      kid: "legitscan-ed25519",
      suite: "Ed25519",
      quorum: "1 of 1",
      slot: "env",
      state: "ACTIVE",
      publicHash: "ledger-signer",
    },
  ];

  const events: GovernanceEvent[] = [
    {
      id: `ev-ledger-sync`,
      at: new Date().toISOString(),
      kind: "AUDIT",
      message: `Ledger sync · ${tenants.length} issuers · ${total} anchors · signed ${signed}`,
    },
    ...rows.slice(0, 12).map((r) => ({
      id: `ev-cred-${String(r.id)}`,
      at: String(r.issuedAt || r.createdAt || new Date().toISOString()),
      kind: (r.status === "REVOKED" ? "WARNING" : "AUDIT") as GovernanceEvent["kind"],
      message:
        r.status === "REVOKED"
          ? `Revoked · ${String(r.title || r.did)} · ${String(r.tenantName || "")}`
          : `Anchored · ${String(r.title || r.did)} · ${String(r.tenantName || "")}`,
    })),
  ];

  const sisMarginPct = 25;
  const dividendPerGrad = ADMIN_TARIFF.unitMarginNgn * (1 - sisMarginPct / 100);

  return {
    tenants,
    shards,
    quotas,
    clearing,
    enclaves,
    rootKeys,
    events,
    migrations: [] as ShardMigration[],
    custodians: [] as CeremonyCustodian[],
    kpis: {
      activeTenants: tenants.length,
      domains: tenants.length,
      anchors: total,
      ndpaPct,
      shardLagMs: 0,
      hsmSyncMs: 0,
      mintRunRate: total,
      wholesaleAvgNgn: ADMIN_TARIFF.wholesaleAvgNgn,
      clearingPoolNgn,
      escrowNgn,
      sigsPerSec: 0,
      rotationDaysLeft: 0,
    },
    economics: {
      grads: issued,
      sisMarginPct,
      dividendPerGrad: Number(dividendPerGrad.toFixed(2)),
      annualSurplus: Number((dividendPerGrad * issued).toFixed(2)),
    },
    signedAnchors: signed,
    verifyEvents,
  };
}

export function tenantById(state: AdminDemoState, id: string | null) {
  if (!id) return undefined;
  return state.tenants.find((t) => t.id === id);
}
