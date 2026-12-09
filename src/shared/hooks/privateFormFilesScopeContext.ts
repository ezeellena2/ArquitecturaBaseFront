import { createContext } from "react";
import type { QueryClient } from "@tanstack/react-query";

export const PrivateFormFilesScopeContext = createContext<string | null>(null);

export function clearPrivateFormFiles(client: QueryClient, scope: string) {
  const queryKey = ["form-files", scope];
  void client.cancelQueries({ queryKey }, { revert: false });
  client.removeQueries({ queryKey });
}
