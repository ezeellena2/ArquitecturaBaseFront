import { useEffect, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";

import { clearPrivateFormFiles, PrivateFormFilesScopeContext } from "./privateFormFilesScopeContext";

export function PrivateFormFilesScopeProvider({ scope, children }: { scope: string | null; children: ReactNode }) {
  const client = useQueryClient();
  useEffect(() => () => {
    if (scope) clearPrivateFormFiles(client, scope);
  }, [client, scope]);
  return <PrivateFormFilesScopeContext.Provider value={scope}>{children}</PrivateFormFilesScopeContext.Provider>;
}
