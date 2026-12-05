import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useRereadAfterForbidden } from "@/auth/useRereadAfterForbidden";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback } from "@/shared/api/errorFeedback";
import { useUnsavedChangesGuard } from "@/shared/hooks/useUnsavedChangesGuard";
import { Button } from "@/shared/ui/button";
import { CellText } from "@/shared/ui/CellText";
import { ComparisonTable } from "@/shared/ui/ComparisonTable";
import { ConfirmDialog } from "@/shared/ui/ConfirmDialog";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { EmptyState } from "@/shared/ui/EmptyState";
import { ForbiddenPage } from "@/shared/ui/ForbiddenPage";
import { FormField } from "@/shared/ui/FormField";
import { FormSkeleton } from "@/shared/ui/FormSkeleton";
import { Input } from "@/shared/ui/input";
import { dismissNotification, notify } from "@/shared/ui/notifications";
import { Page } from "@/shared/ui/Page";
import { Surface } from "@/shared/ui/Surface";
import {
  fetchHelpdeskSettings,
  helpdeskLimitsQueryKey,
  helpdeskSettingFields,
  helpdeskSettingsQueryKey,
  helpdeskSettingsRanges,
  updateHelpdeskSettings,
  type HelpdeskSettingField,
  type HelpdeskSettings,
  type HelpdeskSettingValues,
} from "../api/helpdesk";

type Draft = Record<HelpdeskSettingField, string>;
type FieldErrors = Partial<Record<HelpdeskSettingField, string>>;

/** In the order a request lives them: the video of a new one, the resolved one (SO63) and the closed one. */
const zones: readonly { key: "video" | "resolvedRequests" | "closedRequests"; fields: readonly HelpdeskSettingField[] }[] = [
  { key: "video", fields: ["maxVideoMiB", "maxRecordingMinutes"] },
  { key: "resolvedRequests", fields: ["confirmationDays"] },
  { key: "closedRequests", fields: ["closedRequestRetentionDays"] },
];

/**
 * SO63 draws the range of «Esperar la confirmación» and what its deadline does in gray under the box, with its own message out
 * of range («Tiene que ser de 1 a 90.»); the numbers of SO33 keep theirs in the (i).
 */
const explainedBelow = (field: HelpdeskSettingField) => field === "confirmationDays";

const noticeId = "helpdesk:settings";
const fieldId = (field: HelpdeskSettingField) => "helpdesk-setting-" + field;
const draftFrom = (settings: HelpdeskSettings): Draft =>
  Object.fromEntries(helpdeskSettingFields.map(field => [field, String(settings[field])])) as Draft;

function valueOf(field: HelpdeskSettingField, text: string): number | null {
  const trimmed = text.trim();
  const value = Number(trimmed);
  const range = helpdeskSettingsRanges[field];
  return trimmed && Number.isInteger(value) && value >= range.min && value <= range.max ? value : null;
}

/**
 * Configuración › Soporte (SO33, AB-242, and SO63, AB-224): video size and recording length limits («Video»), how long «¿Se
 * arregló?» waits («Pedidos resueltos») and retention of closed requests («Pedidos cerrados»), saved atomically with
 * `expectedRevision` and `SettingsReview` on 409/uncertain, like WhatsApp settings.
 */
export function HelpdeskSettingsPage() {
  const { t } = useTranslation("helpdesk");
  const query = useQuery({
    queryKey: helpdeskSettingsQueryKey,
    queryFn: ({ signal }) => fetchHelpdeskSettings(signal),
    refetchOnMount: "always",
  });
  const [initial, setInitial] = useState<HelpdeskSettings>();
  if (initial === undefined && query.isFetchedAfterMount && query.isSuccess && !query.isFetching) setInitial(query.data);
  if (query.error instanceof ApiError && query.error.status === 403) return <ForbiddenPage title={t("settings.title")} />;
  if (initial) return <HelpdeskSettingsEditor initial={initial} />;
  return (
    <Page title={t("settings.title")}>
      {query.isFetching || query.isPending ? (
        <FormSkeleton zones={[{ fields: 2 }, { fields: 1 }, { fields: 1 }]} />
      ) : (
        <EmptyState
          title={t("settings.unavailable")}
          action={<Button variant="outline" onClick={() => void query.refetch()}>{t("common:actions.retry")}</Button>}
        />
      )}
    </Page>
  );
}

function HelpdeskSettingsEditor({ initial }: { initial: HelpdeskSettings }) {
  const { t } = useTranslation("helpdesk");
  const client = useQueryClient();
  const navigate = useNavigate();
  const reread = useRereadAfterForbidden();
  const [baseline, setBaseline] = useState(initial);
  const [draft, setDraft] = useState(() => draftFrom(initial));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [checked, setChecked] = useState(false);
  const [needsReview, setNeedsReview] = useState(false);
  const [review, setReview] = useState<HelpdeskSettings>();
  const [reading, setReading] = useState(false);
  const active = useRef(true);
  const reviewTitle = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      dismissNotification(noticeId);
    };
  }, []);
  useEffect(() => {
    if (review) reviewTitle.current?.focus();
  }, [review]);

  const changed = helpdeskSettingFields.filter(field => draft[field].trim() !== String(baseline[field]));
  const dirty = changed.length > 0;
  const rangeError = (field: HelpdeskSettingField) =>
    t(explainedBelow(field) ? `settings.validation.${field}` : "settings.validation.range", helpdeskSettingsRanges[field]);
  const localErrors = (values: Draft): FieldErrors =>
    Object.fromEntries(
      helpdeskSettingFields
        .filter(field => valueOf(field, values[field]) === null)
        .map(field => [field, rangeError(field)]),
    );

  async function readCurrent() {
    setReading(true);
    try {
      const current = await client.fetchQuery({
        queryKey: helpdeskSettingsQueryKey,
        queryFn: ({ signal }) => fetchHelpdeskSettings(signal),
        staleTime: 0,
        meta: { errorOwner: "local" },
      });
      if (!active.current) return;
      setReview(current);
      dismissNotification(noticeId);
    } catch (error) {
      if (!active.current) return;
      const feedback = errorFeedback(error);
      if (feedback.kind === "forbidden") {
        reread();
        return;
      }
      if (feedback.kind !== "session") {
        notify({
          id: noticeId,
          kind: "error",
          message: t("settings.feedback.reviewFailed"),
          description: feedback.traceId ? t("settings.feedback.traceId", { traceId: feedback.traceId }) : undefined,
          action: { label: t("settings.review.action"), onClick: () => void readCurrent() },
        });
      }
    } finally {
      if (active.current) setReading(false);
    }
  }

  const mutation = useMutation({
    mutationFn: ({ values, revision }: { values: HelpdeskSettingValues; revision: number }) =>
      updateHelpdeskSettings(values, revision),
    onSuccess: saved => {
      if (active.current) {
        setBaseline(saved);
        setDraft(draftFrom(saved));
        setErrors({});
        setChecked(false);
        setNeedsReview(false);
        setReview(undefined);
      }
      client.setQueryData(helpdeskSettingsQueryKey, saved);
      void client.invalidateQueries({ queryKey: helpdeskLimitsQueryKey });
      notify({ id: noticeId, kind: "success", message: t("settings.feedback.saved") });
    },
    onError: error => {
      const feedback = errorFeedback(error, {
        writing: true,
        fields: helpdeskSettingFields,
        conflictCodes: ["Helpdesk.Settings.RevisionConflict"],
      });
      if (feedback.kind === "session") return;
      if (!active.current) {
        notify({
          id: noticeId,
          kind: "error",
          message: t(feedback.kind === "uncertain" ? "settings.feedback.lateUncertain" : "settings.feedback.lateFailed"),
          description: feedback.traceId ? t("settings.feedback.traceId", { traceId: feedback.traceId }) : feedback.detail,
          action: feedback.kind === "uncertain"
            ? { label: t("settings.review.action"), onClick: () => void navigate("/configuracion/soporte") }
            : undefined,
        });
        return;
      }
      if (feedback.kind === "forbidden") {
        reread();
        return;
      }
      setErrors(Object.fromEntries(Object.entries(feedback.fields).map(([field, messages]) => [field, messages.join(" ")])));
      if (feedback.kind === "fields") return;
      const uncertain = feedback.kind === "uncertain";
      const conflict = feedback.kind === "conflict";
      if (uncertain || conflict) setNeedsReview(true);
      notify({
        id: noticeId,
        kind: "error",
        message: t(uncertain ? "settings.feedback.uncertain" : conflict ? "settings.feedback.conflict" : "settings.feedback.failed"),
        description: conflict ? undefined : feedback.traceId ? t("settings.feedback.traceId", { traceId: feedback.traceId }) : feedback.detail,
        action: uncertain || conflict ? { label: t("settings.review.action"), onClick: () => void readCurrent() } : undefined,
      });
    },
  });

  const guard = useUnsavedChangesGuard(dirty && !mutation.isPending);
  const disabled = mutation.isPending || reading;

  const change = (field: HelpdeskSettingField, value: string) => {
    setDraft(previous => ({ ...previous, [field]: value }));
    setErrors(previous => {
      const rest = Object.fromEntries(Object.entries(previous).filter(([key]) => key !== field));
      return checked && valueOf(field, value) === null ? { ...rest, [field]: rangeError(field) } : rest;
    });
  };

  const discard = () => {
    setDraft(draftFrom(baseline));
    setErrors({});
    setChecked(false);
    setNeedsReview(false);
    setReview(undefined);
    dismissNotification(noticeId);
  };

  function save() {
    setChecked(true);
    const invalid = localErrors(draft);
    setErrors(invalid);
    const first = helpdeskSettingFields.find(field => invalid[field]);
    if (first) {
      document.getElementById(fieldId(first))?.focus();
      return;
    }
    mutation.mutate({
      values: Object.fromEntries(helpdeskSettingFields.map(field => [field, valueOf(field, draft[field])!])) as HelpdeskSettingValues,
      revision: baseline.revision,
    });
  }

  function acceptReview(keepDraft: boolean) {
    if (!review) return;
    setDraft({
      ...draftFrom(review),
      ...(keepDraft ? Object.fromEntries(changed.map(field => [field, draft[field]])) : {}),
    });
    setBaseline(review);
    setNeedsReview(false);
    setReview(undefined);
    setErrors({});
    dismissNotification(noticeId);
  }

  const reviewReason = needsReview && !disabled ? t("settings.review.pending") : null;
  const numberField = (field: HelpdeskSettingField) => {
    const range = helpdeskSettingsRanges[field];
    const explanation = t(`settings.help.${field}`, range);
    return (
      <FormField
        key={field}
        label={t(`settings.fields.${field}`)}
        help={explainedBelow(field) ? undefined : explanation}
        hint={explainedBelow(field) ? explanation : undefined}
        required
        error={errors[field]}
        beside={<span className="text-sm text-[var(--color-content-muted)]">{t(`settings.units.${field}`)}</span>}
      >
        <Input
          id={fieldId(field)}
          type="number"
          inputMode="numeric"
          step={1}
          min={range.min}
          max={range.max}
          className="w-24"
          disabled={disabled}
          value={draft[field]}
          onChange={event => change(field, event.target.value)}
        />
      </FormField>
    );
  };

  return (
    <Page
      title={t("settings.title")}
      actions={
        <>
          {needsReview ? (
            <Button variant="outline" pending={reading} disabled={disabled} onClick={() => void readCurrent()}>
              {t(reading ? "settings.review.reading" : "settings.review.action")}
            </Button>
          ) : null}
          <DisabledReason reason={reviewReason}>
            <Button variant="outline" disabled={!dirty || disabled || needsReview} onClick={discard}>
              {t("settings.discard")}
            </Button>
          </DisabledReason>
          <DisabledReason reason={reviewReason}>
            <Button pending={mutation.isPending} disabled={!dirty || disabled || needsReview} onClick={save}>
              {t(mutation.isPending ? "settings.saving" : "settings.save")}
            </Button>
          </DisabledReason>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {zones.map(zone => (
          <Surface key={zone.key} title={t(`settings.sections.${zone.key}`)} padded>
            <div className="flex flex-col gap-4">{zone.fields.map(numberField)}</div>
          </Surface>
        ))}
        {review ? (
          <HelpdeskSettingsReview
            current={review}
            draft={draft}
            disabled={disabled}
            titleRef={reviewTitle}
            onAccept={acceptReview}
          />
        ) : null}
      </div>
      <ConfirmDialog
        open={guard.isBlocked}
        onOpenChange={open => { if (!open) guard.stay(); }}
        title={t("common:unsavedChanges.title")}
        description={t("common:unsavedChanges.description")}
        confirmLabel={t("common:unsavedChanges.confirm")}
        cancelLabel={t("common:unsavedChanges.cancel")}
        onConfirm={guard.leave}
      />
    </Page>
  );
}

function HelpdeskSettingsReview({
  current,
  draft,
  disabled,
  titleRef,
  onAccept,
}: {
  current: HelpdeskSettings;
  draft: Draft;
  disabled: boolean;
  titleRef: Ref<HTMLHeadingElement>;
  onAccept: (keepDraft: boolean) => void;
}) {
  const { t } = useTranslation("helpdesk");
  const show = (field: HelpdeskSettingField, text: string) => {
    const parsed = valueOf(field, text);
    if (parsed === null) return `${text.trim()} ${t(`settings.units.${field}`)}`.trim();
    return t(`settings.units.${field}Value`, { count: parsed });
  };
  const differing = helpdeskSettingFields.filter(field => String(current[field]) !== draft[field].trim());
  return (
    <Surface
      title={t("settings.review.title")}
      titleRef={titleRef}
      padded
      actions={
        <>
          <Button variant="outline" disabled={disabled} onClick={() => onAccept(false)}>
            {t("settings.review.useCurrent")}
          </Button>
          <Button disabled={disabled} onClick={() => onAccept(true)}>
            {t("settings.review.keepMine")}
          </Button>
        </>
      }
    >
      {differing.length ? (
        <ComparisonTable
          columns={{
            identity: [{ key: "setting", header: t("settings.review.setting") }],
            before: t("settings.review.current"),
            after: t("settings.review.mine"),
          }}
          groups={differing.map(field => ({
            key: field,
            identity: [t(`settings.fields.${field}`)],
            lines: [{
              key: "value",
              before: <CellText text={t(`settings.units.${field}Value`, { count: current[field] })} />,
              after: <CellText text={show(field, draft[field])} />,
            }],
          }))}
        />
      ) : (
        <p className="text-sm text-[var(--color-content-muted)]">{t("settings.review.same")}</p>
      )}
    </Surface>
  );
}
