// Bodies are unchanged HTTP bytes from the backend producer; see fixtures/forms-http/provenance.json.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { httpCohort } from "@/test/httpCohort";
import { openDraftSession } from "../draftSession";
import acceptedFixture from "@/test/fixtures/forms-http/published/accepted.json";
import acceptedStatusFixture from "@/test/fixtures/forms-http/published/accepted-status.json";
import publishedStatusFixture from "@/test/fixtures/forms-http/published/status-es.json";
import failedStatusFixture from "@/test/fixtures/forms-http/failed/status-en.json";
import publishedListFixture from "@/test/fixtures/forms-http/published/list-es.json";
import draftListFixture from "@/test/fixtures/forms-http/published/draft-list.json";
import failedDetailFixture from "@/test/fixtures/forms-http/failed/detail-es.json";
import { readFolder, readFolderDeletion, readFolderForms, readFolderTree, readFormMenu, readItemFolders } from "./folders";
import { readSuggestionOptions } from "./suggestions";
import { readFormCommit, readFormDetail, readFormPage, readFormPublicationReceipt, readFormPublicationStatus, readFormPublicationCheck } from "./response";

import firstCheckFixture from "@/test/fixtures/forms-http/published/check-unavailable.json";
import nextCheckFixture from "@/test/fixtures/forms-http/published/check-next-unavailable.json";

// A fresh producer directory exercises these same guards without updating checked-in fixtures.
const input = process.env.FORMS_HTTP_CONTRACT_INPUT;
const body = <T,>(fallback: T, path: string): T => input ? JSON.parse(readFileSync(resolve(input, path), "utf8")) as T : fallback;
const accepted = body(acceptedFixture, "published/accepted.json");
const acceptedStatus = body(acceptedStatusFixture, "published/accepted-status.json");
const publishedStatus = body(publishedStatusFixture, "published/status-es.json");
const failedStatus = body(failedStatusFixture, "failed/status-en.json");
const publishedList = body(publishedListFixture, "published/list-es.json");
const draftList = body(draftListFixture, "published/draft-list.json");
const failedDetail = body(failedDetailFixture, "failed/detail-es.json");
const firstCheck = body(firstCheckFixture, "published/check-unavailable.json");
const nextCheck = body(nextCheckFixture, "published/check-next-unavailable.json");

describe("Actual backend HTTP contract", () => {
  it("reads Draft and Published lists including the active version number", () => {
    expect(readFormPage(draftList).items[0]?.displayState).toBe("Draft");
    expect(readFormPage(publishedList).items[0]).toMatchObject({ displayState: "Published", activeVersionNumber: 1 });
  });
  it("reads acceptance, empty issues during polling, publication and translated failure", () => {
    expect(readFormPublicationReceipt(accepted, accepted.definitionId, accepted.requestId, accepted.draftRevision).state).toBe("Accepted");
    for (const body of [acceptedStatus, publishedStatus, failedStatus]) expect(readFormPublicationStatus(body, body.definitionId, body.requestId)).toEqual(body);
    expect(readFormDetail(failedDetail).publication.currentOperation?.state).toBe("Failed");
    expect(failedStatus.issues[0]).toMatchObject({ fieldId: failedDetail.definition.draft.fields[0]?.fieldId, culture: "en" });
  });
  it("reads the next version number from actual checks before and after publication", () => {
    expect(readFormPublicationCheck(firstCheck, firstCheck.definitionId, firstCheck.draftRevision, [])).toEqual(firstCheck);
    expect(readFormPublicationCheck(nextCheck, nextCheck.definitionId, nextCheck.draftRevision, [])).toEqual(nextCheck);
    expect([firstCheck.nextVersionNumber, nextCheck.nextVersionNumber]).toEqual([1, 2]);
    expect(firstCheck.checkToken).toBeNull();
    expect(nextCheck.canAccept).toBe(false);
  });
  it("rejects missing or null issues rather than concealing drift from the actual HTTP contract", () => {
    const { issues, ...missing } = acceptedStatus;
    expect(issues).toEqual([]);
    expect(() => readFormPublicationStatus(missing, accepted.definitionId, accepted.requestId)).toThrow("Unsupported form response.");
    expect(() => readFormPublicationStatus({ ...acceptedStatus, issues: null }, accepted.definitionId, accepted.requestId)).toThrow("Unsupported form response.");
  });
});

// document-reading, library and location-contact arrived with the 2026-11-17 export, still without a reader here; app-only and
// folders are read below (AB-69).
it("verifies all ninety-six exact form captures from the common final run", () => {
 const provenance=httpCohort("forms").verify();
 expect(provenance.sources.some(source=>source.path.endsWith("FormHttpContractFixturesTests.cs"))).toBe(true);
 expect(provenance.sources.some(source=>source.path.endsWith("FormPublicationCheckTests.cs"))).toBe(true);
 expect(provenance.sources.some(source=>source.path.endsWith("FormPublicationLanguageTests.cs"))).toBe(true);
 expect(provenance.sources.some(source=>source.path.endsWith("FormRecipientFilterIntegrationTests.cs"))).toBe(true);
 expect(provenance.captures.map(entry=>entry.name).sort()).toEqual(["published/accepted-status.json","published/accepted.json","published/check-next-unavailable.json","published/check-unavailable.json","published/created.json","published/detail-en.json","published/detail-es.json","published/draft-detail.json","published/draft-list.json","published/list-en.json","published/list-es.json","published/status-en.json","published/status-es.json","failed/accepted-status.json","failed/accepted.json","failed/check-next-unavailable.json","failed/check-unavailable.json","failed/created.json","failed/detail-en.json","failed/detail-es.json","failed/draft-detail.json","failed/draft-list.json","failed/list-en.json","failed/list-es.json","failed/status-en.json","failed/status-es.json","budget-http/es.json","budget-http/en.json","multiple-choice/draft.json","multiple-choice/catalog-too-large.json","rows/draft.json","rows/publication-check.json","rows/publication-check-moved.json","rows/publication-check-minimum.json","sections/draft.json","sections/publication-check.json",...(["es","en"] as const).flatMap(culture=>["recipient-maximum-fixed","recipient-maximum-person","recipient-missing","recipient-ready","recipient-samples","recipient-unavailable","source-check-warnings","source-draft"].map(kind=>"recipient-filters/"+kind+"-"+culture+".json")),...(["es","en"] as const).flatMap(original=>[1,2,3].flatMap(version=>["check","status","detail"].map(kind=>"languages/"+original+"/v"+version+"-"+kind+".json"))),...["accepted","created","detail-es","list-es","status-es","suggestion-options-es"].map(name=>"app-only/"+name+".json"),...["check-lookup-invalid-es","copy-transfer-receipt","detail-es","draft-saved","entry-bank-account-invalid-es","entry-tax-id-invalid-es","library-es","stats-es"].map(name=>"document-reading/"+name+".json"),...["created","deletion","forms-saved","forms","item-folders","menu-es","menu-manager-es","tree-designs-es"].map(name=>"folders/"+name+".json"),"library/copy-created.json","library/list-es.json","location-contact/detail-es.json","location-contact/draft-saved.json"].sort());
});

// Run after the joint backend export; missing captures are not replaced with synthetic defaults.
for (const original of ["es", "en"] as const) it("reads sealed language additions and removals with " + original + " as the original from actual HTTP", () => {
  const secondary = original === "es" ? "en" : "es";
  const cohort = httpCohort("forms");
  const versionIds: string[] = [];
  for (const version of [1, 2, 3]) {
    const path = "languages/" + original + "/v" + version;
    const detail = readFormDetail(cohort.json(path + "-detail.json"));
    const fields = openDraftSession({ actorId: "contract", editorId: "language" }, detail.definition).value.draft.fields;
    const checked = readFormPublicationCheck(cohort.json(path + "-check.json"), detail.definition.id, detail.definition.revision, fields);
    const operation = detail.publication.currentOperation!;
    const status = readFormPublicationStatus(cohort.json(path + "-status.json"), detail.definition.id, operation.requestId!);
    const active = detail.publication.activeVersion!;
    const cultures = version === 2 ? ["en", "es"] : [original];
    expect(checked.nextVersionNumber).toBe(version);
    expect(checked.issues).toEqual([]);
    expect(checked.channels.flatMap(channel => channel.cultures).sort()).toEqual(cultures);
    expect(checked.cultures.find(item => item.isOriginal)).toMatchObject({ culture: original, isComplete: true, missing: [] });
    const report = checked.cultures.find(item => item.culture === secondary)!;
    expect(report.isComplete).toBe(version === 2);
    expect(report.missing.length > 0).toBe(version !== 2);
    expect(checked.diff).toMatchObject({ baseVersionId: versionIds.at(-1) ?? null, addedCultures: version === 1 ? [original] : version === 2 ? [secondary] : [], removedCultures: version === 3 ? [secondary] : [] });
    expect(status).toMatchObject({ state: "Published", versionId: active.versionId, versionNumber: version, cultures: active.cultures });
    expect([...active.cultures].sort()).toEqual(cultures);
    versionIds.push(active.versionId);
  }
  expect(new Set(versionIds).size).toBe(3);
});

it("reads a form completed only in the app, published as soon as it is accepted, from actual HTTP", () => {
  const cohort = httpCohort("forms");
  const created = readFormCommit(cohort.json("app-only/created.json"));
  expect(created.definition.draft.appOnly).toBe(true);
  const { id, revision } = created.definition;
  const detail = readFormDetail(cohort.json("app-only/detail-es.json"));
  const active = detail.publication.activeVersion!;
  expect(detail.definition.id).toBe(id);
  expect(detail.definition.draft.appOnly).toBe(true);
  expect(active.appOnly).toBe(true);
  expect(detail.lifecycle.publishedOnlyInApp).toBe(true);
  const { requestId } = cohort.json("app-only/accepted.json") as { requestId: string };
  const receipt = readFormPublicationReceipt(cohort.json("app-only/accepted.json"), id, requestId, revision);
  const status = readFormPublicationStatus(cohort.json("app-only/status-es.json"), id, requestId);
  expect(receipt).toMatchObject({ state: "Published", versionId: active.versionId });
  expect(status).toMatchObject({ state: "Published", versionId: active.versionId, issues: [] });
  expect(readFormPage(cohort.json("app-only/list-es.json")).items.find(item => item.id === id)).toMatchObject({ displayState: "Published", appOnly: true });
  expect(readSuggestionOptions(cohort.json("app-only/suggestion-options-es.json")).destinations.length).toBeGreaterThan(0);
});

it("reads the folder tree, the menu and the forms of a folder from actual HTTP", () => {
  const cohort = httpCohort("forms");
  const tree = readFolderTree(cohort.json("folders/tree-designs-es.json"));
  expect(tree.canManage).toBe(true);
  expect(tree.folders.some(folder => folder.parentId !== null)).toBe(true);
  expect(readFolder(cohort.json("folders/created.json"))).toMatchObject({ parentId: null, revision: 1 });
  expect(readFolderDeletion(cohort.json("folders/deletion.json"))).toEqual({ revision: 1, subfolderCount: 1, formCount: 2, catalogCount: 1 });
  expect(readItemFolders(cohort.json("folders/item-folders.json"))).toEqual({ folderIds: [] });
  const [before, saved] = ["forms", "forms-saved"].map(name => readFolderForms(cohort.json("folders/" + name + ".json")).formIds);
  expect(saved).toHaveLength(3);
  expect(saved).not.toEqual(before);
  // Whoever only completes forms gets neither empty folders nor catalogs; whoever administers them gets both.
  const reader = readFormMenu(cohort.json("folders/menu-es.json"));
  const manager = readFormMenu(cohort.json("folders/menu-manager-es.json"));
  expect(reader.canManage).toBe(false);
  expect(reader.menus.some(menu => menu.groups.length > 0)).toBe(true);
  expect(manager.canManage).toBe(true);
  expect(manager.menus.some(menu => menu.forms.length === 0 && menu.groups.length === 0)).toBe(true);
  expect(manager.menus.some(menu => menu.catalogCount > 0)).toBe(true);
});
