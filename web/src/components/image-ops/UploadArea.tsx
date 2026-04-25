"use client";

import { useCallback, useState } from "react";

const MAX_FILES = 20;

type Props = {
  disabled?: boolean;
  onUpload: (files: FileList | File[]) => Promise<void>;
};

export function UploadArea({ disabled, onUpload }: Props) {
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = useCallback(
    async (list: FileList | File[]) => {
      const files = Array.from(list);
      if (!files.length) return;
      if (files.length > MAX_FILES) {
        setError(`Select at most ${MAX_FILES} files.`);
        return;
      }
      setError(null);
      setBusy(true);
      try {
        await onUpload(list);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Upload failed");
      } finally {
        setBusy(false);
      }
    },
    [onUpload],
  );

  return (
    <div className="space-y-2">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          if (disabled || busy) return;
          void handleFiles(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
          drag
            ? "border-sky-500 bg-sky-50 dark:bg-sky-950/30"
            : "border-zinc-300 bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-900/40"
        } ${disabled || busy ? "pointer-events-none opacity-60" : ""}`}
      >
        <input
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          disabled={disabled || busy}
          onChange={(e) => {
            const f = e.target.files;
            if (f) void handleFiles(f);
            e.target.value = "";
          }}
        />
        <span className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
          {busy ? "Uploading…" : "Drop images here or click to browse"}
        </span>
        <span className="mt-1 text-xs text-zinc-500">
          Up to {MAX_FILES} images per batch (MVP limit)
        </span>
      </label>
      {error ? (
        <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
      ) : null}
    </div>
  );
}
