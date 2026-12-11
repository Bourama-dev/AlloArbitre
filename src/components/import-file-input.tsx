"use client";

import { useRef, useState } from "react";

const MAX_BYTES = 10 * 1024 * 1024;

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} Ko` : `${(bytes / 1024 / 1024).toFixed(1)} Mo`;
}

/** Sélecteur de fichier .xlsx avec zone de dépôt, nom/taille du fichier et contrôle du format avant l'envoi. */
export function ImportFileInput() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  function pick(next: File | null) {
    setError(null);
    if (!next) {
      setFile(null);
      return;
    }
    if (!next.name.toLowerCase().endsWith(".xlsx")) {
      setError("Le fichier doit être au format Excel .xlsx.");
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    if (next.size > MAX_BYTES) {
      setError(`Fichier trop volumineux (${formatSize(next.size)}, maximum ${formatSize(MAX_BYTES)}).`);
      setFile(null);
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setFile(next);
  }

  return (
    <div className="space-y-2">
      <label
        htmlFor="import-file"
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const dropped = e.dataTransfer.files?.[0] ?? null;
          if (dropped && inputRef.current) {
            const transfer = new DataTransfer();
            transfer.items.add(dropped);
            inputRef.current.files = transfer.files;
          }
          pick(dropped);
        }}
        className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed px-4 py-8 text-center cursor-pointer transition-colors ${
          dragging ? "border-[var(--brand)] bg-[var(--brand-tint)]" : "border-[var(--border)] hover:bg-[var(--neutral-bg)]"
        }`}
      >
        <span className="text-2xl" aria-hidden>
          📄
        </span>
        {file ? (
          <>
            <span className="text-sm font-semibold break-all">{file.name}</span>
            <span className="text-xs text-[var(--muted)]">{formatSize(file.size)} · cliquez pour changer de fichier</span>
          </>
        ) : (
          <>
            <span className="text-sm font-semibold">Choisir un fichier ou le déposer ici</span>
            <span className="text-xs text-[var(--muted)]">Format .xlsx, 10 Mo maximum</span>
          </>
        )}
      </label>
      <input
        ref={inputRef}
        id="import-file"
        type="file"
        name="file"
        accept=".xlsx"
        required
        className="sr-only"
        onChange={(e) => pick(e.target.files?.[0] ?? null)}
      />
      {error && (
        <p role="alert" className="text-sm text-[var(--danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
