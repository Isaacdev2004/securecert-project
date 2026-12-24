import { promises as fs } from "fs";
import path from "path";
import { randomBytes } from "crypto";

const DATA_DIR = path.join(process.cwd(), ".data");
const DESK_PATH = path.join(DATA_DIR, "desk.json");

export type AffiliateStatus = "PENDING" | "ACTIVE" | "SUSPENDED";
export type ReferralKind = "CLICK" | "LEAD" | "CONVERSION";
export type CommissionStatus = "NONE" | "PENDING" | "PAID";
export type TicketStatus = "OPEN" | "PENDING" | "RESOLVED" | "CLOSED";
export type TicketCategory =
  | "ONBOARDING"
  | "BILLING"
  | "TECHNICAL"
  | "ACCOUNT"
  | "VERIFY"
  | "OTHER";

export type Affiliate = {
  id: string;
  code: string;
  name: string;
  email: string;
  phone: string | null;
  organization: string | null;
  channel: string | null;
  status: AffiliateStatus;
  commissionNgn: number;
  createdAt: string;
};

export type Referral = {
  id: string;
  affiliateId: string;
  code: string;
  kind: ReferralKind;
  email: string | null;
  organization: string | null;
  notes: string | null;
  commissionNgn: number;
  commissionStatus: CommissionStatus;
  createdAt: string;
};

export type TicketMessage = {
  id: string;
  ticketId: string;
  author: "CUSTOMER" | "STAFF";
  name: string;
  body: string;
  createdAt: string;
};

export type Ticket = {
  id: string;
  number: string;
  name: string;
  email: string;
  subject: string;
  category: TicketCategory;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
};

type DeskFile = {
  version: 1;
  updatedAt: string;
  ticketSeq: number;
  affiliates: Affiliate[];
  referrals: Referral[];
  tickets: Ticket[];
  messages: TicketMessage[];
};

const g = globalThis as unknown as { __legitscanDesk?: DeskFile };

function now() {
  return new Date().toISOString();
}

function uid(prefix: string) {
  return `${prefix}_${randomBytes(6).toString("hex")}`;
}

function makeCode() {
  return `LS-${randomBytes(3).toString("hex").toUpperCase()}`;
}

function seed(): DeskFile {
  const createdAt = now();
  return {
    version: 1,
    updatedAt: createdAt,
    ticketSeq: 1000,
    affiliates: [
      {
        id: "aff_demo",
        code: "LS-DEMO",
        name: "Demo Affiliate",
        email: "affiliate@legitscan.ng",
        phone: null,
        organization: "Channel partners",
        channel: "Demo",
        status: "ACTIVE",
        commissionNgn: 25000,
        createdAt,
      },
    ],
    referrals: [],
    tickets: [],
    messages: [],
  };
}

async function readDisk(): Promise<DeskFile | null> {
  try {
    const raw = await fs.readFile(DESK_PATH, "utf8");
    const parsed = JSON.parse(raw) as DeskFile;
    if (!parsed?.affiliates) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function writeDisk(file: DeskFile) {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(DESK_PATH, JSON.stringify(file, null, 2), "utf8");
  } catch {
    // Ephemeral runtimes (Vercel) cannot persist — memory still works for the instance.
  }
}

async function load(): Promise<DeskFile> {
  if (g.__legitscanDesk) return g.__legitscanDesk;
  const disk = await readDisk();
  const file = disk ?? seed();
  g.__legitscanDesk = file;
  if (!disk) await writeDisk(file);
  return file;
}

async function save(file: DeskFile) {
  file.updatedAt = now();
  g.__legitscanDesk = file;
  await writeDisk(file);
}

export async function listAffiliates() {
  const file = await load();
  return file.affiliates.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getAffiliateByCode(code: string) {
  const file = await load();
  const key = code.trim().toUpperCase();
  return file.affiliates.find((a) => a.code === key) ?? null;
}

export async function getAffiliateByEmail(email: string) {
  const file = await load();
  const key = email.trim().toLowerCase();
  return file.affiliates.find((a) => a.email.toLowerCase() === key) ?? null;
}

export async function createAffiliate(input: {
  name: string;
  email: string;
  phone?: string;
  organization?: string;
  channel?: string;
}): Promise<Affiliate> {
  const file = await load();
  const email = input.email.trim().toLowerCase();
  const existing = file.affiliates.find((a) => a.email.toLowerCase() === email);
  if (existing) return existing;

  const affiliate: Affiliate = {
    id: uid("aff"),
    code: makeCode(),
    name: input.name.trim(),
    email,
    phone: input.phone?.trim() || null,
    organization: input.organization?.trim() || null,
    channel: input.channel?.trim() || null,
    status: "ACTIVE",
    commissionNgn: 25000,
    createdAt: now(),
  };
  file.affiliates.unshift(affiliate);
  await save(file);
  return affiliate;
}

export async function patchAffiliate(
  id: string,
  patch: Partial<Pick<Affiliate, "status" | "commissionNgn">>,
) {
  const file = await load();
  const idx = file.affiliates.findIndex((a) => a.id === id);
  if (idx < 0) return null;
  const next = { ...file.affiliates[idx] };
  if (patch.status) next.status = patch.status;
  if (patch.commissionNgn != null && Number.isFinite(patch.commissionNgn)) {
    next.commissionNgn = patch.commissionNgn;
  }
  file.affiliates[idx] = next;
  await save(file);
  return file.affiliates[idx];
}

export async function recordReferral(input: {
  code: string;
  kind: ReferralKind;
  email?: string | null;
  organization?: string | null;
  notes?: string | null;
}): Promise<Referral | null> {
  const affiliate = await getAffiliateByCode(input.code);
  if (!affiliate || affiliate.status !== "ACTIVE") return null;

  const file = await load();
  const email = input.email?.trim().toLowerCase() || null;

  if (input.kind === "CLICK") {
    const recent = file.referrals.find(
      (r) =>
        r.affiliateId === affiliate.id &&
        r.kind === "CLICK" &&
        Date.now() - Date.parse(r.createdAt) < 30 * 60 * 1000,
    );
    if (recent) return recent;
  }

  if (input.kind === "LEAD" && email) {
    const dup = file.referrals.find(
      (r) => r.affiliateId === affiliate.id && r.kind === "LEAD" && r.email === email,
    );
    if (dup) return dup;
  }

  const conversion = input.kind === "CONVERSION" || input.kind === "LEAD";
  const referral: Referral = {
    id: uid("ref"),
    affiliateId: affiliate.id,
    code: affiliate.code,
    kind: input.kind,
    email,
    organization: input.organization?.trim() || null,
    notes: input.notes?.trim() || null,
    commissionNgn: conversion ? affiliate.commissionNgn : 0,
    commissionStatus: conversion ? "PENDING" : "NONE",
    createdAt: now(),
  };
  file.referrals.unshift(referral);
  await save(file);
  return referral;
}

export async function listReferrals(affiliateId?: string) {
  const file = await load();
  return file.referrals.filter((r) =>
    affiliateId ? r.affiliateId === affiliateId : true,
  );
}

export async function patchReferral(
  id: string,
  patch: Partial<Pick<Referral, "commissionStatus" | "kind">>,
) {
  const file = await load();
  const idx = file.referrals.findIndex((r) => r.id === id);
  if (idx < 0) return null;
  file.referrals[idx] = { ...file.referrals[idx], ...patch };
  await save(file);
  return file.referrals[idx];
}

export function affiliateStats(affiliateId: string, referrals: Referral[]) {
  const mine = referrals.filter((r) => r.affiliateId === affiliateId);
  const clicks = mine.filter((r) => r.kind === "CLICK").length;
  const leads = mine.filter((r) => r.kind === "LEAD" || r.kind === "CONVERSION").length;
  const conversions = mine.filter((r) => r.kind === "CONVERSION").length;
  const earned = mine
    .filter((r) => r.commissionStatus === "PAID")
    .reduce((s, r) => s + r.commissionNgn, 0);
  const pending = mine
    .filter((r) => r.commissionStatus === "PENDING")
    .reduce((s, r) => s + r.commissionNgn, 0);
  return { clicks, leads, conversions, earnedNgn: earned, pendingNgn: pending };
}

export async function createTicket(input: {
  name: string;
  email: string;
  subject: string;
  category: TicketCategory;
  body: string;
}): Promise<{ ticket: Ticket; message: TicketMessage }> {
  const file = await load();
  file.ticketSeq += 1;
  const createdAt = now();
  const ticket: Ticket = {
    id: uid("tkt"),
    number: `T-${file.ticketSeq}`,
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    subject: input.subject.trim(),
    category: input.category,
    status: "OPEN",
    createdAt,
    updatedAt: createdAt,
  };
  const message: TicketMessage = {
    id: uid("msg"),
    ticketId: ticket.id,
    author: "CUSTOMER",
    name: ticket.name,
    body: input.body.trim(),
    createdAt,
  };
  file.tickets.unshift(ticket);
  file.messages.push(message);
  await save(file);
  return { ticket, message };
}

export async function listTickets(email?: string) {
  const file = await load();
  const rows = email
    ? file.tickets.filter((t) => t.email === email.trim().toLowerCase())
    : file.tickets;
  return rows.slice().sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function getTicket(idOrNumber: string) {
  const file = await load();
  const key = idOrNumber.trim().toLowerCase();
  const ticket =
    file.tickets.find(
      (t) => t.id.toLowerCase() === key || t.number.toLowerCase() === key,
    ) ?? null;
  if (!ticket) return null;
  const messages = file.messages
    .filter((m) => m.ticketId === ticket.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return { ticket, messages };
}

export async function addTicketMessage(input: {
  ticketId: string;
  author: "CUSTOMER" | "STAFF";
  name: string;
  body: string;
}) {
  const file = await load();
  const idx = file.tickets.findIndex(
    (t) => t.id === input.ticketId || t.number === input.ticketId,
  );
  if (idx < 0) return null;
  const message: TicketMessage = {
    id: uid("msg"),
    ticketId: file.tickets[idx].id,
    author: input.author,
    name: input.name.trim(),
    body: input.body.trim(),
    createdAt: now(),
  };
  file.messages.push(message);
  file.tickets[idx].updatedAt = message.createdAt;
  if (input.author === "STAFF" && file.tickets[idx].status === "OPEN") {
    file.tickets[idx].status = "PENDING";
  }
  if (input.author === "CUSTOMER" && file.tickets[idx].status === "PENDING") {
    file.tickets[idx].status = "OPEN";
  }
  await save(file);
  return { ticket: file.tickets[idx], message };
}

export async function patchTicket(
  id: string,
  patch: Partial<Pick<Ticket, "status">>,
) {
  const file = await load();
  const idx = file.tickets.findIndex((t) => t.id === id || t.number === id);
  if (idx < 0) return null;
  file.tickets[idx] = {
    ...file.tickets[idx],
    ...patch,
    updatedAt: now(),
  };
  await save(file);
  return file.tickets[idx];
}

export const DEFAULT_COMMISSION_NGN = 25000;
export const AFFILIATE_COOKIE = "ls_aff";
