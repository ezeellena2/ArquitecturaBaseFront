import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { formatDateInZone } from "@/shared/lib/dateTime";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { DataList } from "@/shared/ui/DataList";
import { DisabledReason } from "@/shared/ui/DisabledReason";
import { EmptyState } from "@/shared/ui/EmptyState";
import { AlertCircleIcon, AlertTriangleIcon, CheckCircleIcon, ClockIcon, InfoIcon, RefreshIcon } from "@/shared/ui/icons";
import { Skeleton } from "@/shared/ui/skeleton";
import { Surface } from "@/shared/ui/Surface";
import type { WhatsAppConnection, WhatsAppConnectionTemplate } from "../api/whatsappConnection";
import type { useWhatsAppConnection } from "../hooks/useWhatsAppConnection";

const fields = [
  "number", "businessName", "numberId", "businessAccount", "metaApp", "webhook", "accessToken", "appSecret", "verifyToken", "loginCode", "invitation",
] as const;
type Field = typeof fields[number];
type IssueCode = NonNullable<WhatsAppConnection["issueCode"]>;

// Match the lines that the app name and ID, callback URL and sign-in template use in the narrow two-column layout.
const mobileValueHeight: Partial<Record<Field, string>> = {
  metaApp: "max-sm:min-h-[2lh]",
  webhook: "max-sm:min-h-[2lh] max-[23rem]:min-h-[3lh]",
  loginCode: "max-sm:min-h-[2lh]",
};

const issueField: Record<IssueCode, Field> = {
  "WhatsApp.Connection.TokenExpired": "accessToken",
  "WhatsApp.Connection.TokenRejected": "accessToken",
  "WhatsApp.Connection.PermissionDenied": "accessToken",
  "WhatsApp.Connection.AppUnverified": "metaApp",
  "WhatsApp.Connection.PhoneUnavailable": "number",
  "WhatsApp.Connection.PhoneMessagingLimited": "number",
  "WhatsApp.Connection.PhoneDisplayNamePending": "number",
  "WhatsApp.Connection.WebhookMissing": "webhook",
  "WhatsApp.Connection.AccountMismatch": "businessAccount",
};

const states = {
  connected: { variant: "success", Icon: CheckCircleIcon },
  not_configured: { variant: "secondary", Icon: InfoIcon },
  degraded: { variant: "danger", Icon: AlertCircleIcon },
} as const;

const valueStyles = {
  success: { color: "text-[var(--color-success-700)]", Icon: CheckCircleIcon },
  warning: { color: "text-[var(--color-warning-700)]", Icon: AlertTriangleIcon },
  danger: { color: "text-[var(--color-danger-700)]", Icon: AlertCircleIcon },
  pending: { color: "text-[var(--color-danger-700)]", Icon: ClockIcon },
  muted: { color: "text-[var(--color-content-muted)]", Icon: InfoIcon },
} as const;

const templateTones: Record<WhatsAppConnectionTemplate["status"], keyof typeof valueStyles> = {
  approved: "success",
  pending: "pending",
  rejected: "danger",
  missing: "danger",
  unknown: "muted",
};

const missing = <span className="text-[var(--color-content-muted)]">—</span>;
const identifier = (value: string) => <span className="font-mono leading-none">{value}</span>;
function reserveValueHeight(field: Field, value: ReactNode) {
  const height = mobileValueHeight[field];
  return height ? <div className={height}>{value}</div> : value;
}

function ValueStatus({ tone, children }: { tone: keyof typeof valueStyles; children: ReactNode }) {
  const { color, Icon } = valueStyles[tone];
  return <span className={color}><Icon className="mr-1 inline-block size-3 align-middle" />{children}</span>;
}

export function WhatsAppConnectionSection({ connection, timeZone }: {
  connection: ReturnType<typeof useWhatsAppConnection>;
  timeZone?: string;
}) {
  const { t, i18n } = useTranslation(["whatsapp", "common"]);
  const { data, isLoading, isRefreshing, waitReason, check } = connection;
  const status = data ? states[data.state] : undefined;
  const actions = <DisabledReason reason={waitReason} className="max-sm:w-full">
    <Button type="button" variant="outline" className="max-sm:w-full" pending={isRefreshing} disabled={!data || !!waitReason} onClick={check}>
      {isRefreshing ? null : <RefreshIcon />}
      {t(isRefreshing ? "settings.connection.checking" : "settings.connection.check")}
    </Button>
  </DisabledReason>;

  let body: ReactNode;
  if (data) {
    const secret = (loaded: boolean) => <ValueStatus tone={loaded ? "success" : "warning"}>
      {t(loaded ? "settings.connection.loaded" : "settings.connection.missing")}
    </ValueStatus>;
    const templateValue = (kind: WhatsAppConnectionTemplate["kind"]) => {
      const template = data.templates.find(item => item.kind === kind);
      if (!template) return missing;
      const value = data.state === "not_configured" ? missing
        : <ValueStatus tone={templateTones[template.status]}>{t(`settings.connection.template.${template.status}`)}</ValueStatus>;
      return <>{template.name ? <><span>{template.name}</span>{" · "}</> : null}{value}</>;
    };
    const app = <>{data.metaAppName}{data.metaAppName && data.metaAppId ? " · " : null}{data.metaAppId ? identifier(data.metaAppId) : null}</>;
    const values: Record<Field, ReactNode> = {
      number: data.displayPhoneNumber,
      businessName: data.verifiedBusinessName,
      numberId: data.phoneNumberId ? identifier(data.phoneNumberId) : null,
      businessAccount: data.wabaId ? identifier(data.wabaId) : null,
      metaApp: data.metaAppName || data.metaAppId ? app : null,
      webhook: data.webhookCallbackUrl,
      accessToken: secret(data.secrets.hasAccessToken),
      appSecret: secret(data.secrets.hasAppSecret),
      verifyToken: secret(data.secrets.hasWebhookVerifyToken),
      loginCode: templateValue("loginCode"),
      invitation: templateValue("invitation"),
    };
    const issueCode = data.issueCode;
    const affected = issueCode ? issueField[issueCode] : undefined;
    const expiry = data.tokenExpiresAtUtc && formatDateInZone(data.tokenExpiresAtUtc, i18n.language, timeZone);
    const issue = issueCode === "WhatsApp.Connection.TokenExpired" && expiry ? t("settings.connection.issues.TokenExpiredOn", { expiry })
      : issueCode ? t(`settings.connection.issues.${issueCode.replace("WhatsApp.Connection.", "")}`) : null;
    body = <DataList flush refreshing={isRefreshing} items={fields.map(field => ({
      key: field, label: t(`settings.connection.fields.${field}`),
      value: reserveValueHeight(field, field === affected ? <>
        {field !== "accessToken" && values[field] ? <>{values[field]}{" · "}</> : null}
        <ValueStatus tone="danger">{issue}</ValueStatus>
      </> : values[field] ?? missing),
    }))} />;
  } else if (isLoading) {
    body = <div role="status" aria-label={t("settings.connection.loading")}>
      <div aria-hidden="true">
        <DataList flush items={fields.map(field => ({
          key: field,
          label: <div className="relative"><span className="invisible">{t(`settings.connection.fields.${field}`)}</span><Skeleton className="loading-tint absolute top-1/2 h-3 w-3/5 -translate-y-1/2 motion-reduce:animate-none" /></div>,
          value: reserveValueHeight(field, <Skeleton className="loading-tint inline-block h-3 w-2/3 align-middle motion-reduce:animate-none" />),
        }))} />
      </div>
    </div>;
  } else {
    body = <EmptyState embedded title={t("settings.connection.loadFailed")} action={
      <Button type="button" variant="outline" disabled={!!waitReason} onClick={check}>{t("common:actions.retry")}</Button>
    } />;
  }

  return <Surface title={t("settings.connection.title")} fullWidthActionsOnMobile actions={actions} status={
    status && data ? <Badge variant={status.variant} role="status"><status.Icon />{t(`settings.connection.state.${data.state}`)}</Badge>
      : isLoading ? <span aria-hidden="true" className="relative inline-flex">
        <Badge className="invisible" variant="success"><CheckCircleIcon />{t("settings.connection.state.connected")}</Badge>
        <Skeleton className="loading-tint absolute inset-0 motion-reduce:animate-none" />
      </span> : null
  }>{body}</Surface>;
}
