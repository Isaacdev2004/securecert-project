import { promises as fs } from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), ".data");
const FILE = path.join(DATA_DIR, "tenant-branding.json");

type BrandingMap = Record<string, Record<string, unknown>>;

async function readAll(): Promise<BrandingMap> {
  try {
    const raw = await fs.readFile(FILE, "utf8");
    const parsed = JSON.parse(raw) as BrandingMap;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

async function writeAll(map: BrandingMap) {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(map, null, 2), "utf8");
  } catch {
    /* ephemeral runtimes */
  }
}

export function logoUrlFromBranding(
  branding: Record<string, unknown> | null | undefined,
): string | null {
  const raw = branding?.logoUrl;
  if (typeof raw !== "string") return null;
  const url = raw.trim();
  return url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("/")
    ? url
    : null;
}

export async function readFileBranding(tenantId: string) {
  const all = await readAll();
  return all[tenantId] || {};
}

export async function mergeFileBranding(
  tenantId: string,
  patch: Record<string, unknown>,
) {
  const all = await readAll();
  const next = { ...(all[tenantId] || {}), ...patch };
  all[tenantId] = next;
  await writeAll(all);
  return next;
}
