import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { isEphemeralRuntime } from "@/lib/auth-mode";
import { createAdminClient } from "@/lib/supabase/admin";
import { vehicleDid, vehicleQrPriceNgn } from "./pricing";
import type {
  VehicleForm,
  VehicleRecord,
  VehicleStatus,
  VehicleTransfer,
} from "./types";

const DATA_DIR = path.join(process.cwd(), ".data");
const FILE_PATH = path.join(DATA_DIR, "vehicles.json");

type VehicleFile = {
  version: 1;
  updatedAt: string;
  records: VehicleRecord[];
};

const g = globalThis as unknown as { __legitscanVehicles?: VehicleFile };

function now() {
  return new Date().toISOString();
}

function emptyFile(): VehicleFile {
  return { version: 1, updatedAt: now(), records: [] };
}

async function readFileStore(): Promise<VehicleFile> {
  if (g.__legitscanVehicles) return g.__legitscanVehicles;
  if (isEphemeralRuntime()) {
    g.__legitscanVehicles = emptyFile();
    return g.__legitscanVehicles;
  }
  try {
    const raw = await fs.readFile(FILE_PATH, "utf8");
    const parsed = JSON.parse(raw) as VehicleFile;
    g.__legitscanVehicles = parsed;
    return parsed;
  } catch {
    g.__legitscanVehicles = emptyFile();
    return g.__legitscanVehicles;
  }
}

async function writeFileStore(file: VehicleFile) {
  file.updatedAt = now();
  g.__legitscanVehicles = file;
  if (isEphemeralRuntime()) return;
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(FILE_PATH, JSON.stringify(file, null, 2), "utf8");
}

function fromRow(row: Record<string, unknown>): VehicleRecord {
  return {
    id: String(row.id),
    did: String(row.did),
    vin: String(row.vin),
    certificateNumber: String(row.certificate_number || ""),
    pocVid: String(row.poc_vid || ""),
    registrationNumber: String(row.registration_number || ""),
    plate: String(row.plate || ""),
    previousNumber: String(row.previous_number || ""),
    make: String(row.make || ""),
    model: String(row.model || ""),
    color: String(row.color || ""),
    state: String(row.state || ""),
    country: String(row.country || ""),
    vehicleType: String(row.vehicle_type || ""),
    chassisNumber: String(row.chassis_number || row.vin || ""),
    engineNumber: String(row.engine_number || ""),
    registrationDate: String(row.registration_date || ""),
    expiryDate: String(row.expiry_date || ""),
    ownerName: String(row.owner_name || ""),
    ownerAddress: String(row.owner_address || ""),
    persona:
      row.persona === "DEALER"
        ? "DEALER"
        : row.persona === "INSURER"
          ? "INSURER"
          : "OWNER",
    ownerEmail: String(row.owner_email || ""),
    ownerUserId: String(row.owner_user_id || ""),
    status: (row.status as VehicleStatus) || "PENDING_PAYMENT",
    paystackRef: row.paystack_ref ? String(row.paystack_ref) : null,
    paidAt: row.paid_at ? String(row.paid_at) : null,
    amountNgn: Number(row.amount_ngn || 0),
    amountUsd: Number(row.amount_usd || 0),
    currency: row.currency === "USD" ? "USD" : "NGN",
    createdAt: String(row.created_at || now()),
    updatedAt: String(row.updated_at || now()),
    transfers: Array.isArray(row.transfers)
      ? (row.transfers as VehicleTransfer[])
      : [],
  };
}

function toRow(v: VehicleRecord) {
  return {
    id: v.id,
    did: v.did,
    vin: v.vin,
    certificate_number: v.certificateNumber,
    poc_vid: v.pocVid,
    registration_number: v.registrationNumber,
    plate: v.plate,
    previous_number: v.previousNumber,
    make: v.make,
    model: v.model,
    color: v.color,
    state: v.state,
    country: v.country,
    vehicle_type: v.vehicleType,
    chassis_number: v.chassisNumber,
    engine_number: v.engineNumber,
    registration_date: v.registrationDate,
    expiry_date: v.expiryDate,
    owner_name: v.ownerName,
    owner_address: v.ownerAddress,
    persona: v.persona,
    owner_email: v.ownerEmail,
    owner_user_id: v.ownerUserId,
    status: v.status,
    paystack_ref: v.paystackRef,
    paid_at: v.paidAt,
    amount_ngn: v.amountNgn,
    amount_usd: v.amountUsd,
    currency: v.currency,
    created_at: v.createdAt,
    updated_at: v.updatedAt,
    transfers: v.transfers,
  };
}

async function supabaseAll(): Promise<VehicleRecord[] | null> {
  const admin = createAdminClient();
  if (!admin) return null;
  const { data, error } = await admin.from("vehicle_qrs").select("*");
  if (error) return null;
  return (data || []).map((row) => fromRow(row as Record<string, unknown>));
}

async function supabaseUpsert(v: VehicleRecord): Promise<boolean> {
  const admin = createAdminClient();
  if (!admin) return false;
  const row = toRow(v);
  const first = await admin.from("vehicle_qrs").upsert(row);
  if (!first.error) return true;
  const {
    country: _c,
    persona: _p,
    amount_usd: _u,
    currency: _cur,
    ...legacy
  } = row;
  const second = await admin.from("vehicle_qrs").upsert(legacy);
  return !second.error;
}

export async function listVehicles(): Promise<VehicleRecord[]> {
  const fromDb = await supabaseAll();
  if (fromDb) return fromDb;
  const file = await readFileStore();
  return file.records;
}

export async function getVehicle(id: string) {
  const all = await listVehicles();
  return all.find((v) => v.id === id) || null;
}

export async function getVehicleByVin(vin: string) {
  const needle = vin.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  const all = await listVehicles();
  return (
    all.find((v) => {
      const a = String(v.vin || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
      const b = String(v.chassisNumber || "")
        .replace(/[^a-zA-Z0-9]/g, "")
        .toUpperCase();
      return a === needle || b === needle;
    }) || null
  );
}

export async function getVehicleByRef(ref: string) {
  const all = await listVehicles();
  return all.find((v) => v.paystackRef === ref) || null;
}

export async function listVehiclesForOwner(email: string) {
  const needle = email.trim().toLowerCase();
  const all = await listVehicles();
  return all
    .filter((v) => v.ownerEmail === needle)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

async function persist(next: VehicleRecord) {
  const ok = await supabaseUpsert(next);
  if (ok) return next;
  const file = await readFileStore();
  const idx = file.records.findIndex((r) => r.id === next.id);
  if (idx >= 0) file.records[idx] = next;
  else file.records.push(next);
  await writeFileStore(file);
  return next;
}

export async function createVehicle(opts: {
  form: VehicleForm;
  vin: string;
  ownerEmail: string;
  ownerUserId: string;
}) {
  const existing = await getVehicleByVin(opts.vin);
  if (existing && existing.status !== "REVOKED") {
    throw new Error(
      "This chassis / VIN already has an active LegitScan QR. Ask the current owner to transfer it, or look it up before you buy.",
    );
  }
  const created: VehicleRecord = {
    ...opts.form,
    id: randomUUID(),
    vin: opts.vin,
    did: vehicleDid(opts.vin),
    chassisNumber: opts.form.chassisNumber || opts.vin,
    ownerEmail: opts.ownerEmail.trim().toLowerCase(),
    ownerUserId: opts.ownerUserId,
    status: "PENDING_PAYMENT",
    paystackRef: null,
    paidAt: null,
    amountNgn: vehicleQrPriceNgn(),
    amountUsd: 0,
    currency: "NGN",
    createdAt: now(),
    updatedAt: now(),
    transfers: [],
  };
  return persist(created);
}

export async function patchVehicle(
  id: string,
  patch: Partial<VehicleRecord>,
) {
  const current = await getVehicle(id);
  if (!current) return null;
  const next = { ...current, ...patch, id, updatedAt: now() };
  return persist(next);
}

export async function markPaid(id: string, ref: string | null) {
  return patchVehicle(id, {
    status: "ACTIVE",
    paidAt: now(),
    paystackRef: ref,
  });
}
