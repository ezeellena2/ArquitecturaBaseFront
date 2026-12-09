import { z } from "zod";
import { api } from "@/shared/api/httpClient";
import { formId } from "./response";

export type ConditionEditorKind = "rules" | "suggestions";
export const conditionChoice = z.strictObject({ id: z.string().uuid(), label: z.string() });
export type ConditionChoice = z.infer<typeof conditionChoice>;
const choicePage = z.strictObject({
  items: z.array(conditionChoice),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
  totalCount: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
  hasPrevious: z.boolean(),
  hasNext: z.boolean(),
});

export async function fetchConditionChoices(definitionId: string, kind: ConditionEditorKind, fieldId: string,
  page: number, search: string, signal: AbortSignal) {
  const params = new URLSearchParams({ page: String(page), pageSize: "20", search });
  const path = `/api/forms/definitions/${formId(definitionId)}/${kind}/options/${formId(fieldId)}?${params}`;
  return choicePage.parse(await api.get<unknown>(path, { signal, cache: "no-store" }));
}

export type ConditionChoicesByField = Record<string, readonly ConditionChoice[]>;

export function mergeConditionChoices(older: ConditionChoicesByField, newer: ConditionChoicesByField): ConditionChoicesByField {
  const combined = { ...older };
  for (const [fieldId, choices] of Object.entries(newer)) {
    const byId = new Map((older[fieldId] ?? []).map(choice => [choice.id, choice]));
    for (const choice of choices) byId.set(choice.id, choice);
    combined[fieldId] = [...byId.values()];
  }
  return combined;
}
