import type { Chat, Outgoing } from "../api/chat";
import { isUnresolved } from "./history";
export function replyWindowClosed(contact: Chat, now: number) {
  return now - Date.parse(contact.lastInboundAtUtc) >= 24 * 60 * 60 * 1000;
}

export function replyDisabledReason(contact: Chat, canSend: boolean, outgoing: readonly Outgoing[], now: number, usesTemplate = false) {
  if (!canSend) return "send.readOnly";
  if (contact.mode !== "Manual") return "send.assistantMode";
  if (!usesTemplate && replyWindowClosed(contact, now)) return "send.windowClosed";
  if (!contact.phoneNumber) return "send.noPhone";
  if (outgoing.some(item => item.origin === "Conversation" && isUnresolved(item.state))) return "send.pending";
  return undefined;
}
