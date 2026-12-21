import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import type { ArcaCheck, ArcaInstalledService } from "./api";
import { ServiceRows } from "./ServiceRows";

const services: ArcaInstalledService[] = [{ code: "ws_sr_constancia_inscripcion", family: "Registry", required: true, delegated: false },
  { code: "wsfe", family: "Invoicing", required: false, delegated: true }];
const failed = (service: string, failureCode: string | null): ArcaCheck =>
  ({ service, status: "Failed", failureCode, ticketExpiresAtUtc: "2026-11-05T23:00:00Z", retryAfterUtc: null });
const renderRows = (checks: ArcaCheck[]) => renderWithProviders(<ServiceRows services={services} checks={checks} tested alias="plataforma" />);

describe("ServiceRows", () => {
  // R1-01: a test that fails for the data ARCA has, not for a permission, says what is missing.
  it.each([
    ["ws_sr_constancia_inscripcion", "Arca.Registry.VatConditionUnclear", "La constancia tiene observaciones que no dejan saber la condición frente al IVA: revisala en ARCA"],
    ["ws_sr_constancia_inscripcion", "registry.withoutData", "ARCA no devolvió los datos de la CUIT: revisá que sea la correcta"],
    ["wsfe", "Arca.Invoicing.IssuerNotRegistered", "La CUIT no está inscripta en IVA ni en el monotributo: no puede facturar"],
  ])("says what is missing when %s fails with %s", async (service, code, text) => {
    renderRows([failed(service, code)]);

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByText("ARCA rechazó la consulta")).not.toBeInTheDocument();
  });

  it("keeps the general rejection for another code or none", async () => {
    renderRows([failed("ws_sr_constancia_inscripcion", "Arca.Registry.Unexpected"), failed("wsfe", null)]);

    expect(await screen.findAllByText("ARCA rechazó la consulta")).toHaveLength(2);
  });
});
