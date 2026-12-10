import { formatDateTimeInZone } from "@/shared/lib/dateTime";
import type { Column } from "@/shared/ui/DataTable";
import { AlertCircleIcon, CheckCircleIcon, CheckIcon, PencilIcon, PlugIcon, PowerIcon, TrashIcon } from "@/shared/ui/icons";
import { RowActions } from "@/shared/ui/RowActions";
import type { ExternalDatabase } from "./api/externalDatabases";
import { testFailureReason } from "./errors";

type Translate = (key: string, options?: Record<string, unknown>) => string;

export interface ListActions {
  test: (row: ExternalDatabase) => void;
  edit: (row: ExternalDatabase) => void;
  toggle: (row: ExternalDatabase) => void;
  remove: (row: ExternalDatabase) => void;
  testingId?: string;
  toggleId?: string;
  waitReason?: string;
}

export const databaseActionControlId = (id: string, action: "status" | "test") => `external-database-${id}-${action}`;

function lastTest(row: ExternalDatabase, t: Translate) {
  if (row.lastTestStatus === "Untested") return <span className="text-[var(--color-content-muted)]">{t("status.untested")}</span>;
  return row.lastTestStatus === "Succeeded" ? (
    <span className="inline-flex items-center gap-1.5 text-[var(--color-success)]">
      <CheckCircleIcon className="size-3.5 shrink-0" />{t("status.succeeded")}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 whitespace-normal text-[var(--color-danger)]">
      <AlertCircleIcon className="size-3.5 shrink-0" />{t(`testFailure.${testFailureReason(row.lastTestErrorCode)}.label`)}
    </span>
  );
}

export function databaseRowActions(row: ExternalDatabase, t: Translate, actions: ListActions, touch = false) {
  const name = row.name;
  const testing = row.id === actions.testingId;
  return (
    <RowActions size={touch ? "touch" : "default"} actions={[
      {
        label: t("actions.test"), accessibleName: t("actions.testOf", { name }), icon: PlugIcon,
        controlId: databaseActionControlId(row.id, "test"),
        onSelect: () => actions.test(row), pending: testing,
        disabledReason: !testing && actions.testingId ? t("actions.testingOther") : actions.waitReason,
      },
      { label: t("actions.edit"), accessibleName: t("actions.editOf", { name }), icon: PencilIcon, onSelect: () => actions.edit(row) },
      {
        label: t(row.isEnabled ? "actions.pause" : "actions.activate"),
        accessibleName: t(row.isEnabled ? "actions.pauseOf" : "actions.activateOf", { name }),
        controlId: databaseActionControlId(row.id, "status"),
        icon: row.isEnabled ? PowerIcon : CheckIcon, onSelect: () => actions.toggle(row),
        pending: row.id === actions.toggleId, disabled: !!actions.toggleId,
      },
      {
        label: t("actions.delete"), accessibleName: t("actions.deleteOf", { name }), icon: TrashIcon,
        destructive: true, onSelect: () => actions.remove(row),
      },
    ]} />
  );
}

export function externalDatabaseColumns(t: Translate, language: string, zone: string | undefined): Column<ExternalDatabase>[] {
  return [
    { id: "name", header: t("columns.name"), cell: row => row.name, sortable: true, sortKind: "text" },
    { id: "code", header: t("columns.code"), cell: row => <span className="font-mono">{row.code}</span>, sortable: true, sortKind: "text" },
    {
      id: "destination", header: t("columns.destination"), sortable: true, sortKind: "text",
      cell: row => <span className="block font-mono break-all sm:break-normal sm:whitespace-nowrap">{row.host.includes(":") ? `[${row.host}]` : row.host}<span className="whitespace-nowrap">:{row.port}</span></span>,
    },
    { id: "databaseName", header: t("columns.databaseName"), cell: row => row.databaseName, sortable: true, sortKind: "text" },
    { id: "isEnabled", header: t("columns.isEnabled"), cell: row => t(row.isEnabled ? "status.active" : "status.paused"), sortable: true, sortKind: "yesNo" },
    { id: "lastTestStatus", header: t("columns.lastTestStatus"), cell: row => lastTest(row, t), sortable: true, sortKind: "state" },
    {
      id: "lastTestedAtUtc", header: t("columns.lastTestedAtUtc"), sortable: true, sortKind: "date",
      cell: row => row.lastTestedAtUtc ? <span className="whitespace-nowrap tabular-nums">{formatDateTimeInZone(row.lastTestedAtUtc, language, zone)}</span> : "—",
    },
  ];
}
