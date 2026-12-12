"use client";

import { useState } from "react";

type Props = {
  label: string;
  kind: "photo" | "wedding" | "product" | "other";
  value: string;
  onChange: (url: string) => void;
  hint?: string;
};

export function MediaUploadField({
  label,
  kind,
  value,
  onChange,
  hint,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("kind", kind);
      const res = await fetch("/api/media/upload", {
        method: "POST",
        body,
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data.url) {
        setError(data?.error || "Upload failed.");
        setBusy(false);
        return;
      }
      onChange(String(data.url));
    } catch {
      setError("Upload failed — check your connection.");
    }
    setBusy(false);
  }

  return (
    <div className="space-y-2">
      <p className="text-[12px] font-bold">{label}</p>
      {hint && <p className="text-[11px] text-gray-500">{hint}</p>}
      <div className="flex flex-col sm:flex-row gap-3 items-start">
        <label className="inline-flex h-11 cursor-pointer items-center rounded-xl border border-outline-variant/60 bg-white px-4 text-[13px] font-semibold hover:bg-gray-50">
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="sr-only"
            disabled={busy}
            onChange={(e) => void onFile(e.target.files?.[0] || null)}
          />
          {busy ? "Uploading…" : "Upload image"}
        </label>
        <input
          type="url"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Or paste https://…"
          className="flex-1 w-full h-11 rounded-xl border border-outline-variant/60 px-3 text-[13px] outline-none focus:border-[#0f766e]"
        />
      </div>
      {value && (
        <div className="mt-1 h-20 w-20 overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value} alt="" className="h-full w-full object-cover" />
        </div>
      )}
      {error && (
        <p className="text-[12px] text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
