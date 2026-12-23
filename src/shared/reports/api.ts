import { api } from "@/shared/api/httpClient";
import type { PagedResult } from "@/shared/api/pagedResult";

/// The contract of any report of the server (ADR 0055). Its texts, its numbers and its dates come written in the language of the
/// request, the same ones its PDF and its Excel have: here nothing is formatted or added up again.
export type ReportColumnType = "Text" | "Code" | "Number" | "Date" | "Moment" | "State";
export type ReportTone = "Neutral" | "Success" | "Warning" | "Danger";
export type ReportFile = "Pdf" | "Excel";
export type ReportPart = "Totals" | "Charts" | "Table";

export interface ReportColumn { id: string; title: string; type: ReportColumnType; strong: boolean; hidden: boolean }
export interface ReportFilter { id: string; title: string; any: string; several: boolean; pinned: boolean }

/// A report the account can see, for the menu. Without an area it goes in «Reportes».
export interface ReportListItem { key: string; title: string; area: { name: string; icon: string } | null }

/// The sheet of a report: what it has, before reading any of its rows.
export interface ReportDefinition {
  key: string;
  title: string;
  /// What each record is, in lower case: «venta», «ventas».
  one: string;
  many: string;
  columns: readonly ReportColumn[];
  searchLabel: string | null;
  filters: readonly ReportFilter[];
  sort: string | null;
  hasTotals: boolean;
  hasCharts: boolean;
  /// What each record has inside («artículo», «artículos»), when the Excel can take a row of each.
  detail: { one: string; many: string } | null;
  files: readonly ReportFile[];
  canExport: boolean;
  maximumRecords: number;
}

/// What is filtered, searched and ordered, with the ids of the report.
export interface ReportQuery {
  filters: Readonly<Record<string, readonly string[]>>;
  search?: string;
  sort?: string;
}

export interface ReportCell { text: string | null; tone: ReportTone }
export interface ReportRow { key: string; cells: readonly ReportCell[] }
export interface ReportTotal { title: string; value: string; detail: string }
/// `option` is null for what a chart leaves out («Otras 4 opciones»).
export interface ReportBar { option: string | null; label: string; value: number; brief: string; exact: string; share: string | null }
export interface ReportChart { filter: string; measure: string; title: string; byPeriod: boolean; bars: readonly ReportBar[] }
export interface ReportFilterOptions { filter: string; options: readonly { value: string; label: string }[] }

export interface ReportSearch {
  page: PagedResult<ReportRow>;
  totals: readonly ReportTotal[];
  charts: readonly ReportChart[];
  options: readonly ReportFilterOptions[];
  readAtUtc: string;
}

export interface ReportExportRequest extends ReportQuery {
  file: ReportFile;
  parts?: readonly ReportPart[];
  columns?: readonly string[];
  detail?: boolean;
}

export interface ReportPreview {
  fileName: string;
  records: number;
  /// How many rows the Excel takes with one per what each record has inside; null when they have nothing inside.
  detailRows: number | null;
  filters: readonly { title: string; names: readonly string[] }[];
  /// A sheet of the PDF as a PNG in base 64.
  sheet: { number: number; count: number; image: string } | null;
  rows: { columns: readonly { title: string; numeric: boolean }[]; items: readonly { cells: readonly (string | null)[]; starts: boolean }[] } | null;
}

const path = (report: string) => `/api/reports/${encodeURIComponent(report)}`;

/// Everything comes in the language of the request, so the language is part of what is kept.
export const reportQueryKey = (report: string, language: string) => ["reports", report, language] as const;

/// `owner` is who asks and what they can do: with another account or other permissions the list is another one.
export const reportListQueryKey = (owner: string, language: string) => ["report-list", owner, language] as const;

export const fetchReports = (signal?: AbortSignal) => api.get<readonly ReportListItem[]>("/api/reports", { signal });

export const fetchReport = (report: string, signal?: AbortSignal) => api.get<ReportDefinition>(path(report), { signal });

export const searchReport = (report: string, query: ReportQuery & { page: number; pageSize: number }, signal?: AbortSignal) =>
  api.post<ReportSearch>(`${path(report)}/search`, query, { signal });

export const previewReport = (report: string, request: ReportExportRequest & { sheet?: number }, signal?: AbortSignal) =>
  api.post<ReportPreview>(`${path(report)}/preview`, request, { signal });

export const exportReport = (report: string, request: ReportExportRequest, signal?: AbortSignal) =>
  api.file(`${path(report)}/export`, { method: "POST", body: JSON.stringify(request), signal });
