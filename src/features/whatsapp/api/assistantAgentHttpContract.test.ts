import { http } from "msw";
import { expect, it } from "vitest";
import { ApiError } from "@/shared/api/ApiError";
import { errorFeedback } from "@/shared/api/errorFeedback";
import { httpCohort } from "@/test/httpCohort";
import { server } from "@/test/mocks/server";
import { parseAssistantSuggestion } from "./assistant";
import { fetchAssistantAgent, fetchAssistantAgentTest, fetchAssistantTestRecipients } from "./assistantAgent";
import { getThread, listChats } from "./chat";

const cohort = httpCohort("whatsappAssistantAgent");

it("qualifies the unchanged bodies of the WhatsApp assistant agent cohort", async () => {
  const provenance = cohort.verify();
  expect(provenance.sources.map(source => source.path.split("/").at(-1))).toEqual([
    "WhatsAppAssistantAgentEndpointsTests.cs",
    "WhatsAppAssistantAgentContractCapture.cs",
  ]);

  const names = new Set(provenance.captures.map(capture => capture.name));
  for (const required of [
    "agent-conflict.json",
    "agent-defaults.json",
    "agent-invalid.json",
    "agent-saved.json",
    "agent-support-saved.json",
    "agent-without-support.json",
    "chats-needs-person.json",
    "suggestion-text-ready.json",
    "test-accepted.json",
    "test-completed.json",
    "test-pending.json",
    "test-recipients.json",
    "test-support-completed.json",
    "thread-agent.json",
  ]) {
    expect(names.has(required), required).toBe(true);
  }

  server.use(
    http.get("/api/whatsapp/assistant-agent", () => cohort.response("agent-defaults.json")),
    http.get("/api/whatsapp/assistant-agent/test-recipients", () => cohort.response("test-recipients.json")),
    http.get("/api/whatsapp/chats", () => cohort.response("chats-needs-person.json")),
    http.get("/api/whatsapp/chats/chat-1/messages", () => cohort.response("thread-agent.json")),
  );

  const defaults = await fetchAssistantAgent();
  expect(defaults).toStrictEqual(cohort.json("agent-defaults.json"));

  server.use(http.get("/api/whatsapp/assistant-agent", () => cohort.response("agent-saved.json")));
  expect(await fetchAssistantAgent()).toStrictEqual(cohort.json("agent-saved.json"));

  const recipients = await fetchAssistantTestRecipients("");
  expect(recipients).toHaveLength(1);
  const contactId = recipients[0]!.contactId;

  const pendingJson = cohort.json("test-pending.json") as { requestId: string };
  server.use(http.get("/api/whatsapp/assistant-agent/tests/:id", () => cohort.response("test-pending.json")));
  expect(await fetchAssistantAgentTest(pendingJson.requestId, contactId)).toStrictEqual(cohort.json("test-pending.json"));

  const completedJson = cohort.json("test-completed.json") as { requestId: string };
  server.use(http.get("/api/whatsapp/assistant-agent/tests/:id", () => cohort.response("test-completed.json")));
  expect(await fetchAssistantAgentTest(completedJson.requestId, contactId)).toStrictEqual(cohort.json("test-completed.json"));

  expect((await listChats(1, "", "needsPerson")).needsPersonCount).toBe(1);
  expect((await getThread("chat-1")).contact.needsPerson?.reasonCode).toBe("case");

  const suggestion = cohort.json("suggestion-text-ready.json") as { requestId: string };
  expect(parseAssistantSuggestion(suggestion, contactId).textProposal?.caseSource).toBe("Own");

  const conflict = cohort.json("agent-conflict.json") as { status: number; code: string; detail: string };
  expect(errorFeedback(new ApiError(conflict.status, conflict), { writing: true, conflictCodes: ["WhatsApp.AssistantAgent.RevisionConflict"] }))
    .toMatchObject({ kind: "conflict" });
  const invalid = cohort.json("agent-invalid.json") as { status: number; code: string; errors: Record<string, string[]> };
  expect(new ApiError(invalid.status, invalid).errors).toBeDefined();

  expect(defaults.supportCase).toEqual({ when: "Cuenta un problema con la app o pide una mejora.", isActive: true });

  server.use(http.get("/api/whatsapp/assistant-agent", () => cohort.response("agent-without-support.json")));
  const withoutSupport = await fetchAssistantAgent();
  expect(withoutSupport).toStrictEqual(cohort.json("agent-without-support.json"));
  expect(withoutSupport.supportCase).toBeUndefined();

  server.use(http.get("/api/whatsapp/assistant-agent", () => cohort.response("agent-support-saved.json")));
  const supportSaved = await fetchAssistantAgent();
  expect(supportSaved).toStrictEqual(cohort.json("agent-support-saved.json"));
  expect(supportSaved.supportCase).toEqual({ when: "Cuenta un problema con la app o pide una mejora.", isActive: false });
  expect(supportSaved.cases[0]?.action).toEqual({
    kind: "SupportRequest", formDefinitionId: null, text: null, instructions: null, question: null, buttons: null, handoffReason: null,
  });

  const supportTestJson = cohort.json("test-support-completed.json") as { requestId: string };
  server.use(http.get("/api/whatsapp/assistant-agent/tests/:id", () => cohort.response("test-support-completed.json")));
  const supportTest = await fetchAssistantAgentTest(supportTestJson.requestId, contactId);
  expect(supportTest).toStrictEqual(cohort.json("test-support-completed.json"));
  expect(supportTest.actions[0]).toMatchObject({
    kind: "SupportRequest",
    caseSource: "Own",
    buttons: ["Crear pedido", "Cambiar algo"],
  });
});
