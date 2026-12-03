import { useSyncExternalStore } from "react";

export type ScreenRecordingStopReason = "manual" | "ended" | "duration" | "size";

export interface ScreenRecordingResult {
  readonly file: File;
  readonly durationSeconds: number;
  readonly reason: ScreenRecordingStopReason;
  readonly maxSeconds: number;
  readonly maxBytes: number;
}

export interface ActiveScreenRecording {
  readonly elapsedSeconds: number;
  readonly maxSeconds: number;
  readonly stop: () => void;
}

export interface ScreenRecordingSnapshot {
  readonly active: ActiveScreenRecording | null;
  readonly pendingNavigation: string | null;
}

const emptySnapshot: ScreenRecordingSnapshot = {
  active: null,
  pendingNavigation: null,
};

let snapshot: ScreenRecordingSnapshot = emptySnapshot;
let stopCurrentCleanup: (() => void) | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function canRecordScreen(): boolean {
  return typeof navigator !== "undefined"
    && typeof navigator.mediaDevices?.getDisplayMedia === "function"
    && typeof globalThis.MediaRecorder === "function";
}

function chooseMimeType(): { mimeType: string | undefined; type: "video/mp4" | "video/webm"; extension: "mp4" | "webm" } {
  const candidates: readonly { mimeType: string; type: "video/mp4" | "video/webm"; extension: "mp4" | "webm" }[] = [
    { mimeType: "video/mp4;codecs=avc1", type: "video/mp4", extension: "mp4" },
    { mimeType: "video/mp4", type: "video/mp4", extension: "mp4" },
    { mimeType: "video/webm;codecs=vp9", type: "video/webm", extension: "webm" },
    { mimeType: "video/webm;codecs=vp8", type: "video/webm", extension: "webm" },
    { mimeType: "video/webm", type: "video/webm", extension: "webm" },
  ];
  if (typeof MediaRecorder.isTypeSupported === "function") {
    for (const candidate of candidates) {
      if (MediaRecorder.isTypeSupported(candidate.mimeType)) return candidate;
    }
  }
  return { mimeType: undefined, type: "video/webm", extension: "webm" };
}

export async function startScreenRecording({
  maxSeconds,
  maxBytes,
  returnPath,
  onComplete,
}: {
  maxSeconds: number;
  maxBytes: number;
  returnPath: string;
  onComplete: (result: ScreenRecordingResult) => void;
}): Promise<boolean> {
  if (!canRecordScreen() || snapshot.active !== null) return false;

  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: false,
      preferCurrentTab: true,
      selfBrowserSurface: "include",
    } as DisplayMediaStreamOptions & { preferCurrentTab?: boolean; selfBrowserSurface?: string });
  } catch {
    return false;
  }

  const chosen = chooseMimeType();
  let recorder: MediaRecorder;
  try {
    recorder = chosen.mimeType ? new MediaRecorder(stream, { mimeType: chosen.mimeType }) : new MediaRecorder(stream);
  } catch {
    for (const track of stream.getTracks()) track.stop();
    return false;
  }

  const chunks: Blob[] = [];
  const startedAtMs = Date.now();
  let accumulatedBytes = 0;
  let elapsedSeconds = 0;
  let reason: ScreenRecordingStopReason = "manual";
  let finished = false;

  const stopWith = (nextReason: ScreenRecordingStopReason) => {
    if (finished) return;
    reason = nextReason;
    if (recorder.state !== "inactive") {
      try {
        recorder.stop();
        return;
      } catch {
        // Fall through to finalize if the recorder already stopped.
      }
    }
    finalize();
  };

  const timer = setInterval(() => {
    elapsedSeconds = Math.min(maxSeconds, Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)));
    if (snapshot.active) {
      snapshot = {
        ...snapshot,
        active: { ...snapshot.active, elapsedSeconds },
      };
      emit();
    }
    if (elapsedSeconds >= maxSeconds) {
      stopWith("duration");
    }
  }, 1000);

  const onTrackEnded = () => stopWith("ended");
  for (const track of stream.getVideoTracks()) {
    track.addEventListener("ended", onTrackEnded);
  }

  function releaseResources() {
    clearInterval(timer);
    for (const track of stream.getVideoTracks()) {
      track.removeEventListener("ended", onTrackEnded);
    }
    for (const track of stream.getTracks()) {
      track.stop();
    }
    stopCurrentCleanup = null;
  }

  function finalize() {
    if (finished) return;
    finished = true;
    releaseResources();
    const actualMime = recorder.mimeType?.startsWith("video/mp4") ? "video/mp4" : chosen.type;
    const extension = actualMime === "video/mp4" ? "mp4" : "webm";
    const file = new File(chunks, `grabacion-pantalla.${extension}`, { type: actualMime });
    const recordedSeconds = Math.max(0, elapsedSeconds);
    snapshot = { active: null, pendingNavigation: returnPath };
    onComplete({
      file,
      durationSeconds: recordedSeconds,
      reason,
      maxSeconds,
      maxBytes,
    });
    emit();
  }

  recorder.ondataavailable = event => {
    const data = event.data;
    if (!data || data.size <= 0 || finished) return;
    if (accumulatedBytes + data.size >= maxBytes) {
      if (accumulatedBytes + data.size <= maxBytes) {
        chunks.push(data);
        accumulatedBytes += data.size;
      } else if (chunks.length === 0) {
        chunks.push(data.slice(0, maxBytes, data.type));
        accumulatedBytes = maxBytes;
      }
      stopWith("size");
      return;
    }
    chunks.push(data);
    accumulatedBytes += data.size;
  };

  recorder.onstop = finalize;

  stopCurrentCleanup = () => {
    if (finished) return;
    finished = true;
    releaseResources();
    if (recorder.state !== "inactive") {
      try { recorder.stop(); } catch { /* ignore */ }
    }
  };

  snapshot = {
    active: {
      elapsedSeconds: 0,
      maxSeconds,
      stop: () => stopWith("manual"),
    },
    pendingNavigation: null,
  };
  recorder.start(1000);
  emit();
  return true;
}

export function consumeScreenRecordingNavigation(): void {
  if (snapshot.pendingNavigation === null) return;
  snapshot = { ...snapshot, pendingNavigation: null };
  emit();
}

export function resetScreenRecording(): void {
  stopCurrentCleanup?.();
  stopCurrentCleanup = null;
  if (snapshot === emptySnapshot) return;
  snapshot = emptySnapshot;
  emit();
}

/// Test-only helper for visual scenes of SO31-A to display a deterministic clock on the global recording bar.
export function setScreenRecordingPreview(active: ActiveScreenRecording | null): void {
  snapshot = active ? { active, pendingNavigation: null } : emptySnapshot;
  emit();
}

export function useScreenRecording(): ScreenRecordingSnapshot {
  return useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot,
  );
}
