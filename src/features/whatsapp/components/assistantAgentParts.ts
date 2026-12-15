import type { ComponentType } from "react";
import { BanIcon, BookIcon, ChatIcon, FormIcon, HelpIcon, ListIcon, UserIcon } from "@/shared/ui/icons";
import { agentConfigurableActionKinds, type AgentActionKind } from "../api/assistantAgent";
import type { DraftProfile } from "../lib/assistantAgentDraft";

/** The icon of each action of «Qué hacer» (AS2, AS5 and SO71-A): the same in the list, in Límites and in a test. */
export const actionIcons: Record<AgentActionKind, ComponentType<{ className?: string }>> = {
  SendForm: FormIcon, ExactText: ChatIcon, DraftedReply: BookIcon, AskButtons: ListIcon, Handoff: UserIcon, NoReply: BanIcon, SupportRequest: HelpIcon,
};

// Where Guardar takes the focus when it finds a problem: the field, or the row of the case.
export const profileFieldId = (field: keyof DraftProfile) => "agent-profile-" + field;
export const limitsFieldId = { topics: "agent-limits-topics", cannotPromise: "agent-limits-cannot-promise", maxReplyLength: "agent-limits-max-length",
  dailyReplyLimit: "agent-limits-daily", dailyOfferLimit: "agent-limits-offers", declinedReofferDays: "agent-limits-reoffer-days", allowedActions: "agent-limits-action-" + agentConfigurableActionKinds[0],
  maxSpreadsheetLoads: "agent-limits-loads", maxDocumentPages: "agent-limits-pages", maxLoadInterpreted: "agent-limits-load-messages" } as const;
export const caseRowId = (id: string) => "agent-case-" + id;
export const fallbackRowId = "agent-case-fallback";
