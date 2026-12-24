import type { RefObject } from "react";
import { useTranslation } from "react-i18next";
import { sortRows } from "@/shared/lib/sort";
import { DataList } from "@/shared/ui/DataList";
import { DataTable, type Column } from "@/shared/ui/DataTable";
import { AlertCircleIcon, AlertTriangleIcon, CheckCircleIcon, CheckIcon, PencilIcon, PowerIcon, SearchIcon } from "@/shared/ui/icons";
import { RowActions, type RowAction } from "@/shared/ui/RowActions";
import { Surface } from "@/shared/ui/Surface";
import type { McpConnectionDetail, McpTool } from "../api/mcp";
import { toolEnableBlock } from "../toolAvailability";

const compatibility = {
  Compatible: { icon: CheckCircleIcon, color: "text-[var(--color-success-700)]" },
  SchemaChanged: { icon: AlertTriangleIcon, color: "text-[var(--color-warning-700)]" },
  NonScalarSchema: { icon: AlertCircleIcon, color: "text-[var(--color-danger-700)]" },
  WritesData: { icon: AlertCircleIcon, color: "text-[var(--color-danger-700)]" },
  ConnectionChanged: { icon: AlertTriangleIcon, color: "text-[var(--color-warning-700)]" },
  MissingOnServer: { icon: AlertCircleIcon, color: "text-[var(--color-danger-700)]" },
};

export function McpTools({ connection, phone, discovering, onEdit, onDisable, disablingId, busy, titleRef }: {
  connection: McpConnectionDetail;
  phone: boolean;
  discovering: boolean;
  onEdit?: (tool: McpTool) => void;
  onDisable?: (tool: McpTool) => void;
  disablingId?: string;
  busy: boolean;
  titleRef: RefObject<HTMLHeadingElement | null>;
}) {
  const { t, i18n } = useTranslation("mcp");
  const tools = sortRows(connection.tools, "name", { name: tool => tool.name }, i18n.language);
  const rowActions = (tool: McpTool) => {
    if (!onEdit || !onDisable) return null;
    const editing = tool.state === "Enabled";
    const reviewing = tool.state === "RequiresReview";
    const action = editing ? "edit" : reviewing ? "review" : "enable";
    const block = !editing && !reviewing ? toolEnableBlock(tool, connection, t) : undefined;
    const entries: RowAction[] = [
      {
        label: t(`actions.${action}`),
        accessibleName: t(`actions.${action}Of`, { name: tool.name }),
        icon: editing ? PencilIcon : reviewing ? SearchIcon : CheckIcon,
        onSelect: () => onEdit(tool), disabled: busy, disabledReason: block,
      },
    ];
    if (editing || reviewing) entries.push({
      label: t("actions.disable"), accessibleName: t("actions.disableOf", { name: tool.name }),
      icon: PowerIcon, onSelect: () => onDisable(tool), disabled: busy || !!disablingId, pending: disablingId === tool.id,
    });
    return <RowActions actions={entries} size={phone ? "touch" : "default"} />;
  };
  const columns: Column<McpTool>[] = [
    { id: "name", header: t("columns.tool"), sortable: true, sortKind: "text",
      cell: tool => <span className="font-mono [overflow-wrap:anywhere]">{tool.name}</span> },
    { id: "compatibility", header: t("columns.compatibility"), sortable: false, cell: tool => {
      const { icon: Icon, color } = compatibility[tool.compatibility];
      return <span className={`inline-flex items-center gap-1.5 ${color}`}>
        <Icon className="size-3.5 shrink-0" aria-hidden="true" />{t(`compatibility.${tool.compatibility}`)}
      </span>;
    } },
    { id: "permission", header: t("columns.requiredPermission"), sortable: false, cell: tool => tool.requiredPermissionName ?? "—" },
    { id: "description", header: t("columns.adminDescription"), sortable: false,
      cell: tool => <span className="whitespace-pre-line [overflow-wrap:anywhere]">{tool.adminDescription ?? "—"}</span> },
    { id: "state", header: t("columns.isEnabled"), sortable: false, cell: tool => t(`status.${tool.state}`) },
  ];
  const empty = t(connection.lastDiscoveryStatus === "Succeeded" ? "empty.noTools" : "empty.undiscovered");

  if (phone && tools.length) return (
    <section aria-label={t("zones.tools")} className="grid gap-4" aria-busy={discovering || undefined}>
      <h2 ref={titleRef} tabIndex={-1} className="sr-only">{t("zones.tools")}</h2>
      {tools.map(tool => <Surface key={tool.id} title={columns[0]!.cell(tool)} titleVariant="record" actions={rowActions(tool)}>
        <DataList flush refreshing={discovering} items={columns.slice(1).map(column => ({
          key: column.id, label: column.header, value: column.cell(tool),
        }))} />
      </Surface>)}
    </section>
  );
  if (onEdit && onDisable) columns.push({ id: "actions", header: t("columns.actions"), sortable: false, align: "right", cell: rowActions });
  return (
    <Surface title={t("zones.tools")} titleRef={titleRef}>
      {discovering && !tools.length ? <div aria-hidden="true" className="h-0.5 overflow-hidden bg-[var(--color-brand-100)]">
        <div className="h-full w-1/3 animate-[table-refresh_1.2s_ease-in-out_infinite] bg-[var(--color-brand-500)] motion-reduce:animate-none" />
      </div> : null}
      <DataTable columns={columns} rows={tools} rowKey={tool => tool.id} refreshing={discovering}
        keepHeaderWhenEmpty={!phone} sort="name" hasData emptyTitle={empty} scrollLabel={t("zones.tools")} />
    </Surface>
  );
}
