import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router";
import { usePermissions } from "@/auth/usePermissions";
import { useSystemPresentation } from "@/shared/api/presentation";
import { registerProblemReporter } from "@/shared/lib/reportProblem";
import type { NewRequestNavigationState } from "../newRequestDraft";

/**
 * «Reportar el problema» (SO60-A, JT60): while Soporte is installed and the person can ask for help, an error notice with a code
 * offers it, and the click opens «Nuevo pedido» with «Problema» and the notice's code. «Pantalla» is the screen of the error, the
 * one before Soporte that `supportContext` keeps, and Cancelar or Enviar go back to it. The code travels in the navigation state,
 * never in storage. Without the module or the permission nobody is registered, and no notice offers it.
 */
export function HelpdeskProblemReporter() {
  const { data: presentation } = useSystemPresentation();
  const { has } = usePermissions();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const enabled = presentation?.installedFeatures?.includes("helpdesk") === true && has("helpdesk.request");
  const returnTo = pathname + search;

  useEffect(() => {
    if (!enabled) return;
    return registerProblemReporter(traceId => {
      const state: NewRequestNavigationState = { returnTo, type: "problem", lastTraceId: traceId };
      void navigate("/soporte/nuevo", { state });
    });
  }, [enabled, navigate, returnTo]);

  return null;
}
