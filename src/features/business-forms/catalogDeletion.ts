import type { CatalogDeletion, CatalogDeletionUse } from "./api/catalogResponse";

type Translate = (key: string, options?: Record<string, unknown>) => string;

function formatFormCounts(t: Translate, use: CatalogDeletionUse): string | null {
  const versions = (use.versionCount ?? 0) > 0 ? t("catalogs.deletion.versions", { count: use.versionCount }) : null;
  const responses = (use.responseCount ?? 0) > 0 ? t("catalogs.deletion.responses", { count: use.responseCount }) : null;
  if (versions && responses) return t("catalogs.deletion.countsJoin", { versions, responses });
  return versions ?? responses;
}

function formatUsePhrase(t: Translate, use: CatalogDeletionUse, mode: "present" | "started"): string {
  const prefix = "catalogs.deletion." + mode + ".";
  switch (use.kind) {
    case "forms": {
      if (!use.name) return t(prefix + "formsUnnamed", { count: use.count });
      const counts = formatFormCounts(t, use);
      return counts ? t(prefix + "formsNamedCounts", { name: use.name, counts }) : t(prefix + "formsNamed", { name: use.name });
    }
    case "records":
      return use.name
        ? t(prefix + "recordsNamed", { name: use.name, count: use.count })
        : t(prefix + "recordsUnnamed", { count: use.count });
    case "rules":
      return use.name ? t(prefix + "rulesNamed", { name: use.name }) : t(prefix + "rulesUnnamed");
    case "suggestions":
      return use.name ? t(prefix + "suggestionsNamed", { name: use.name }) : t(prefix + "suggestionsUnnamed");
    case "catalogs":
      return use.name ? t(prefix + "catalogsNamed", { name: use.name }) : t(prefix + "catalogsUnnamed");
    case "people":
      return use.name ? t(prefix + "peopleNamed", { name: use.name }) : t(prefix + "peopleUnnamed");
  }
}

/** Why a catalog cannot be deleted (BC1-A), shown in the tooltip of ⋮ «Borrar» and the list's trash icon; null when deletable. */
export function catalogDeletionDisabledReason(t: Translate, deletion: CatalogDeletion | undefined): string | null {
  if (!deletion || deletion.canDelete) return null;
  const first = deletion.uses[0];
  return first
    ? t("catalogs.deletion.inUseReason", { use: formatUsePhrase(t, first, "present") })
    : t("catalogs.deletion.inUseFallback");
}

/** The red conflict message inside the open confirmation dialog when a 409 `Forms.Catalog.InUse` arrives. */
export function catalogStartedInUseMessage(t: Translate, uses: readonly CatalogDeletionUse[] | null): string {
  const first = uses?.[0];
  return first
    ? t("catalogs.deletion.startedInUse", { use: formatUsePhrase(t, first, "started") })
    : t("catalogs.deletion.startedInUseFallback");
}

/** The confirmation sentence of «¿Borrar «X»?», naming the options (or filters), that nothing used it, and that it cannot be undone. */
export function catalogDeletionDescription(t: Translate, itemsCount: number | null): string {
  if (itemsCount === null) return t("catalogs.deletion.descriptionFilters");
  if (itemsCount === 0) return t("catalogs.deletion.descriptionWithoutOptions");
  return t("catalogs.deletion.descriptionWithOptions", { count: itemsCount });
}
