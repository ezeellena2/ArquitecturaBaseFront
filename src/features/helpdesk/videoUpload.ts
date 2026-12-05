import { ApiError } from "@/shared/api/ApiError";
import { requestHelpdeskVideoUpload, type HelpdeskVideoUpload } from "./api/helpdesk";

/// Block size for direct Azure Blob Storage upload (`Put Block` + `Put Block List`, JT34 / AB-239).
export const videoChunkBytes = 4 * 1024 * 1024;

const minGrantRemainingMs = 60_000;
const maxAttemptsPerStep = 3;

export interface VideoUploadState {
  grant: HelpdeskVideoUpload | null;
  uploadedBlocks: Set<number>;
  committedKey: string | null;
}

export function createVideoUploadState(): VideoUploadState {
  return {
    grant: null,
    uploadedBlocks: new Set<number>(),
    committedKey: null,
  };
}

export class VideoUploadError extends Error {
  constructor(message = "Video upload failed", options?: ErrorOptions) {
    super(message, options);
    this.name = "VideoUploadError";
  }
}

export interface UploadHelpdeskVideoOptions {
  requestGrant?: () => Promise<HelpdeskVideoUpload>;
  fetchFn?: typeof fetch;
  onProgress?: (share: number) => void;
  retryDelayMs?: number;
}

function blockId(index: number): string {
  return btoa(String(index).padStart(6, "0"));
}

function isRetryableStatus(status: number): boolean {
  return status === 408 || status === 429 || status >= 500;
}

function delay(ms: number): Promise<void> {
  return ms <= 0 ? Promise.resolve() : new Promise(resolve => setTimeout(resolve, ms));
}

function readChunkBytes(chunk: Blob): Promise<ArrayBuffer> {
  if (typeof chunk.arrayBuffer === "function") return chunk.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error("Could not read video chunk"));
    reader.readAsArrayBuffer(chunk);
  });
}

/// `done` names the answers that also mean the step is already done, besides a 2xx.
async function putWithRetry(
  fetchFn: typeof fetch,
  url: string,
  init: RequestInit,
  retryDelayMs: number,
  done: (status: number) => boolean = () => false,
): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttemptsPerStep; attempt++) {
    if (attempt > 0) await delay(retryDelayMs * attempt);
    try {
      const response = await fetchFn(url, init);
      if (response.ok || done(response.status)) return;
      if (!isRetryableStatus(response.status)) {
        throw new VideoUploadError(`Storage answered ${response.status}`);
      }
      lastError = new VideoUploadError(`Storage answered ${response.status}`);
    } catch (error) {
      if (error instanceof VideoUploadError && !error.message.match(/answered (408|429|5\d\d)$/)) {
        throw error;
      }
      lastError = error;
    }
  }
  throw lastError instanceof VideoUploadError ? lastError : new VideoUploadError("Video upload failed", { cause: lastError });
}

function isGrantFresh(grant: HelpdeskVideoUpload | null): grant is HelpdeskVideoUpload {
  if (!grant) return false;
  const expiresMs = Date.parse(grant.expiresAtUtc);
  return Number.isFinite(expiresMs) && expiresMs - Date.now() > minGrantRemainingMs;
}

function inferredVideoContentType(file: File): string {
  if (file.type === "video/mp4" || file.type === "video/quicktime" || file.type === "video/webm") {
    return file.type;
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".mov")) return "video/quicktime";
  if (lower.endsWith(".webm")) return "video/webm";
  return "video/mp4";
}

/// Uploads `file` directly to Storage in 4 MiB blocks (`Put Block` + `Put Block List`), retrying transient failures on each
/// step and keeping completed blocks in `state` so a subsequent send resumes from where it left off (SO30-B / JT34).
export async function uploadHelpdeskVideo(
  file: File,
  state: VideoUploadState,
  options: UploadHelpdeskVideoOptions = {},
): Promise<string> {
  const {
    requestGrant = requestHelpdeskVideoUpload,
    fetchFn = fetch,
    onProgress,
    retryDelayMs = 200,
  } = options;

  if (state.committedKey && isGrantFresh(state.grant)) {
    onProgress?.(1);
    return state.committedKey;
  }

  if (!isGrantFresh(state.grant)) {
    state.committedKey = null;
    state.uploadedBlocks.clear();
    try {
      state.grant = await requestGrant();
    } catch (error) {
      // Preserve 401/403/429 from the API so session, permission and rate-limit rules run unchanged.
      if (error instanceof ApiError && (error.status === 401 || error.status === 403 || error.status === 429)) {
        throw error;
      }
      throw new VideoUploadError("Could not obtain video upload grant", { cause: error });
    }
  }

  const grant = state.grant!;
  const totalBytes = Math.max(1, file.size);
  const blockCount = Math.max(1, Math.ceil(file.size / videoChunkBytes));
  const separator = grant.uploadUrl.includes("?") ? "&" : "?";

  const blockSize = (index: number) => {
    const start = index * videoChunkBytes;
    const end = Math.min(file.size, start + videoChunkBytes);
    return Math.max(0, end - start);
  };

  let sentBytes = 0;
  for (const doneIndex of state.uploadedBlocks) {
    if (doneIndex >= 0 && doneIndex < blockCount) sentBytes += blockSize(doneIndex);
  }
  onProgress?.(Math.min(0.99, sentBytes / totalBytes));

  const ids: string[] = [];
  for (let index = 0; index < blockCount; index++) {
    const id = blockId(index);
    ids.push(id);
    if (state.uploadedBlocks.has(index)) continue;

    const start = index * videoChunkBytes;
    const end = Math.min(file.size, start + videoChunkBytes);
    const chunk = file.slice(start, end);
    const bytes = new Uint8Array(await readChunkBytes(chunk));
    await putWithRetry(
      fetchFn,
      `${grant.uploadUrl}${separator}comp=block&blockid=${encodeURIComponent(id)}`,
      { method: "PUT", body: bytes },
      retryDelayMs,
    );
    state.uploadedBlocks.add(index);
    sentBytes += bytes.byteLength;
    onProgress?.(Math.min(0.99, sentBytes / totalBytes));
  }

  const xml = `<?xml version="1.0" encoding="utf-8"?><BlockList>${ids.map(id => `<Latest>${id}</Latest>`).join("")}</BlockList>`;
  // `If-None-Match: *` stops any commit after the first one with a 409 or a 412. The key is only this grant's, so that answer means
  // an earlier commit landed and its answer was lost (in this send or in the one before): it counts as done, and the creation of
  // the request checks the video (`Helpdesk.Request.VideoMissing`, its size and its type).
  await putWithRetry(
    fetchFn,
    `${grant.uploadUrl}${separator}comp=blocklist`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "x-ms-blob-content-type": inferredVideoContentType(file),
        "If-None-Match": "*",
      },
      body: xml,
    },
    retryDelayMs,
    status => status === 409 || status === 412,
  );

  state.committedKey = grant.key;
  onProgress?.(1);
  return grant.key;
}
