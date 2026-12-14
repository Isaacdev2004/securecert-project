"use client";

import { FormEvent, useState } from "react";
import { Icon } from "@/components/marketing/Icon";
import {
  CSV_TEMPLATE,
  rowsToIssueInputs,
} from "@/lib/institution/csv-bulk";
import { useInstitutionStore } from "@/lib/institution/store";
import type { IssueInput } from "@/lib/institution/types";
import { PageFrame, Toast, formatWhen } from "./ui";

export function BulkView() {
  const { ready, state, enqueueBulkJob, runBulkJob } = useInstitutionStore();
  const [toast, setToast] = useState<string | null>(null);
  const [name, setName] = useState("Graduating cohort CSV");
  const [parsed, setParsed] = useState<IssueInput[]>([]);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [fileLabel, setFileLabel] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function onFile(file: File | null) {
    if (!file) return;
    setFileLabel(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const { rows, errors } = rowsToIssueInputs(text);
      setParsed(rows);
      setParseErrors(errors);
      if (rows.length) {
        setToast(`Parsed ${rows.length} student row${rows.length === 1 ? "" : "s"}`);
      } else {
        setToast(errors[0] || "No rows parsed");
      }
    };
    reader.readAsText(file);
  }

  function downloadTemplate() {
    const blob = new Blob([CSV_TEMPLATE], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "legitscan-bulk-issue-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function onQueue(e: FormEvent) {
    e.preventDefault();
    if (!parsed.length) {
      setToast("Upload a CSV with student rows first");
      return;
    }
    setBusy(true);
    const id = enqueueBulkJob(name, parsed.length, parsed);
    setToast(`Issuing ${parsed.length} credentials…`);
    try {
      await runBulkJob(id);
      setToast(
        "Bulk finished — open Credentials to print / scan each QR seal",
      );
      setParsed([]);
      setFileLabel(null);
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return (
      <PageFrame>
        <p className="py-20 text-center text-on-surface-variant">Loading…</p>
      </PageFrame>
    );
  }

  return (
    <PageFrame>
      <div>
        <h1 className="text-[28px] font-bold tracking-tight">Bulk issue</h1>
        <p className="text-[14px] text-on-surface-variant mt-1 max-w-2xl">
          Upload a CSV/Excel-exported sheet of students. Each row is sealed on
          the ledger with its own DID and verification QR (up to 100 per run).
          Place the seal on each certificate from Credentials or your SIS print
          flow.
        </p>
      </div>

      <div className="rounded-xl border border-teal-100 bg-[#f0fdfa] p-4 text-[13px] text-[#0f766e] space-y-1">
        <p className="font-bold">School portal / Excel path</p>
        <p>
          Export from your SIS → upload here → each student gets a unique sealed
          credential. Or call{" "}
          <code className="text-[12px]">POST /api/credentials/issue</code> per
          row from your portal (see{" "}
          <a href="/developers/sandbox" className="underline font-semibold">
            integration sandbox
          </a>
          ).
        </p>
      </div>

      <form
        onSubmit={onQueue}
        className="rounded-xl bg-white border border-outline-variant/30 p-5 shadow-sm space-y-4 max-w-3xl"
      >
        <label className="block">
          <span className="text-[12px] font-bold">Job name</span>
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full h-11 rounded-xl border border-outline-variant/60 px-3 outline-none focus:border-[#0f766e]"
          />
        </label>

        <div className="flex flex-wrap gap-3 items-center">
          <label className="inline-flex items-center gap-2 h-11 px-4 rounded-xl border border-dashed border-[#0f766e]/40 bg-[#f0fdfa] cursor-pointer text-[13px] font-semibold text-[#0f766e]">
            <Icon name="upload_file" size={18} />
            {fileLabel || "Upload CSV"}
            <input
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => onFile(e.target.files?.[0] || null)}
            />
          </label>
          <button
            type="button"
            onClick={downloadTemplate}
            className="h-11 px-4 rounded-xl border border-outline-variant/60 text-[13px] font-semibold"
          >
            Download CSV template
          </button>
          <span className="text-[12px] text-on-surface-variant">
            {parsed.length
              ? `${parsed.length} row${parsed.length === 1 ? "" : "s"} ready`
              : "Columns: fullName, email, matricNumber, program, graduationYear, title, classification, educationLevel"}
          </span>
        </div>

        {parseErrors.length > 0 && (
          <ul className="text-[12px] text-amber-800 space-y-0.5">
            {parseErrors.slice(0, 5).map((err) => (
              <li key={err}>{err}</li>
            ))}
          </ul>
        )}

        {parsed.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-outline-variant/30 max-h-48">
            <table className="w-full text-left text-[12px]">
              <thead className="bg-surface-container-low/80 sticky top-0">
                <tr>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Matric</th>
                  <th className="px-3 py-2">Title</th>
                  <th className="px-3 py-2">Level</th>
                </tr>
              </thead>
              <tbody>
                {parsed.slice(0, 8).map((r) => (
                  <tr
                    key={r.matricNumber}
                    className="border-t border-outline-variant/20"
                  >
                    <td className="px-3 py-1.5">{r.fullName}</td>
                    <td className="px-3 py-1.5 font-mono">{r.matricNumber}</td>
                    <td className="px-3 py-1.5">{r.title}</td>
                    <td className="px-3 py-1.5">{r.educationLevel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {parsed.length > 8 && (
              <p className="px-3 py-2 text-[11px] text-on-surface-variant">
                …and {parsed.length - 8} more
              </p>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={busy || !parsed.length}
          className="h-11 px-4 rounded-xl bg-[#0f766e] text-white text-[14px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
        >
          <Icon name="play_arrow" size={18} filled />
          {busy ? "Sealing…" : "Issue all from CSV"}
        </button>
      </form>

      <div className="rounded-xl bg-white border border-outline-variant/30 shadow-sm overflow-hidden">
        <table className="w-full text-left text-[13px]">
          <thead className="bg-surface-container-low/80 text-[11px] uppercase tracking-wide text-secondary">
            <tr>
              <th className="px-5 py-3 font-bold">Job</th>
              <th className="px-3 py-3 font-bold">Rows</th>
              <th className="px-3 py-3 font-bold">Result</th>
              <th className="px-3 py-3 font-bold">Status</th>
              <th className="px-5 py-3 font-bold">Created</th>
            </tr>
          </thead>
          <tbody>
            {state.bulkJobs.map((j) => (
              <tr
                key={j.id}
                className="border-t border-outline-variant/20 hover:bg-surface-container-low/40"
              >
                <td className="px-5 py-3 font-semibold">{j.name}</td>
                <td className="px-3 py-3 tabular-nums">{j.rowCount}</td>
                <td className="px-3 py-3 tabular-nums text-on-surface-variant">
                  {j.status === "COMPLETED" || j.status === "FAILED"
                    ? `${j.successCount} ok · ${j.failCount} fail`
                    : "—"}
                </td>
                <td className="px-3 py-3">
                  <span
                    className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold uppercase ${
                      j.status === "COMPLETED"
                        ? "bg-emerald-50 text-emerald-800"
                        : j.status === "RUNNING"
                          ? "bg-amber-50 text-amber-800"
                          : j.status === "FAILED"
                            ? "bg-red-50 text-red-700"
                            : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    {j.status}
                  </span>
                </td>
                <td className="px-5 py-3 text-on-surface-variant whitespace-nowrap">
                  {formatWhen(j.createdAt)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Toast message={toast} onClose={() => setToast(null)} />
    </PageFrame>
  );
}
