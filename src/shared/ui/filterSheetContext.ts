import { createContext } from "react";

/**
 * «Filtros y orden» of the phone (FV2-A, AB-447): inside it, each list of the bar (`Picker`, `SortMenu`) draws itself as a row and opens
 * over it. That way whoever draws a filter does not know about the phone.
 */
export interface FilterSheetScope {
  /** Closes everything: what the row opened and the sheet. */
  leave: () => void;
  /** The filter of the row takes rows out: its value stands out and «Quitar» takes it away. */
  applied: boolean;
  /** A grey line under the title of what the row opens, as «En algún ítem de Artículos». */
  note?: string;
}

/** `null` outside the sheet, and in the fields that a row opens. */
export const FilterSheetContext = createContext<FilterSheetScope | null>(null);
