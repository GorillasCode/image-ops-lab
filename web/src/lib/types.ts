export type BatchStatus = "draft" | "processing" | "completed";
export type ImageStatus = "pending" | "processing" | "done" | "failed";
export type JobStatus = "pending" | "running" | "completed";

export type ImageRow = {
  id: string;
  batchId: string;
  filename: string;
  size: number;
  originalPath: string;
  processedPath: string | null;
  status: ImageStatus;
  metadata: unknown;
  createdAt: string;
  updatedAt: string;
};

export type JobRow = {
  id: string;
  batchId: string;
  status: JobStatus;
  progress: number;
  startedAt: string | null;
  completedAt: string | null;
  errorLog: string | null;
  createdAt: string;
  updatedAt: string;
};

export type BatchSummary = {
  id: string;
  name: string;
  status: BatchStatus;
  createdAt: string;
  updatedAt: string;
  _count: { images: number };
  images: { status: ImageStatus }[];
  jobs: JobRow[];
};

export type BatchDetail = {
  id: string;
  name: string;
  status: BatchStatus;
  createdAt: string;
  updatedAt: string;
  images: ImageRow[];
  jobs: JobRow[];
};
