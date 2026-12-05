import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { useRereadAfterForbidden } from "@/auth/useRereadAfterForbidden";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback, operationalErrorMessage } from "@/shared/api/errorFeedback";
import { useBreadcrumbLeaf } from "@/shared/hooks/useBreadcrumbLeaf";
import { useCountdown } from "@/shared/hooks/useCountdown";
import { useFileChoice, type RejectedFile } from "@/shared/hooks/useFileChoice";
import { useMediaQuery } from "@/shared/hooks/useMediaQuery";
import { useSettledValue } from "@/shared/hooks/useSettledValue";
import { useWaitText } from "@/shared/hooks/useWaitText";
import i18nInstance from "@/shared/i18n";
import { formatNumber, formatPercent } from "@/shared/lib/numberFormat";
import { canRecordScreen, startScreenRecording, useScreenRecording } from "@/shared/lib/screenRecording";
import { Button } from "@/shared/ui/button";
import { DataList } from "@/shared/ui/DataList";
import { DataTable } from "@/shared/ui/DataTable";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { EmptyState } from "@/shared/ui/EmptyState";
import { AttachButton, FileProblems, ImageThumbnails, VideoThumbnail } from "@/shared/ui/FileChoice";
import { ForbiddenPage } from "@/shared/ui/ForbiddenPage";
import { FormField } from "@/shared/ui/FormField";
import { FormSkeleton } from "@/shared/ui/FormSkeleton";
import { RecordDotIcon } from "@/shared/ui/icons";
import { Input } from "@/shared/ui/input";
import { notify } from "@/shared/ui/notifications";
import { Page } from "@/shared/ui/Page";
import { Picker } from "@/shared/ui/Picker";
import { Spinner } from "@/shared/ui/Spinner";
import { Surface } from "@/shared/ui/Surface";
import { Textarea } from "@/shared/ui/textarea";
import {
  createHelpdeskRequest, fetchHelpdeskLimits, fetchSimilarHelpdeskRequests, helpdeskLimitsQueryKey, helpdeskRequestListsQueryKey,
  helpdeskSimilarMinTitleLength, helpdeskSimilarQueryKey, type HelpdeskLimits,
} from "../api/helpdesk";
import { similarRequestColumns } from "../columns";
import {
  openNewRequestDraft, resetNewRequestDraft, resetNewRequestVideoUpload, updateNewRequestDraft, useNewRequestDraft,
  type NewRequestNavigationState,
} from "../newRequestDraft";
import { createVideoUploadState, uploadHelpdeskVideo, VideoUploadError } from "../videoUpload";

type Problems = { title?: string; description?: string };

/// The fields of the page where a 400 of the server goes; anything else goes to the notice.
const visibleFields = ["type", "title", "description", "files", "videoKey"];
/// One notice for what happened with a send; a new one takes its place.
const feedbackId = "helpdesk:new-request";

function isAcceptedVideo(file: File, acceptedTypes: readonly string[]): boolean {
  if (acceptedTypes.includes(file.type)) return true;
  if (!file.type) return /\.(mp4|mov|webm)$/i.test(file.name);
  return false;
}

/**
 * «Nuevo pedido al soporte» (`/soporte/nuevo`, SO30-B and SO34): its own screen with «Inicio / Soporte / Nuevo pedido» in the
 * breadcrumbs, Cancelar and Enviar in the band (at the foot on the phone), and one `Surface` per zone («El pedido», «Capturas»,
 * «Video» and «Lo que le llega al soporte»). What is loaded stays in memory when moving to another screen of the app and is cleared
 * on reload, Cancelar or Enviar.
 */
export function NewRequestPage() {
  const { t } = useTranslation(["helpdesk", "common"]);
  const location = useLocation();
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const draft = useNewRequestDraft();
  useBreadcrumbLeaf(t("newRequest"));

  const navigationState = (location.state as NewRequestNavigationState | null) ?? null;
  useEffect(() => {
    openNewRequestDraft(user?.id ?? null, navigationState);
  }, [user?.id, navigationState]);

  const limits = useQuery({ queryKey: helpdeskLimitsQueryKey, queryFn: ({ signal }) => fetchHelpdeskLimits(signal) });
  if (limits.error instanceof ApiError && limits.error.status === 403) return <ForbiddenPage title={t("title")} />;

  const cancel = () => {
    const target = draft.returnTo;
    resetNewRequestDraft();
    void navigate(target);
  };

  if (!limits.data) {
    return (
      <Page title={t("dialog.title")} actions={limits.isError ? <Button type="button" variant="outline" onClick={cancel}>{t("common:actions.cancel")}</Button> : undefined}>
        {limits.isError
          ? <Surface padded>
            <EmptyState embedded title={t("dialog.limitsFailed")}
              action={<Button type="button" variant="outline" onClick={() => void limits.refetch()}>{t("common:actions.retry")}</Button>} />
          </Surface>
          : <FormSkeleton zones={[{ fields: 3, stacked: true }, { rows: 1 }, { rows: 1 }, { rows: 2 }]} />}
      </Page>
    );
  }

  return <NewRequestForm limits={limits.data} onCancel={cancel} />;
}

function NewRequestForm({ limits, onCancel }: { limits: HelpdeskLimits; onCancel: () => void }) {
  const { t, i18n } = useTranslation(["helpdesk", "common"]);
  const { data: user } = useCurrentUser();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const phone = useMediaQuery("(width < 640px)");
  const draft = useNewRequestDraft();
  const screen = draft.screen ?? { name: t("title"), path: "/soporte" };

  // It checks on sending; after the first try, while it is corrected.
  const [checked, setChecked] = useState(false);
  const formId = useId();
  const ids = { type: useId(), title: useId(), description: useId(), attachVideo: useId() };
  const videoPickerRef = useRef<HTMLInputElement>(null);
  const focusAttachOnClearedRef = useRef(false);
  const [videoProblem, setVideoProblem] = useState<string | null>(null);
  const [uploadingProgress, setUploadingProgress] = useState<number | null>(null);
  // What the server said of the last send: its errors in their fields, its wait and its lack of permission (SO3 / SO30-B).
  const [serverErrors, setServerErrors] = useState<Record<string, string[]>>({});
  const [forbidden, setForbidden] = useState(false);
  const reread = useRereadAfterForbidden();
  const wait = useCountdown(0);
  const waitText = useWaitText();
  const { restart } = wait;

  // Similar open requests of the company while writing the title (SO40-A): from 3 trimmed characters after a short pause, without
  // showing an empty state or a notice when there are none or the search fails.
  const trimmedTitle = draft.title.trim();
  const settledTitle = useSettledValue(trimmedTitle, 400);
  const canSearchSimilar = trimmedTitle.length >= helpdeskSimilarMinTitleLength
    && trimmedTitle.length <= limits.maxTitleLength
    && settledTitle.length >= helpdeskSimilarMinTitleLength
    && settledTitle.length <= limits.maxTitleLength;
  const similar = useQuery({
    queryKey: helpdeskSimilarQueryKey(settledTitle),
    queryFn: ({ signal }) => fetchSimilarHelpdeskRequests(settledTitle, signal),
    enabled: canSearchSimilar,
    meta: { errorOwner: "local" },
    retry: false,
  });
  const similarRows = similar.data ?? [];
  const showSimilarZone = canSearchSimilar && (similar.isFetching || (!similar.isError && similarRows.length > 0));
  const similarColumns = similarRequestColumns(t);

  // The focus goes to «Tipo» when the form shows, also if the limits arrived after the page opened.
  useEffect(() => document.getElementById(ids.type)?.focus(), [ids.type]);

  useEffect(() => {
    if (focusAttachOnClearedRef.current && draft.video === null) {
      focusAttachOnClearedRef.current = false;
      document.getElementById(ids.attachVideo)?.focus();
    }
  }, [draft.video, ids.attachVideo]);

  const send = useMutation({
    mutationFn: createHelpdeskRequest,
    onMutate: () => setServerErrors({}),
    // The request is saved and the ticket is created apart (SO3). The list is read again before going back: its new row is in sight
    // and the notice says the number if Jira answered in time.
    onSuccess: async request => {
      const target = draft.returnTo;
      resetNewRequestDraft();
      await queryClient.invalidateQueries({ queryKey: helpdeskRequestListsQueryKey });
      notify(request.state === "received" && request.ticketKey
        ? { id: feedbackId, kind: "success", message: t("sent.received", { key: request.ticketKey }) }
        : { id: feedbackId, kind: "info", message: t("sent.saved") });
      void navigate(target);
    },
    // A failure stays on `/soporte/nuevo` with what was written. Each error of a 400 goes under its field; a 403 shows ForbiddenPage
    // with «Soporte» and reads the permissions again (SP1-B); a 429 waits on «Enviar»; a 5xx or a cut network is uncertain: the
    // request may have been saved, so the list is invalidated and the notice never says it could not be done.
    onError: error => {
      const feedback = errorFeedback(error, { writing: true, fields: visibleFields });
      if (feedback.fields.videoKey) resetNewRequestVideoUpload();
      setServerErrors(feedback.fields);
      if (feedback.kind === "forbidden") { setForbidden(true); reread(); return; }
      if (feedback.kind === "session" || feedback.kind === "cancelled" || feedback.kind === "fields") return;
      if (feedback.kind === "wait") restart(Math.max(1, feedback.retryAfterSeconds ?? 60));
      if (feedback.kind === "uncertain") void queryClient.invalidateQueries({ queryKey: helpdeskRequestListsQueryKey });
      // The send is Soporte's own error: its notice does not offer «Reportar el problema» (SO60-A).
      notify({ id: feedbackId, kind: "error", message: feedback.kind === "uncertain" ? operationalErrorMessage(error, t) : feedback.detail ?? t("common:states.error"),
        reportable: false });
    },
  });

  const busy = uploadingProgress !== null || send.isPending;
  const { active: activeRecording } = useScreenRecording();
  const isRecording = activeRecording !== null;
  const controlsDisabled = busy || isRecording;

  const choice = useFileChoice({
    files: draft.files,
    onChange: files => updateNewRequestDraft({ files }),
    accept: limits.acceptedTypes,
    maxBytes: limits.maxCaptureBytes,
    maxFiles: limits.maxCaptures,
    disabled: controlsDisabled,
  });

  const megabytes = (bytes: number) => formatNumber(bytes / 1024 / 1024, i18n.language, { maximumFractionDigits: 1 });
  const problemText = ({ name, size, problem }: RejectedFile) => problem === "type" ? t("dialog.captureType", { name })
    : problem === "size" ? t("dialog.captureSize", { name, size: megabytes(size), max: megabytes(limits.maxCaptureBytes) })
    : t("dialog.captureCount", { name, max: limits.maxCaptures });
  const check = (value: string, max: number) => !value.trim() ? t("required") : value.trim().length > max ? t("tooLong", { max }) : undefined;
  const problems: Problems = { title: check(draft.title, limits.maxTitleLength), description: check(draft.description, limits.maxDescriptionLength) };
  const shown: Problems = {
    title: (checked ? problems.title : undefined) ?? serverErrors.title?.[0],
    description: (checked ? problems.description : undefined) ?? serverErrors.description?.[0],
  };

  function chooseVideo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || busy || draft.video !== null) return;
    setServerErrors(previous => ({ ...previous, videoKey: [] }));
    if (file.size > limits.maxVideoBytes) {
      setVideoProblem(t("dialog.videoSize", { size: megabytes(file.size), max: megabytes(limits.maxVideoBytes) }));
      return;
    }
    if (!isAcceptedVideo(file, limits.videoTypes)) {
      setVideoProblem(t("dialog.videoType"));
      return;
    }
    setVideoProblem(null);
    updateNewRequestDraft({
      video: { file, name: file.name, upload: createVideoUploadState() },
    });
  }

  function removeVideo() {
    setVideoProblem(null);
    setServerErrors(previous => ({ ...previous, videoKey: [] }));
    focusAttachOnClearedRef.current = true;
    updateNewRequestDraft({ video: null });
  }

  async function recordScreen() {
    if (controlsDisabled || draft.video !== null) return;
    setVideoProblem(null);
    setServerErrors(previous => ({ ...previous, videoKey: [] }));
    await startScreenRecording({
      maxSeconds: limits.maxRecordingSeconds,
      maxBytes: limits.maxVideoBytes,
      returnPath: "/soporte/nuevo",
      onComplete: result => {
        const language = i18nInstance.language;
        updateNewRequestDraft({
          video: {
            file: result.file,
            name: i18nInstance.t("helpdesk:dialog.recordedVideoName"),
            durationSeconds: result.durationSeconds,
            upload: createVideoUploadState(),
          },
        });
        if (result.reason === "duration") {
          const minutes = Math.max(1, Math.round(result.maxSeconds / 60));
          notify({
            id: "helpdesk:recording-limit",
            kind: "info",
            message: i18nInstance.t("helpdesk:dialog.recordingTimeLimit", { count: minutes }),
          });
        } else if (result.reason === "size") {
          const max = formatNumber(result.maxBytes / 1024 / 1024, language, { maximumFractionDigits: 1 });
          notify({
            id: "helpdesk:recording-limit",
            kind: "info",
            message: i18nInstance.t("helpdesk:dialog.recordingSizeLimit", { max }),
          });
        }
      },
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (wait.isRunning || controlsDisabled) return;
    setChecked(true);
    const first = problems.title ? ids.title : problems.description ? ids.description : undefined;
    if (first) { document.getElementById(first)?.focus(); return; }

    let videoKey: string | null = null;
    if (draft.video) {
      setServerErrors({});
      setUploadingProgress(0);
      try {
        videoKey = await uploadHelpdeskVideo(draft.video.file, draft.video.upload, {
          onProgress: setUploadingProgress,
        });
      } catch (error) {
        setUploadingProgress(null);
        if (error instanceof VideoUploadError) {
          notify({ id: feedbackId, kind: "error", message: t("dialog.videoUploadFailed"), description: t("dialog.videoUploadResume") });
          return;
        }
        const feedback = errorFeedback(error, { writing: true, fields: visibleFields });
        if (feedback.kind === "forbidden") { setForbidden(true); reread(); return; }
        if (feedback.kind === "session" || feedback.kind === "cancelled") return;
        if (feedback.kind === "wait") restart(Math.max(1, feedback.retryAfterSeconds ?? 60));
        notify({ id: feedbackId, kind: "error", message: feedback.detail ?? t("common:states.error"), reportable: false });
        return;
      }
      setUploadingProgress(null);
    }

    send.mutate({
      type: draft.type,
      title: draft.title.trim(),
      description: draft.description.trim(),
      screenName: screen.name,
      screenPath: screen.path,
      lastTraceId: draft.lastTraceId,
      files: draft.files,
      videoKey,
    });
  }

  if (forbidden) return <ForbiddenPage title={t("title")} />;

  const sent = [
    { key: "recipient", label: t("dialog.recipient"), value: t("dialog.recipientValue") },
    ...limits.classifies ? [{ key: "sortedBy", label: t("dialog.sortedBy"), value: t("dialog.sortedByValue") }] : [],
    { key: "name", label: t("dialog.yourName"), value: user?.displayName ?? "—" },
    { key: "email", label: t("dialog.yourEmail"), value: user?.email ?? "—" },
    { key: "screen", label: t("dialog.screen"), value: screen.name },
    { key: "version", label: t("dialog.version"), value: limits.version },
    ...draft.lastTraceId ? [{ key: "lastError", label: t("dialog.lastError"), value: draft.lastTraceId }] : [],
  ];

  const filesError = serverErrors.files?.[0];
  const hasCapturesBody = choice.files.length > 0 || choice.problems.length > 0 || Boolean(filesError);
  const shownVideoError = videoProblem ?? serverErrors.videoKey?.[0] ?? null;
  const hasVideoStorage = limits.maxVideoBytes > 0;
  const hasVideoBody = draft.video !== null || Boolean(shownVideoError);
  const showRecordScreen = canRecordScreen() && limits.maxRecordingSeconds > 0;

  const recordScreenButton = showRecordScreen ? (
    draft.video !== null && !controlsDisabled ? (
      <DisabledReason reason={t("dialog.videoFull")}>
        <Button type="button" variant="outline" size={phone ? "touch" : "sm"} disabled>
          <RecordDotIcon />
          {t("dialog.recordScreen")}
        </Button>
      </DisabledReason>
    ) : (
      <Button type="button" variant="outline" size={phone ? "touch" : "sm"} disabled={controlsDisabled}
        onClick={() => void recordScreen()}>
        <RecordDotIcon />
        {t("dialog.recordScreen")}
      </Button>
    )
  ) : null;

  const attachVideoButton = draft.video !== null && !controlsDisabled ? (
    <DisabledReason reason={t("dialog.videoFull")}>
      <Button id={ids.attachVideo} type="button" variant="outline" size={phone ? "touch" : "sm"} disabled>
        {t("dialog.attachVideo")}
      </Button>
    </DisabledReason>
  ) : (
    <Button id={ids.attachVideo} type="button" variant="outline" size={phone ? "touch" : "sm"} disabled={controlsDisabled}
      onClick={() => videoPickerRef.current?.click()}>
      {t("dialog.attachVideo")}
    </Button>
  );

  const sendLabel = uploadingProgress !== null
    ? t("dialog.uploadingVideo", { percent: formatPercent(uploadingProgress, i18n.language) })
    : send.isPending ? t("dialog.sending") : t("dialog.send");

  const cancelButton = (touch: boolean) => (
    <Button type="button" variant="outline" size={touch ? "touch" : "default"} disabled={controlsDisabled} onClick={onCancel}>
      {t("common:actions.cancel")}
    </Button>
  );
  const sendButton = (touch: boolean) => (
    <DisabledReason reason={wait.isRunning ? t("common:code.retryIn", { wait: waitText(wait.seconds) }) : null} className={touch ? "grid w-full" : undefined}>
      <Button type="submit" form={formId} size={touch ? "touch" : "default"} disabled={wait.isRunning || isRecording} pending={busy}>
        {sendLabel}
      </Button>
    </DisabledReason>
  );

  return (
    <Page title={t("dialog.title")} actions={phone ? undefined : <>{cancelButton(false)}{sendButton(false)}</>}>
      <form id={formId} noValidate className="flex flex-col gap-4" onSubmit={event => void submit(event)}>
        <Surface title={t("dialog.requestSection")}>
          <div className="flex flex-col divide-y divide-[var(--color-border)] [&>*]:px-4 [&>*]:py-3">
            <div>
              <div className="w-full sm:w-56">
                <FormField label={t("dialog.type")} error={serverErrors.type?.[0]}>
                  <Picker id={ids.type} label={t("dialog.type")} size={phone ? "touch" : "default"} disabled={busy}
                    options={(["problem", "improvement"] as const).map(option => ({ id: option, label: t("types." + option) }))}
                    value={draft.type} onChange={next => updateNewRequestDraft({ type: next === "improvement" ? "improvement" : "problem" })} />
                </FormField>
              </div>
            </div>
            <div>
              <FormField label={t("dialog.subject")} error={shown.title}>
                <Input id={ids.title} className="sm:max-w-xl" disabled={busy} value={draft.title}
                  onChange={event => updateNewRequestDraft({ title: event.target.value })} />
              </FormField>
            </div>
            <div>
              <FormField label={draft.type === "problem" ? t("dialog.whatHappened") : t("dialog.whatYouNeed")} error={shown.description}>
                <Textarea id={ids.description} rows={4} className="sm:max-w-xl" disabled={busy} value={draft.description}
                  onChange={event => updateNewRequestDraft({ description: event.target.value })} />
              </FormField>
            </div>
          </div>
        </Surface>

        {showSimilarZone ? (
          <Surface title={t("dialog.similarSection")}>
            {similar.isFetching ? (
              <div className="flex items-center justify-center p-4">
                <Spinner />
              </div>
            ) : (
              <DataTable
                columns={similarColumns}
                rows={similarRows}
                rowKey={request => request.id}
                onRowClick={request => void navigate("/soporte/" + request.id)}
                size={phone ? "touch" : "default"}
              />
            )}
          </Surface>
        ) : null}

        {/* The screenshots: «Adjuntar» in the band; they can also be pasted or dropped on the zone (SO30-B). */}
        <div {...choice.zone}>
          {choice.input}
          <Surface title={t("dialog.captures")} actions={
            <AttachButton choice={choice} label={t("dialog.attach")} size={phone ? "touch" : "sm"}
              fullReason={limits.maxCaptures === 0 ? t("dialog.noCaptures") : t("dialog.capturesFull", { count: limits.maxCaptures })} />
          }>
            {hasCapturesBody ? (
              <div className="flex flex-col gap-2 p-4">
                {choice.files.length > 0 ? <ImageThumbnails choice={choice} removeLabel={name => t("dialog.removeCapture", { name })} /> : null}
                {filesError ? <p role="alert" className="text-sm text-[var(--color-danger)]">{filesError}</p> : null}
                <FileProblems choice={choice} text={problemText} />
              </div>
            ) : null}
          </Surface>
        </div>

        {/* One video per request (SO30-B and SO34); hidden when the installation has no private storage. */}
        {hasVideoStorage ? (
          <div>
            <Input ref={videoPickerRef} type="file" hidden tabIndex={-1} accept="video/*" onChange={chooseVideo} />
            <Surface title={t("dialog.video")} actions={<>{recordScreenButton}{attachVideoButton}</>}>
              {hasVideoBody ? (
                <div className="flex flex-col gap-2 p-4">
                  {draft.video ? (
                    <VideoThumbnail
                      blob={draft.video.file}
                      name={draft.video.name}
                      durationSeconds={draft.video.durationSeconds}
                      progress={uploadingProgress}
                      progressLabel={t("dialog.uploadingVideoLabel")}
                      removeLabel={t("dialog.removeVideo", { name: draft.video.name })}
                      onRemove={removeVideo}
                      disabled={controlsDisabled}
                    />
                  ) : null}
                  {shownVideoError ? <p role="alert" className="text-sm text-[var(--color-danger)]">{shownVideoError}</p> : null}
                </div>
              ) : null}
            </Surface>
          </div>
        ) : null}

        <Surface title={t("dialog.sentSection")} padded>
          <DataList items={sent} />
        </Surface>
      </form>
      {phone ? (
        <div className="sticky bottom-0 z-10 -mx-5 -mb-4 mt-4 grid grid-cols-2 gap-2 border-t border-[var(--color-border)] bg-[var(--color-surface)] p-3">
          {cancelButton(true)}
          {sendButton(true)}
        </div>
      ) : null}
    </Page>
  );
}
