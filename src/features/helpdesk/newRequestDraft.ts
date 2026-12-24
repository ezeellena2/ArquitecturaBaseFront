import { useSyncExternalStore } from "react";
import { supportContext, type SupportScreen } from "@/shared/lib/supportContext";
import type { HelpdeskRequestType } from "./api/helpdesk";
import { createVideoUploadState, type VideoUploadState } from "./videoUpload";

/// What an entry point («Mis pedidos» or «Reportar el problema», JT38 / SO60-A) passes in `location.state` when opening `/soporte/nuevo`.
export interface NewRequestNavigationState {
  readonly returnTo?: string;
  readonly type?: HelpdeskRequestType;
  readonly screen?: SupportScreen;
  readonly lastTraceId?: string | null;
  /// Whose error it is («Reportar el problema»). The browser keeps the state of an address, also after signing out: for
  /// another account it does not count (AB-406).
  readonly userId?: string;
}

export interface NewRequestVideo {
  readonly file: File;
  readonly name: string;
  readonly durationSeconds?: number;
  readonly upload: VideoUploadState;
}

export interface NewRequestDraft {
  readonly userId: string | null;
  readonly initialized: boolean;
  readonly type: HelpdeskRequestType;
  readonly title: string;
  readonly description: string;
  readonly files: readonly File[];
  readonly video: NewRequestVideo | null;
  readonly returnTo: string;
  readonly screen: SupportScreen | null;
  readonly lastTraceId: string | null;
}

const emptyDraft: NewRequestDraft = {
  userId: null,
  initialized: false,
  type: "problem",
  title: "",
  description: "",
  files: [],
  video: null,
  returnTo: "/soporte",
  screen: null,
  lastTraceId: null,
};

let draft: NewRequestDraft = emptyDraft;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function validReturnPath(candidate: unknown): string | undefined {
  return typeof candidate === "string" && candidate.startsWith("/") && !candidate.startsWith("//") && !candidate.startsWith("/soporte/nuevo")
    ? candidate
    : undefined;
}

/// Initializes or resumes the in-memory draft when `/soporte/nuevo` mounts (SO30-B). Leaving to another screen of the app keeps
/// what was loaded; reloading the page, cancelling or sending clears it.
export function openNewRequestDraft(userId: string | null, state: NewRequestNavigationState | null): void {
  const navigation = state?.userId === undefined || state.userId === userId ? state : null;
  const base = userId !== null && draft.userId !== null && draft.userId !== userId ? emptyDraft : draft;
  const context = supportContext();
  const returnTo = validReturnPath(navigation?.returnTo) ?? base.returnTo;
  const hasReportSeed = Boolean(navigation && (navigation.screen !== undefined || navigation.lastTraceId !== undefined || navigation.type !== undefined));

  let next: NewRequestDraft;
  if (hasReportSeed && navigation) {
    // «Reportar el problema» over a half-written draft keeps it as it is, its type too, and only adds the code and the screen of
    // the error, so nothing written is lost (AB-262); without one, «Problema» with the title and the text empty (SO60-A).
    const written = Boolean(base.title.trim() || base.description.trim() || base.files.length || base.video);
    next = {
      ...base,
      userId: userId ?? base.userId,
      initialized: true,
      type: written ? base.type : navigation.type ?? base.type,
      returnTo,
      screen: navigation.screen ?? context.screen,
      lastTraceId: navigation.lastTraceId !== undefined ? navigation.lastTraceId : context.lastTraceId,
    };
  } else if (!base.initialized) {
    next = {
      ...base,
      userId,
      initialized: true,
      returnTo,
      screen: context.screen,
      lastTraceId: context.lastTraceId,
    };
  } else {
    const promotedScreen = (base.screen === null || base.screen.path === "/soporte") && context.screen && context.screen.path !== "/soporte"
      ? context.screen
      : base.screen;
    next = {
      ...base,
      userId: userId ?? base.userId,
      returnTo,
      screen: promotedScreen,
      lastTraceId: context.lastTraceId ?? base.lastTraceId,
    };
  }

  if (
    next.userId === draft.userId
    && next.initialized === draft.initialized
    && next.type === draft.type
    && next.returnTo === draft.returnTo
    && next.screen?.name === draft.screen?.name
    && next.screen?.path === draft.screen?.path
    && next.lastTraceId === draft.lastTraceId
  ) {
    return;
  }
  draft = next;
  emit();
}

export function updateNewRequestDraft(patch: Partial<Pick<NewRequestDraft, "type" | "title" | "description" | "files" | "video">>): void {
  draft = { ...draft, initialized: true, ...patch };
  emit();
}

export function resetNewRequestVideoUpload(): void {
  if (!draft.video) return;
  draft = { ...draft, video: { ...draft.video, upload: createVideoUploadState() } };
  emit();
}

export function resetNewRequestDraft(): void {
  if (draft === emptyDraft) return;
  draft = emptyDraft;
  emit();
}

export function useNewRequestDraft(): NewRequestDraft {
  return useSyncExternalStore(
    listener => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => draft,
  );
}
