import { useEffect } from "react";
import { useNavigate } from "react-router";
import { useCurrentUser } from "@/auth/useCurrentUser";
import { usePermissions } from "@/auth/usePermissions";
import { useSystemPresentation } from "@/shared/api/presentation";
import { registerProblemReporter } from "@/shared/lib/reportProblem";
import type { NewRequestNavigationState } from "../newRequestDraft";

/**
 * «Reportar el problema» (SO60-A, JT60): while Soporte is installed and the person can ask for help, an error notice with a code
 * offers it, and the click opens «Nuevo pedido» with «Problema» and the notice's code. «Pantalla» is the screen of the error, taken
 * with the notice (also «Soporte», when the error happened inside it), and Cancelar or Enviar go back to its address (AB-262). The
 * code travels in the navigation state, never in storage. Without the module or the permission nobody is registered: no notice
 * offers it and the click of one already open does nothing.
 */
export function HelpdeskProblemReporter() {
  const { data: presentation } = useSystemPresentation();
  const { has } = usePermissions();
  const { data: user } = useCurrentUser();
  const navigate = useNavigate();
  const userId = user?.id;
  const enabled = presentation?.installedFeatures?.includes("helpdesk") === true && has("helpdesk.request");

  useEffect(() => {
    if (!enabled) return;
    return registerProblemReporter(({ traceId, screen, returnTo }) => {
      const state: NewRequestNavigationState = {
        type: "problem", lastTraceId: traceId, ...screen ? { screen } : {}, ...returnTo ? { returnTo } : {}, ...userId ? { userId } : {},
      };
      void navigate("/soporte/nuevo", { state });
    });
  }, [enabled, navigate, userId]);

  return null;
}
