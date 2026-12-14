import { z } from "zod";
import { api } from "@/shared/api/httpClient";
import { loadQuestionSchema } from "./formReplies";

// CC8-A (AB-338): the load a person has in course, as the operator's chat reads it. The strip of the thread carries no values;
// «Ver la carga» brings them only with formrecords.read, read by the server on every request.
const instant = z.string().datetime({ offset: true });
const state = z.enum(["InProgress", "Paused", "Confirming"]);
const revision = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER);
export const loadStripSchema = z.strictObject({ loadId: z.string().uuid(), revision, state, form: z.string().min(1),
  requiredFilled: z.number().int().min(0), requiredTotal: z.number().int().min(0),
  /** Null while it confirms and once its confirmation gave up: it does not expire. */
  expiresAtUtc: instant.nullable(),
  /** Its confirmation gave up: the response may be saved. */
  uncertain: z.boolean() }).refine(load => load.requiredFilled <= load.requiredTotal);
export type ChatLoad = z.infer<typeof loadStripSchema>;
export const loadDetailSchema = z.strictObject({ loadId: z.string().uuid(), revision, state, form: z.string().min(1), startedAtUtc: instant,
  expiresAtUtc: instant.nullable(), uncertain: z.boolean(), canReadFormRecords: z.boolean(), questions: z.array(loadQuestionSchema).nullable() })
  .refine(load => load.canReadFormRecords === (load.questions !== null));
export type ChatLoadDetail = z.infer<typeof loadDetailSchema>;
export type ChatLoadQuestion = z.infer<typeof loadQuestionSchema>;

export const chatLoadKey = (readRoot: readonly unknown[], id: string) => [...readRoot, "load", id] as const;

export async function getLoad(id: string, signal?: AbortSignal): Promise<ChatLoadDetail> {
  const result = loadDetailSchema.safeParse(await api.get<unknown>(`/api/whatsapp/chats/${id}/load`, { signal }));
  if (!result.success) throw new Error("Unsupported chat response.");
  return result.data;
}

export const discardLoad = (id: string, loadId: string, expectedRevision: number) =>
  api.post<void>(`/api/whatsapp/chats/${id}/load/${loadId}/discard`, { expectedRevision });
