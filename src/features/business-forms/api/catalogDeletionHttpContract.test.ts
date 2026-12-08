import { expect, it } from "vitest";
import { http } from "msw";
import { httpCohort } from "@/test/httpCohort";
import { server } from "@/test/mocks/server";
import { readCatalog, readCatalogPage } from "./catalogResponse";
import { readCatalogInUseUses } from "./catalogFieldFeedback";
import { deleteCatalog, fetchCatalog, fetchCatalogPage } from "./catalogs";

const cohort = httpCohort("catalogDeletion");

it("verifies the 8 exact BC1-A catalog deletion captures and their producer provenance", () => {
  const provenance = cohort.verify();
  expect(provenance.sources.some(source => source.path.endsWith("FormCatalogDeletionIntegrationTests.cs"))).toBe(true);
  expect(provenance.captures.map(entry => entry.name).sort()).toEqual([
    "detail-unused-es.json",
    "detail-used-es.json",
    "in-use-en.json",
    "in-use-es.json",
    "list-en.json",
    "list-es.json",
    "list-without-forms-read-es.json",
    "revision-conflict-es.json",
  ]);
});

it("reads unused and used catalog details with their deletion projection", async () => {
  const unused = readCatalog(cohort.json("detail-unused-es.json"));
  expect(unused.deletion).toEqual({ canDelete: true, revision: 1, itemsCount: 3, uses: [] });
  server.use(http.get("/api/forms/catalogs/" + unused.id, () => cohort.response("detail-unused-es.json")));
  expect(await fetchCatalog(unused.id)).toEqual(unused);

  const used = readCatalog(cohort.json("detail-used-es.json"));
  expect(used.deletion).toEqual({
    canDelete: false,
    revision: 2,
    itemsCount: 3,
    uses: [
      { kind: "forms", name: "Pedir repuesto", count: 1, versionCount: 2, responseCount: 2 },
      { kind: "records", name: "Pedir repuesto", count: 2 },
    ],
  });
});

for (const culture of ["es", "en"] as const) {
  it("reads localized catalog pages and 409 InUse rejections in " + culture, async () => {
    const page = readCatalogPage(cohort.json("list-" + culture + ".json"));
    server.use(http.get("/api/forms/catalogs", () => cohort.response("list-" + culture + ".json")));
    expect(await fetchCatalogPage({ page: 1, pageSize: 20, sort: "name" })).toEqual(page);

    const externalRow = page.items.find(row => row.origin === "External");
    expect(externalRow?.deletion).toBeUndefined();
    const manualUnused = page.items.find(row => row.origin === "Manual" && row.deletion?.canDelete);
    expect(manualUnused?.deletion).toEqual({ canDelete: true, revision: 1, itemsCount: 3, uses: [] });
    const filtersUnused = page.items.find(row => row.origin === "Filters" && row.deletion?.canDelete);
    expect(filtersUnused?.deletion).toEqual({ canDelete: true, revision: 1, itemsCount: null, uses: [] });

    const usedRow = page.items.find(row => row.deletion && !row.deletion.canDelete)!;
    const expectedFormName = culture === "es" ? "Pedir repuesto" : "Request a spare part";
    expect(usedRow.deletion?.uses[0]).toEqual({
      kind: "forms",
      name: expectedFormName,
      count: 1,
      versionCount: 2,
      responseCount: 2,
    });

    server.use(http.delete("/api/forms/catalogs/" + usedRow.id, () =>
      cohort.response("in-use-" + culture + ".json", 409, { "content-type": "application/problem+json" })));
    const problem = cohort.json("in-use-" + culture + ".json");
    await expect(deleteCatalog(usedRow.id, 2)).rejects.toMatchObject({
      status: 409,
      code: "Forms.Catalog.InUse",
      problem,
    });
    expect(readCatalogInUseUses(problem)?.[0]).toEqual({
      kind: "forms",
      name: expectedFormName,
      count: 1,
      versionCount: 2,
      responseCount: 2,
    });
  });
}

it("reads the privacy-filtered catalog list without formtemplates.read and the 409 RevisionConflict on DELETE", async () => {
  const privateList = readCatalogPage(cohort.json("list-without-forms-read-es.json"));
  const usedRow = privateList.items.find(row => row.deletion && !row.deletion.canDelete)!;
  expect(usedRow.deletion?.uses[0]).toEqual({ kind: "forms", name: null, count: 1 });

  server.use(http.delete("/api/forms/catalogs/" + usedRow.id, () =>
    cohort.response("revision-conflict-es.json", 409, { "content-type": "application/problem+json" })));
  await expect(deleteCatalog(usedRow.id, 99)).rejects.toMatchObject({
    status: 409,
    code: "Forms.Catalog.RevisionConflict",
    problem: cohort.json("revision-conflict-es.json"),
  });
});
