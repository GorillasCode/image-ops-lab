"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiJson } from "@/lib/api";
import type { BatchSummary } from "@/lib/types";
import { ProgressBar } from "@/components/image-ops/ProgressBar";
import { StatusBadge } from "@/components/image-ops/StatusBadge";

function counts(images: { status: string }[]) {
  const total = images.length;
  const processed = images.filter((i) => i.status === "done").length;
  return { total, processed };
}

export default function BatchesPage() {
  const [batches, setBatches] = useState<BatchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    const data = await apiJson<BatchSummary[]>("/batches");
    setBatches(data);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await load();
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load batches");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  useEffect(() => {
    const tick = setInterval(() => {
      void load().catch(() => {});
    }, 2500);
    return () => clearInterval(tick);
  }, [load]);

  async function createBatch(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    setError(null);
    try {
      await apiJson("/batches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim() }),
      });
      setName("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10">
      <header className="space-y-2">
        <p className="text-sm font-medium uppercase tracking-wide text-sky-600 dark:text-sky-400">
          ImageOps Lab
        </p>
        <h1 className="text-3xl font-semibold text-zinc-900 dark:text-zinc-50">
          Batches
        </h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Create a batch, upload images, then process to simulate an async
          enhancement pipeline.
        </p>
      </header>

      <form
        onSubmit={createBatch}
        className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950 sm:flex-row sm:items-end"
      >
        <div className="flex-1 space-y-1">
          <label htmlFor="batch-name" className="text-xs text-zinc-500">
            New batch name
          </label>
          <input
            id="batch-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Product shots — April"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 outline-none ring-sky-500 focus:ring-2 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-50"
          />
        </div>
        <button
          type="submit"
          disabled={creating || !name.trim()}
          className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50"
        >
          {creating ? "Creating…" : "Create batch"}
        </button>
      </form>

      {error ? (
        <p className="text-sm text-rose-600 dark:text-rose-400">{error}</p>
      ) : null}

      {loading ? (
        <p className="text-sm text-zinc-500">Loading…</p>
      ) : (
        <ul className="space-y-3">
          {batches.map((b) => {
            const { total, processed } = counts(b.images);
            const latest = b.jobs[0];
            const progress =
              b.status === "processing" && latest
                ? latest.progress
                : b.status === "completed"
                  ? 100
                  : 0;
            return (
              <li key={b.id}>
                <Link
                  href={`/batches/${b.id}`}
                  className="block rounded-xl border border-zinc-200 bg-white p-4 transition hover:border-sky-300 dark:border-zinc-800 dark:bg-zinc-950 dark:hover:border-sky-700"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-medium text-zinc-900 dark:text-zinc-50">
                        {b.name}
                      </h2>
                      <p className="text-xs text-zinc-500">
                        {total} image{total === 1 ? "" : "s"} · {processed}{" "}
                        done
                      </p>
                    </div>
                    <StatusBadge status={b.status} />
                  </div>
                  <div className="mt-3 space-y-1">
                    <div className="flex justify-between text-xs text-zinc-500">
                      <span>Progress</span>
                      <span>{progress}%</span>
                    </div>
                    <ProgressBar value={progress} />
                  </div>
                </Link>
              </li>
            );
          })}
          {!batches.length ? (
            <li className="text-sm text-zinc-500">No batches yet.</li>
          ) : null}
        </ul>
      )}
    </div>
  );
}
