import { expect, it } from "vitest";
import { z } from "zod";
import { httpCohort } from "@/test/httpCohort";
import { tabOf } from "./api";
import type { ReportDefinition, ReportListItem, ReportPreview, ReportRecord, ReportSearch } from "./api";

const cohort = httpCohort("reports");

// Strict on both sides: a field the server adds or leaves out fails here, and one the types of the screens lack does not compile.
const tone = z.enum(["Neutral", "Success", "Warning", "Danger", "Muted"]), id = z.string().min(1), text = z.string().min(1);
const cell = z.strictObject({ text: text.nullable(), tone }), legend = z.strictObject({ marked: text, rest: text }).nullable();
const list: z.ZodType<ReportListItem[]> = z.array(z.strictObject({ key: id, title: text, area: z.strictObject({ name: text, icon: text }) }));
const tab = z.strictObject({
  id, name: text, title: text, one: text, many: text,
  columns: z.array(z.strictObject({ id, title: text, type: z.enum(["Text", "Code", "Number", "Date", "Moment", "State"]), strong: z.boolean(), hidden: z.boolean(),
    orderTexts: z.strictObject({ ascending: text, descending: text }).nullable() })).min(1),
  searchLabel: text.nullable(),
  filters: z.array(z.strictObject({ id, title: text, any: text, several: z.boolean(), pinned: z.boolean() })),
  sort: id.nullable(), totals: z.number().int().min(0), charts: z.array(z.strictObject({ filter: id, measure: id, title: text, byPeriod: z.boolean(), legend })),
  detail: z.strictObject({ one: text, many: text }).nullable(),
  files: z.array(z.enum(["Pdf", "Excel"])).min(1), empty: text.nullable(),
});
const definition: z.ZodType<ReportDefinition> = z.strictObject({ key: id, title: text, tabs: z.array(tab).min(1), canExport: z.boolean(), maximumRecords: z.number().int().positive() });
const search: z.ZodType<ReportSearch> = z.strictObject({
  page: z.strictObject({
    items: z.array(z.strictObject({ key: id, cells: z.array(cell) })),
    page: z.number().int(), pageSize: z.number().int(), totalCount: z.number().int(), totalPages: z.number().int(), hasPrevious: z.boolean(), hasNext: z.boolean(),
  }),
  totals: z.array(z.strictObject({ title: text, value: text, detail: text, choice: z.strictObject({ filter: id, option: id }).nullable() })),
  charts: z.array(z.strictObject({
    filter: id, measure: id, title: text, byPeriod: z.boolean(), legend,
    bars: z.array(z.strictObject({ option: id.nullable(), label: text, value: z.number(), brief: text, exact: text, share: text.nullable(),
      marked: z.strictObject({ value: z.number().positive(), exact: text }).nullable() })),
  })),
  options: z.array(z.strictObject({ filter: id, options: z.array(z.strictObject({ value: id, label: text })) })),
  note: text.nullable(), counts: z.array(z.strictObject({ tab: id, records: z.number().int() })), dataFrom: text,
});
const record: z.ZodType<ReportRecord> = z.strictObject({
  title: text, state: cell.nullable(), data: z.array(z.strictObject({ title: text, value: cell })).min(1),
  inside: z.strictObject({ title: text, columns: z.array(z.strictObject({ title: text, numeric: z.boolean() })).min(1), rows: z.array(z.array(cell)) }).nullable(),
});
const preview: z.ZodType<ReportPreview> = z.strictObject({
  fileName: text, records: z.number().int(), detailRows: z.number().int().nullable(),
  filters: z.array(z.strictObject({ title: text, names: z.array(text).min(1) })),
  sheet: z.strictObject({ number: z.number().int(), count: z.number().int(), image: z.base64() }).nullable(),
  rows: z.strictObject({
    columns: z.array(z.strictObject({ title: text, numeric: z.boolean() })),
    items: z.array(z.strictObject({ cells: z.array(text.nullable()), starts: z.boolean() })), note: text.nullable(),
  }).nullable(),
});

it("qualifies the unchanged bodies of the test reports exported by the backend", () => {
  expect(cohort.verify().captures.map(capture => capture.name)).toEqual(["report-en.json", "report-es.json", "report-preview-excel-en.json", "report-preview-excel-es.json",
    "report-preview-pdf-es.json", "report-record-en.json", "report-record-es.json", "report-search-en.json", "report-search-es.json", "report-tabs-boxes-en.json", "report-tabs-boxes-es.json",
    "report-tabs-chosen-en.json", "report-tabs-chosen-es.json", "report-tabs-en.json", "report-tabs-es.json", "report-tabs-search-en.json", "report-tabs-search-es.json", "reports-en.json", "reports-es.json"]);
});

it.each(["es", "en"])("reads the sheet, a page and the Excel of a report as they come (%s)", language => {
  const report = definition.parse(cohort.json(`report-${language}.json`)), sheet = tabOf(report, null), found = search.parse(cohort.json(`report-search-${language}.json`));
  const excel = preview.parse(cohort.json(`report-preview-excel-${language}.json`));

  expect([report.tabs.length, found.counts, found.note]).toEqual([1, [], null]);
  // A cell per column in sight, options for every filter and, in a chart by period, no share of anything.
  const visible = sheet.columns.filter(column => !column.hidden).length;
  expect(new Set(found.page.items.map(row => row.cells.length))).toEqual(new Set([visible]));
  expect(found.options.map(options => options.filter)).toEqual(sheet.filters.map(filter => filter.id));
  expect(found.charts.map(chart => [chart.byPeriod, chart.bars.every(bar => bar.share === null)])).toEqual([[true, true], [false, false]]);
  // Only what a chart leaves out has no option of its own.
  expect(found.charts[1]!.bars.map(bar => bar.option === null)).toEqual([...Array.from({ length: 7 }, () => false), true]);
  expect(new Set(excel.rows!.items.map(row => row.cells.length))).toEqual(new Set([excel.rows!.columns.length]));
  expect([excel.sheet, excel.rows!.items.length, excel.rows!.items[0]!.starts]).toEqual([null, 20, true]);
});

it.each([["es", "Vencido", "Sin dato"], ["en", "Overdue", "No data"]])("reads a report with tabs, a tab with something chosen and a record as they come (%s)", (language, overdue, missing) => {
  const report = definition.parse(cohort.json(`report-tabs-${language}.json`)), first = search.parse(cohort.json(`report-tabs-search-${language}.json`));
  const chosen = search.parse(cohort.json(`report-tabs-chosen-${language}.json`)), boxes = search.parse(cohort.json(`report-tabs-boxes-${language}.json`));
  const opened = record.parse(cohort.json(`report-record-${language}.json`));

  expect(report.tabs.map(tab => tab.id)).toEqual(["pending", "customers", "boxes", "missing"]);
  expect([tabOf(report, "boxes").id, tabOf(report, "another").id]).toEqual(["boxes", "pending"]);
  // The sheet says how many totals and which charts come, so that their place can wait for them.
  expect([first.totals.length, first.charts.map(({ filter, title }) => [filter, title])]).toEqual([report.tabs[0]!.totals, report.tabs[0]!.charts.map(({ filter, title }) => [filter, title])]);
  // What is touched keeps the others in sight: the same bars, with only the records of the one that is chosen.
  expect(chosen.charts[1]!.bars.length).toBeGreaterThan(1);
  expect([chosen.page.totalCount, first.counts, chosen.counts]).toEqual([1, [{ tab: "missing", records: 3 }], [{ tab: "missing", records: 2 }]]);
  expect(first.charts[0]!.bars[0]).toMatchObject({ option: "overdue", label: overdue, marked: { exact: first.charts[0]!.bars[0]!.exact } });
  expect(boxes.page.items.map(row => row.cells[3])).toEqual(Array.from({ length: 4 }, () => ({ text: missing, tone: "Muted" })));
  expect([opened.state?.tone, opened.inside!.rows.length, opened.inside!.columns.length]).toEqual(["Danger", 6, opened.inside!.rows[0]!.length]);
});

it.each([["es", "Ventas", "Comercial"], ["en", "Sales", "Sales team"]])("reads the reports of an account as they come (%s)", (language, title, name) => {
  expect(list.parse(cohort.json(`reports-${language}.json`))).toEqual([{ key: "test-sales", title, area: { name, icon: "🛒" } }]);
});

it("reads a sheet of the PDF as an image", () => {
  const pdf = preview.parse(cohort.json("report-preview-pdf-es.json"));

  expect([pdf.rows, pdf.sheet!.number]).toEqual([null, 1]);
  // The first bytes of a PNG, in base 64.
  expect(pdf.sheet!.image.startsWith("iVBORw0KGgo")).toBe(true);
});
