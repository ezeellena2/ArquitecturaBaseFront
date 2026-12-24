import { api } from "@/shared/api/httpClient";
import type { PagedResult } from "@/shared/api/pagedResult";

/// The contract of any report of the server (ADR 0055). Its texts, its numbers and its dates come written in the language of the
/// request, the same ones its PDF and its Excel have: here nothing is formatted or added up again.
export type ReportColumnType = "Text" | "Code" | "Number" | "Date" | "Moment" | "State";
export type ReportTone = "Neutral" | "Success" | "Warning" | "Danger" | "Muted";
export type ReportFile = "Pdf" | "Excel";
export type ReportPart = "Totals" | "Charts" | "Table";

/// `orderTexts` are the words of its two orders when it has its own: «lo más urgente primero».
export interface ReportColumn { id: string; title: string; type: ReportColumnType; strong: boolean; hidden: boolean; orderTexts: { ascending: string; descending: string } | null }
export interface ReportFilter { id: string; title: string; any: string; several: boolean; pinned: boolean }

/// The names of the two parts of a bar: what stands out and the rest.
export interface ReportLegend { marked: string; rest: string }

/// A report the account can see, for the menu, with the area it goes in.
export interface ReportListItem { key: string; title: string; area: { name: string; icon: string } }

/// The sheet of a report: its tabs, before reading any of their rows. One without tabs has a single one, which the screen does not draw.
export interface ReportDefinition {
  key: string;
  title: string;
  tabs: readonly ReportTab[];
  canExport: boolean;
  maximumRecords: number;
}

export interface ReportTab {
  id: string;
  /// What its tab says («A cobrar») and what it lists («Facturas a cobrar»).
  name: string;
  title: string;
  /// What each record is, in lower case: «venta», «ventas».
  one: string;
  many: string;
  columns: readonly ReportColumn[];
  searchLabel: string | null;
  filters: readonly ReportFilter[];
  sort: string | null;
  /// How many it has, and its charts without their bars: the screen keeps their place while they arrive.
  totals: number;
  charts: readonly Omit<ReportChart, "bars">[];
  /// What each record has inside («artículo», «artículos»), when the Excel can take a row of each.
  detail: { one: string; many: string } | null;
  files: readonly ReportFile[];
  /// What the table says without anything, when it has its own words.
  empty: string | null;
}

/// The tab that is seen, or the first one without its id.
export const tabOf = ({ tabs }: ReportDefinition, id: string | null | undefined): ReportTab => tabs.find(tab => tab.id === id) ?? tabs[0]!;

/// What is filtered, searched and ordered in a tab, with the ids of the report. The filters can be of any tab: each one uses its own.
export interface ReportQuery {
  tab?: string;
  filters: Readonly<Record<string, readonly string[]>>;
  search?: string;
  sort?: string;
}

export interface ReportCell { text: string | null; tone: ReportTone }
export interface ReportRow { key: string; cells: readonly ReportCell[] }
/// With `choice`, touching it leaves only that option of the filter.
export interface ReportTotal { title: string; value: string; detail: string; choice: { filter: string; option: string } | null }
/// `option` is null for what a chart leaves out («Otras 4 opciones»); `marked` is the part of it that stands out, such as what is overdue.
export interface ReportBar { option: string | null; label: string; value: number; brief: string; exact: string; share: string | null; marked: { value: number; exact: string } | null }
export interface ReportChart { filter: string; measure: string; title: string; byPeriod: boolean; legend: ReportLegend | null; bars: readonly ReportBar[] }
export interface ReportFilterOptions { filter: string; options: readonly { value: string; label: string }[] }

export interface ReportSearch {
  page: PagedResult<ReportRow>;
  totals: readonly ReportTotal[];
  charts: readonly ReportChart[];
  options: readonly ReportFilterOptions[];
  /// The fact under the table: «2 de menos de $ 100 suman $ 80 y no se listan».
  note: string | null;
  /// How many records have the tabs that say it.
  counts: readonly { tab: string; records: number }[];
  /// «Datos del 23/12/2026, 8:40».
  dataFrom: string;
}

/// A record of the list with everything it has, and what it has inside with its title («Artículos (3)»).
export interface ReportRecord {
  title: string;
  state: ReportCell | null;
  data: readonly { title: string; value: ReportCell }[];
  inside: { title: string; columns: readonly { title: string; numeric: boolean }[]; rows: readonly (readonly ReportCell[])[] } | null;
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
  rows: { columns: readonly { title: string; numeric: boolean }[]; items: readonly { cells: readonly (string | null)[]; starts: boolean }[]; note: string | null } | null;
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

export const openReportRecord = (report: string, request: ReportQuery & { record: string }, signal?: AbortSignal) =>
  api.post<ReportRecord>(`${path(report)}/record`, request, { signal });

export const previewReport = (report: string, request: ReportExportRequest & { sheet?: number }, signal?: AbortSignal) =>
  api.post<ReportPreview>(`${path(report)}/preview`, request, { signal });

export const exportReport = (report: string, request: ReportExportRequest, signal?: AbortSignal) =>
  api.file(`${path(report)}/export`, { method: "POST", body: JSON.stringify(request), signal });
