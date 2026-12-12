import { z } from "zod";
import { api } from "@/shared/api/httpClient";
import { ApiError } from "@/shared/api/ApiError";
import type { Outgoing } from "./chat";

const templateSchema = z.strictObject({ body: z.string().min(1), buttonText: z.string().min(1), revision: z.string().min(1) });
export type ChatMessageTemplate = z.infer<typeof templateSchema>;
const base = "/api/whatsapp/chats";

async function readTemplate(path: string, signal?: AbortSignal): Promise<ChatMessageTemplate> {
  return templateSchema.parse(await api.get<unknown>(path, { signal }));
}

export function readResumeTemplate(id: string, signal?: AbortSignal) {
  return readTemplate(`${base}/${id}/resume-template`, signal);
}

export function readFormTemplate(id: string, definitionId: string, versionId: string, signal?: AbortSignal) {
  return readTemplate(`${base}/${id}/forms/${definitionId}/versions/${versionId}/template`, signal);
}

export function sendResumeTemplate(id: string, requestId: string, expectedTemplateRevision: string) {
  return api.post<Outgoing>(`${base}/${id}/resume-template`, { requestId, consentConfirmed: true, expectedTemplateRevision });
}

export function isTemplateUnavailable(error: unknown) {
  return error instanceof ApiError && error.code === "WhatsApp.Template.Unavailable";
}
