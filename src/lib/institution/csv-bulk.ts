import type { EducationLevel } from "@/lib/authenticity/symbols";
import type { IssueInput } from "./types";

const LEVELS: EducationLevel[] = [
  "PRIMARY",
  "SECONDARY",
  "UNIVERSITY",
  "PROFESSIONAL",
];

/** Minimal CSV parser (quoted fields supported). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"') {
      inQuotes = true;
      continue;
    }
    if (ch === ",") {
      row.push(cell.trim());
      cell = "";
      continue;
    }
    if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && next === "\n") i++;
      row.push(cell.trim());
      cell = "";
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      continue;
    }
    cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function normHeader(h: string) {
  return h.trim().toLowerCase().replace(/[\s_-]+/g, "");
}

const HEADER_MAP: Record<string, keyof IssueInput | "educationLevel"> = {
  fullname: "fullName",
  name: "fullName",
  studentname: "fullName",
  email: "email",
  matric: "matricNumber",
  matricnumber: "matricNumber",
  candidateno: "matricNumber",
  referencenumber: "matricNumber",
  program: "program",
  course: "program",
  graduationyear: "graduationYear",
  year: "graduationYear",
  title: "title",
  credentialtitle: "title",
  classification: "classification",
  class: "classification",
  educationlevel: "educationLevel",
  level: "educationLevel",
};

export const CSV_TEMPLATE = `fullName,email,matricNumber,program,graduationYear,title,classification,educationLevel
Adaeze Okonkwo,adaeze.okonkwo@school.test,UNN/2020/001,Computer Science,2024,B.Sc. Computer Science,Second Class Upper,UNIVERSITY
Chinedu Obi,chinedu.obi@school.test,UNN/2020/002,Economics,2024,B.Sc. Economics,Second Class Lower,UNIVERSITY
`;

export function rowsToIssueInputs(csvText: string): {
  rows: IssueInput[];
  errors: string[];
} {
  const table = parseCsv(csvText);
  if (table.length < 2) {
    return { rows: [], errors: ["CSV needs a header row and at least one data row."] };
  }
  const headers = table[0]!.map(normHeader);
  const indexes: Partial<Record<keyof IssueInput | "educationLevel", number>> =
    {};
  headers.forEach((h, i) => {
    const key = HEADER_MAP[h];
    if (key) indexes[key] = i;
  });

  if (indexes.fullName == null) {
    return {
      rows: [],
      errors: ["Missing required column: fullName (or name)."],
    };
  }

  const yearDefault = new Date().getFullYear();
  const rows: IssueInput[] = [];
  const errors: string[] = [];

  for (let r = 1; r < table.length; r++) {
    const line = table[r]!;
    const get = (key: keyof IssueInput | "educationLevel") => {
      const idx = indexes[key];
      return idx == null ? "" : String(line[idx] ?? "").trim();
    };
    const fullName = get("fullName");
    if (!fullName) {
      errors.push(`Row ${r + 1}: empty name — skipped`);
      continue;
    }
    const rawLevel = get("educationLevel").toUpperCase();
    const educationLevel = LEVELS.includes(rawLevel as EducationLevel)
      ? (rawLevel as EducationLevel)
      : "UNIVERSITY";
    const yearRaw = Number(get("graduationYear"));
    const matric =
      get("matricNumber") ||
      `CSV-${Date.now().toString(36)}-${r}`.toUpperCase();

    rows.push({
      fullName,
      email: get("email") || `${matric.toLowerCase()}@bulk.local`,
      matricNumber: matric,
      program: get("program") || "Programme",
      graduationYear: Number.isFinite(yearRaw) && yearRaw > 1900 ? yearRaw : yearDefault,
      title: get("title") || get("program") || "Credential",
      classification: get("classification") || "",
      rail: "EDUCATION",
      educationLevel,
    });
  }

  return { rows, errors };
}
