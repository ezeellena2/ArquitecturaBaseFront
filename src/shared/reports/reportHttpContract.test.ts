import { expect, it } from "vitest";
import { z } from "zod";
import { httpCohort } from "@/test/httpCohort";
import type { ReportDefinition, ReportListItem, ReportPreview, ReportSearch } from "./api";

const cohort = httpCohort("reports");

// Strict on both sides: a field the server adds or leaves out fails here, and one the types of the screens lack does not compile.
const tone = z.enum(["Neutral", "Success", "Warning", "Danger"]), id = z.string().min(1), text = z.string().min(1);
const list: z.ZodType<ReportListItem[]> = z.array(z.strictObject({ key: id, title: text, area: z.strictObject({ name: text, icon: text }).nullable() }));
const definition: z.ZodType<ReportDefinition> = z.strictObject({
  key: id, title: text, one: text, many: text,
  columns: z.array(z.strictObject({ id, title: text, type: z.enum(["Text", "Code", "Number", "Date", "Moment", "State"]), strong: z.boolean(), hidden: z.boolean() })).min(1),
  searchLabel: text.nullable(),
  filters: z.array(z.strictObject({ id, title: text, any: text, several: z.boolean(), pinned: z.boolean() })),
  sort: id.nullable(), hasTotals: z.boolean(), hasCharts: z.boolean(),
  detail: z.strictObject({ one: text, many: text }).nullable(),
  files: z.array(z.enum(["Pdf", "Excel"])).min(1), canExport: z.boolean(), maximumRecords: z.number().int().positive(),
});
const search: z.ZodType<ReportSearch> = z.strictObject({
  page: z.strictObject({
    items: z.array(z.strictObject({ key: id, cells: z.array(z.strictObject({ text: text.nullable(), tone })) })),
    page: z.number().int(), pageSize: z.number().int(), totalCount: z.number().int(), totalPages: z.number().int(), hasPrevious: z.boolean(), hasNext: z.boolean(),
  }),
  totals: z.array(z.strictObject({ title: text, value: text, detail: text })),
  charts: z.array(z.strictObject({
    filter: id, measure: id, title: text, byPeriod: z.boolean(),
    bars: z.array(z.strictObject({ option: id.nullable(), label: text, value: z.number(), brief: text, exact: text, share: text.nullable() })),
  })),
  options: z.array(z.strictObject({ filter: id, options: z.array(z.strictObject({ value: id, label: text })) })),
  readAtUtc: z.iso.datetime(),
});
const preview: z.ZodType<ReportPreview> = z.strictObject({
  fileName: text, records: z.number().int(), detailRows: z.number().int().nullable(),
  filters: z.array(z.strictObject({ title: text, names: z.array(text).min(1) })),
  sheet: z.strictObject({ number: z.number().int(), count: z.number().int(), image: z.base64() }).nullable(),
  rows: z.strictObject({
    columns: z.array(z.strictObject({ title: text, numeric: z.boolean() })),
    items: z.array(z.strictObject({ cells: z.array(text.nullable()), starts: z.boolean() })),
  }).nullable(),
});

it("qualifies the unchanged bodies of the test report exported by the backend", () => {
  expect(cohort.verify().captures.map(capture => capture.name)).toEqual(["report-en.json", "report-es.json", "report-preview-excel-en.json", "report-preview-excel-es.json",
    "report-preview-pdf-es.json", "report-search-en.json", "report-search-es.json", "reports-en.json", "reports-es.json"]);
});

it.each(["es", "en"])("reads the sheet, a page and the Excel of a report as they come (%s)", language => {
  const sheet = definition.parse(cohort.json(`report-${language}.json`)), found = search.parse(cohort.json(`report-search-${language}.json`));
  const excel = preview.parse(cohort.json(`report-preview-excel-${language}.json`));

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

it.each([["es", "Ventas", "Comercial"], ["en", "Sales", "Sales team"]])("reads the reports of an account as they come (%s)", (language, title, name) => {
  expect(list.parse(cohort.json(`reports-${language}.json`))).toEqual([{ key: "test-sales", title, area: { name, icon: "🛒" } }]);
});

it("reads a sheet of the PDF as an image", () => {
  const pdf = preview.parse(cohort.json("report-preview-pdf-es.json"));

  expect([pdf.rows, pdf.sheet!.number]).toEqual([null, 1]);
  // The first bytes of a PNG, in base 64.
  expect(pdf.sheet!.image.startsWith("iVBORw0KGgo")).toBe(true);
});
