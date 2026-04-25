"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { apiBase, apiJson } from "@/lib/api";
import type { BatchDetail } from "@/lib/types";
import { ImageList } from "@/components/image-ops/ImageList";
import { ProgressBar } from "@/components/image-ops/ProgressBar";
import { StatusBadge } from "@/components/image-ops/StatusBadge";
import { UploadArea } from "@/components/image-ops/UploadArea";

export default function BatchDetailPage() {
  const params = useParams();
  const id = params.id as string;
  const [batch, setBatch] = useState<BatchDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    const data = await apiJson<BatchDetail>(`/batches/${id}`);
    setBatch(data);
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await load();
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load batch");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const batchStatus = batch?.status;
  useEffect(() => {
    if (batchStatus !== "processing") return;
    const t = setInterval(() => {
      void load().catch(() => {});
    }, 1500);
    return () => clearInterval(t);
  }, [batchStatus, load]);

  async function onUpload(files: FileList | File[]) {
    const fd = new FormData();
    for (const f of Array.from(files)) {
      fd.append("files", f);
    }
    const res = await fetch(`${apiBase()}/batches/${id}/images`, {
      method: "POST",
      body: fd,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text || "Upload failed");
    }
    await load();
  }

  async function processBatch() {
    setBusy(true);
    setError(null);
    try {
      await apiJson(`/batches/${id}/process`, { method: "POST" });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Process failed");
    } finally {
      setBusy(false);
    }
  }

  if (error && !batch) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <p className="text-sm text-rose-600">{error}</p>
        <Link href="/batches" className="mt-4 inline-block text-sm text-sky-600">
          ← Back to batches
        </Link>
      </div>
    );
  }

  if (!batch) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <p className="text-sm text-zinc-500">Loading…</p>
      </div>
    );
  }

  const latestJob = batch.jobs[0];
  const done = batch.images.filter((i) => i.status === "done").length;
  const progress =
    batch.status === "processing" && latestJob
      ? latestJob.progress
      : batch.status === "completed"
        ? 100
        : 0;

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/batches"
            className="text-sm text-sky-600 hover:underline dark:text-sky-400"
          >
            ← All batches
          </Link>
          <h1 className="mt-2 text-2xl font-semibold text-zinc-900 dark:text-zinc-50">
            {batch.name}
          </h1>
          <p className="text-sm text-zinc-500">
            {batch.images.length} image{batch.images.length === 1 ? "" : "s"} ·{" "}
            {done} processed
          </p>
        </div>
        <StatusBadge status={batch.status} />
      </div>

      {error ? (
        <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
      ) : null}

      <section className="space-y-2 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
            Job progress
          </h2>
          {latestJob ? (
            <StatusBadge status={latestJob.status} />
          ) : (
            <span className="text-xs text-zinc-500">No jobs yet</span>
          )}
        </div>
        <ProgressBar value={progress} />
        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="button"
            onClick={() => void processBatch()}
            disabled={
              busy ||
              batch.status === "processing" ||
              !batch.images.length ||
              batch.status !== "draft"
            }
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50"
          >
            {busy ? "Starting…" : "Process batch"}
          </button>
          <p className="text-xs text-zinc-500">
            Processing is only available in draft with at least one image. MVP
            simulates work with delays and file copies.
          </p>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
          Upload
        </h2>
        <UploadArea
          disabled={batch.status !== "draft"}
          onUpload={onUpload}
        />
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
          Images
        </h2>
        <ImageList images={batch.images} />
      </section>
    </div>
  );
}
