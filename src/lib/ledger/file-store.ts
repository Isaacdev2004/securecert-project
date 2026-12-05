import { promises as fs } from "fs";
import path from "path";
import { SEED_LEDGER } from "./seed";
import type { LedgerRecord } from "./types";

function normalizeLedgerRecord(record: LedgerRecord): LedgerRecord {
  return {
    ...record,
    signature: record.signature ?? null,
    signingKeyId: record.signingKeyId ?? null,
    signingAlg: record.signingAlg ?? null,
    merkleRoot: record.merkleRoot ?? "",
  };
}

const DATA_DIR = path.join(process.cwd(), ".data");
const LEDGER_PATH = path.join(DATA_DIR, "ledger.json");

type LedgerFile = {
  version: 1;
  updatedAt: string;
  records: LedgerRecord[];
};

async function ensureFile(): Promise<LedgerFile> {
  try {
    const raw = await fs.readFile(LEDGER_PATH, "utf8");
    const parsed = JSON.parse(raw) as LedgerFile;
    if (!parsed?.records?.length) {
      return { version: 1, updatedAt: new Date().toISOString(), records: [...SEED_LEDGER] };
    }
    return parsed;
  } catch {
    const fresh: LedgerFile = {
      version: 1,
      updatedAt: new Date().toISOString(),
      records: structuredClone(SEED_LEDGER),
    };
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(LEDGER_PATH, JSON.stringify(fresh, null, 2), "utf8");
    return fresh;
  }
}

async function writeFile(file: LedgerFile) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const next = { ...file, updatedAt: new Date().toISOString() };
  await fs.writeFile(LEDGER_PATH, JSON.stringify(next, null, 2), "utf8");
  return next;
}

export async function listFileLedger(): Promise<LedgerRecord[]> {
  const file = await ensureFile();
  return file.records.map(normalizeLedgerRecord);
}

export async function upsertFileLedger(record: LedgerRecord): Promise<LedgerRecord> {
  const file = await ensureFile();
  const idx = file.records.findIndex(
    (r) => r.id === record.id || r.did === record.did,
  );
  if (idx >= 0) file.records[idx] = record;
  else file.records.unshift(record);
  await writeFile(file);
  return record;
}

export async function patchFileLedger(
  idOrDid: string,
  patch: Partial<LedgerRecord>,
): Promise<LedgerRecord | null> {
  const file = await ensureFile();
  const key = idOrDid.trim().toLowerCase();
  const idx = file.records.findIndex(
    (r) => r.id.toLowerCase() === key || r.did.toLowerCase() === key,
  );
  if (idx < 0) return null;
  file.records[idx] = { ...file.records[idx], ...patch };
  await writeFile(file);
  return file.records[idx];
}

export function matchLedgerRecord(
  records: LedgerRecord[],
  query: string,
): LedgerRecord | null {
  const q = query.trim().toLowerCase();
  if (!q) return null;
  return (
    records.find(
      (r) =>
        r.did.toLowerCase() === q ||
        r.matric.toLowerCase() === q ||
        r.id.toLowerCase() === q ||
        r.holder.toLowerCase().includes(q),
    ) ?? null
  );
}
