import type { TFunction } from "i18next";
import type { McpConnectionDetail, McpTool } from "./api/mcp";

export function toolEnableBlock(tool: McpTool, connection: McpConnectionDetail, t: TFunction<"mcp">) {
  if (tool.compatibility === "WritesData" || tool.compatibility === "NonScalarSchema")
    return t(`blocked.${tool.compatibility}`);
  if (tool.state !== "Enabled" && connection.totalEnabledToolCount >= connection.toolLimit)
    return t("blocked.limit", { limit: connection.toolLimit });
  return undefined;
}
