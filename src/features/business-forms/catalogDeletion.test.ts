import { beforeAll, describe, expect, it } from "vitest";
import i18n from "@/shared/i18n";
import { catalogDeletionDescription, catalogDeletionDisabledReason, catalogStartedInUseMessage } from "./catalogDeletion";

beforeAll(async () => {
  await i18n.loadLanguages(["es", "en"]);
});

describe("catalogDeletion text formatting", () => {
  it("formats confirmation descriptions for Manual (0, 1, N options) and Filters catalogs in es and en", () => {
    const es = i18n.getFixedT("es", "forms");
    const en = i18n.getFixedT("en", "forms");

    expect(catalogDeletionDescription(es, 3)).toBe(
      "Se borra con sus 3 opciones. No lo usó ningún formulario, respuesta, regla, otro catálogo ni dato de las personas. No se puede deshacer.",
    );
    expect(catalogDeletionDescription(es, 1)).toBe(
      "Se borra con su opción. No lo usó ningún formulario, respuesta, regla, otro catálogo ni dato de las personas. No se puede deshacer.",
    );
    expect(catalogDeletionDescription(es, 0)).toBe(
      "Se borra sin opciones. No lo usó ningún formulario, respuesta, regla, otro catálogo ni dato de las personas. No se puede deshacer.",
    );
    expect(catalogDeletionDescription(es, null)).toBe(
      "Se borra con sus filtros. No lo usó ningún formulario, respuesta, regla, otro catálogo ni dato de las personas. No se puede deshacer.",
    );

    expect(catalogDeletionDescription(en, 3)).toBe(
      "It will be deleted with its 3 options. No form, response, rule, other catalog or person data has used it. This cannot be undone.",
    );
    expect(catalogDeletionDescription(en, null)).toBe(
      "It will be deleted with its filters. No form, response, rule, other catalog or person data has used it. This cannot be undone.",
    );
  });

  it("formats disabled reasons and 409 InUse messages across all 6 usage kinds, named and unnamed", () => {
    const es = i18n.getFixedT("es", "forms");
    const en = i18n.getFixedT("en", "forms");

    expect(catalogDeletionDisabledReason(es, { canDelete: true, revision: 1, itemsCount: 3, uses: [] })).toBeNull();
    expect(catalogDeletionDisabledReason(es, {
      canDelete: false, revision: 1, itemsCount: 3,
      uses: [{ kind: "forms", name: "Visita a clientes", count: 1, versionCount: 2, responseCount: 14 }],
    })).toBe("No se puede borrar: lo usa «Visita a clientes» (2 versiones y 14 respuestas). Podés darlo de baja.");

    expect(catalogDeletionDisabledReason(en, {
      canDelete: false, revision: 1, itemsCount: 3,
      uses: [{ kind: "forms", name: "Customer visit", count: 1, versionCount: 1, responseCount: 0 }],
    })).toBe("It can't be deleted: “Customer visit” uses it (1 version). You can deactivate it.");

    expect(catalogStartedInUseMessage(es, [
      { kind: "forms", name: "Pedido de visita", count: 1, versionCount: 0, responseCount: 0 },
    ])).toBe("Ya no se puede borrar: mientras tanto lo empezó a usar «Pedido de visita». Podés darlo de baja.");

    expect(catalogDeletionDisabledReason(es, {
      canDelete: false, revision: 1, itemsCount: 3,
      uses: [{ kind: "records", name: "Visita", count: 2 }],
    })).toBe("No se puede borrar: lo usan 2 respuestas de «Visita». Podés darlo de baja.");

    expect(catalogDeletionDisabledReason(es, {
      canDelete: false, revision: 1, itemsCount: 3,
      uses: [{ kind: "rules", name: "Visita", count: 1 }],
    })).toBe("No se puede borrar: lo usan las reglas de «Visita». Podés darlo de baja.");

    expect(catalogDeletionDisabledReason(es, {
      canDelete: false, revision: 1, itemsCount: 3,
      uses: [{ kind: "suggestions", name: null, count: 1 }],
    })).toBe("No se puede borrar: lo usa una sugerencia. Podés darlo de baja.");

    expect(catalogDeletionDisabledReason(es, {
      canDelete: false, revision: 1, itemsCount: 3,
      uses: [{ kind: "catalogs", name: "Sucursales", count: 1 }],
    })).toBe("No se puede borrar: lo usa el catálogo «Sucursales». Podés darlo de baja.");

    expect(catalogDeletionDisabledReason(es, {
      canDelete: false, revision: 1, itemsCount: 3,
      uses: [{ kind: "people", name: "Zona", count: 1 }],
    })).toBe("No se puede borrar: lo usa el dato de las personas «Zona». Podés darlo de baja.");
  });
});
