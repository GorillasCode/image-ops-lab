"use client";

import Image from "next/image";
import type { ImageRow } from "@/lib/types";
import { fileUrl } from "@/lib/api";
import { StatusBadge } from "./StatusBadge";

export function ImageList({ images }: { images: ImageRow[] }) {
  if (!images.length) {
    return (
      <p className="text-sm text-zinc-500">
        No images yet. Upload files while the batch is in draft.
      </p>
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {images.map((img) => (
        <li
          key={img.id}
          className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
        >
          <div className="flex items-center justify-between gap-2 border-b border-zinc-100 px-3 py-2 dark:border-zinc-800">
            <span className="truncate text-sm font-medium text-zinc-900 dark:text-zinc-50">
              {img.filename}
            </span>
            <StatusBadge status={img.status} />
          </div>
          <div className="grid gap-3 p-3 sm:grid-cols-2">
            <figure className="space-y-1">
              <figcaption className="text-xs text-zinc-500">Original</figcaption>
              <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900">
                <Image
                  src={fileUrl(img.originalPath)}
                  alt={img.filename}
                  fill
                  className="object-contain"
                  sizes="(max-width: 768px) 100vw, 50vw"
                  unoptimized
                />
              </div>
            </figure>
            <figure className="space-y-1">
              <figcaption className="text-xs text-zinc-500">Processed</figcaption>
              <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden rounded-lg bg-zinc-100 dark:bg-zinc-900">
                {img.processedPath ? (
                  <Image
                    src={fileUrl(img.processedPath)}
                    alt={`${img.filename} processed`}
                    fill
                    className="object-contain"
                    sizes="(max-width: 768px) 100vw, 50vw"
                    unoptimized
                  />
                ) : (
                  <span className="text-xs text-zinc-500">Not ready</span>
                )}
              </div>
            </figure>
          </div>
        </li>
      ))}
    </ul>
  );
}
