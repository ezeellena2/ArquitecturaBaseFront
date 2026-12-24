import type { TFunction } from "i18next";
import type { McpConnectionDetail, McpTool } from "./api/mcp";

/// Why a tool cannot be enabled whatever the administrator does with it; a schema that changed can, once reviewed.
export function toolIncompatibility({ compatibility }: McpTool, t: TFunction<"mcp">) {
  return compatibility === "Compatible" || compatibility === "SchemaChanged" ? undefined : t(`blocked.${compatibility}`);
}

export function toolEnableBlock(tool: McpTool, connection: McpConnectionDetail, t: TFunction<"mcp">) {
  const incompatible = toolIncompatibility(tool, t);
  if (incompatible) return incompatible;
  if (tool.state !== "Enabled" && connection.totalEnabledToolCount >= connection.toolLimit)
    return t("blocked.limit", { limit: connection.toolLimit });
  return undefined;
}
