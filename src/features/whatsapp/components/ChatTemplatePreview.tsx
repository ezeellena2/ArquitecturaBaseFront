import { useTranslation } from "react-i18next";
import { ApiError } from "@/shared/api/ApiError";
import { Banner } from "@/shared/ui/Banner";
import { Button } from "@/shared/ui/button";
import { CheckboxField } from "@/shared/ui/CheckboxField";
import { DataList } from "@/shared/ui/DataList";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { Spinner } from "@/shared/ui/Spinner";
import { isTemplateUnavailable, type ChatMessageTemplate } from "../api/templates";

interface ChatTemplatePreviewProps {
  template?: ChatMessageTemplate;
  fetching: boolean;
  error: unknown;
  unavailable: string;
  confirmed: boolean;
  consentHelp?: string;
  onConfirmChange: (confirmed: boolean) => void;
  disabled: boolean;
  waitReason?: string | null;
  retry: () => void;
}

export function ChatTemplatePreview({ template, fetching, error, unavailable, confirmed, consentHelp, onConfirmChange, disabled, waitReason, retry }: ChatTemplatePreviewProps) {
  const { t } = useTranslation("whatsapp");
  if (fetching && !template && !error) return <div role="status" className="flex items-center gap-2 text-sm text-[var(--color-content-muted)]">
    <Spinner decorative />{t("templates.loading")}
  </div>;
  if (isTemplateUnavailable(error)) return <Banner tone="warning">{unavailable}</Banner>;
  if (error instanceof ApiError && error.status === 403) return <Banner tone="danger">{t("send.forbidden")}</Banner>;
  if (error) return <Banner tone="danger" action={<DisabledReason reason={waitReason}><Button variant="outline" size="sm" pending={fetching} disabled={Boolean(waitReason)} onClick={retry}>{t(fetching ? "retrying" : "retry")}</Button></DisabledReason>}>{t("templates.loadFailed")}</Banner>;
  if (!template) return null;
  return <>
    <DataList items={[
      { key: "message", label: t("templates.body"), value: <span className="whitespace-pre-wrap break-words">{template.body}</span> },
      { key: "button", label: t("templates.button"), value: template.buttonText },
    ]} />
    <CheckboxField label={t("templates.consent")} help={consentHelp} checked={confirmed} onCheckedChange={onConfirmChange} disabled={disabled || fetching} />
  </>;
}
