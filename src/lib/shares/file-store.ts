import { promises as fs } from "fs";
import path from "path";
import { DEMO_SHARE_TOKENS } from "@/lib/ledger/seed";
import type { ShareRecord } from "./types";

const DATA_DIR = path.join(process.cwd(), ".data");
const SHARES_PATH = path.join(DATA_DIR, "share-links.json");

type SharesFile = {
  version: 1;
  updatedAt: string;
  records: ShareRecord[];
};

function seedRecords(): ShareRecord[] {
  return Object.entries(DEMO_SHARE_TOKENS).map(([token, meta], i) => ({
    id: `share-seed-${i + 1}`,
    token,
    credentialId: null,
    did: meta.did,
    revealedFields: meta.revealedFields,
    expiresAt: "2099-12-31T23:59:00.000Z",
    revokedAt: null,
    maxViews: 100,
    viewCount: 0,
    createdAt: "2026-11-01T10:00:00.000Z",
  }));
}

async function ensureFile(): Promise<SharesFile> {
  try {
    const raw = await fs.readFile(SHARES_PATH, "utf8");
    const parsed = JSON.parse(raw) as SharesFile;
    if (!parsed?.records) {
      return {
        version: 1,
        updatedAt: new Date().toISOString(),
        records: seedRecords(),
      };
    }
    return parsed;
  } catch {
    const fresh: SharesFile = {
      version: 1,
      updatedAt: new Date().toISOString(),
      records: seedRecords(),
    };
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(SHARES_PATH, JSON.stringify(fresh, null, 2), "utf8");
    return fresh;
  }
}

async function writeFile(file: SharesFile) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const next = { ...file, updatedAt: new Date().toISOString() };
  await fs.writeFile(SHARES_PATH, JSON.stringify(next, null, 2), "utf8");
  return next;
}

export async function listFileShares(): Promise<ShareRecord[]> {
  const file = await ensureFile();
  return file.records;
}

export async function upsertFileShare(record: ShareRecord): Promise<ShareRecord> {
  const file = await ensureFile();
  const idx = file.records.findIndex(
    (r) => r.id === record.id || r.token === record.token,
  );
  if (idx >= 0) file.records[idx] = record;
  else file.records.unshift(record);
  await writeFile(file);
  return record;
}

export async function findFileShare(token: string): Promise<ShareRecord | null> {
  const key = token.trim().toLowerCase();
  if (!key) return null;
  const file = await ensureFile();
  return (
    file.records.find((r) => r.token.toLowerCase() === key) ?? null
  );
}

export async function patchFileShare(
  tokenOrId: string,
  patch: Partial<ShareRecord>,
): Promise<ShareRecord | null> {
  const file = await ensureFile();
  const key = tokenOrId.trim().toLowerCase();
  const idx = file.records.findIndex(
    (r) => r.token.toLowerCase() === key || r.id.toLowerCase() === key,
  );
  if (idx < 0) return null;
  file.records[idx] = { ...file.records[idx], ...patch };
  await writeFile(file);
  return file.records[idx];
}
