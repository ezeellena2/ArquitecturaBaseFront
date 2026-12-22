import type { TFunction } from "i18next";
import type { ChatFormOption, RecipientCulture } from "../api/forms";

export interface FormMessageRequest { requestId: string; definitionId: string; versionId: string; expectedModeRevision: number; expectedRecipientContextRevision: string; message: string | null; templateConsent?: true; expectedTemplateRevision?: string }
export interface FormSendDraft { message: string; selection?: ChatFormOption; recipientCulture: RecipientCulture; recipientContextRevision: string; modeRevision: number; messageEdited?: boolean; attempt?: Readonly<FormMessageRequest>; notStored?: boolean; blocked?: "recipientChanged" | "formUnavailable" | "forbidden" }

export function freezeFormMessage(draft: FormSendDraft, requestId: string, templateRevision?: string): Readonly<FormMessageRequest> {
  if (!draft.selection) throw new Error("A form selection is required before freezing the request.");
  const common = { requestId, definitionId: draft.selection.definitionId, versionId: draft.selection.versionId, expectedModeRevision: draft.modeRevision, expectedRecipientContextRevision: draft.recipientContextRevision };
  return Object.freeze(templateRevision
    ? { ...common, message: null, templateConsent: true as const, expectedTemplateRevision: templateRevision }
    : { ...common, message: draft.messageEdited ? draft.message : null });
}
export function recipientChanged(draft: FormSendDraft, revision: string | null | undefined, culture: RecipientCulture | null | undefined) { return draft.recipientContextRevision !== revision || draft.recipientCulture !== culture; }
export function selectedVersionChanged(selection: ChatFormOption, page: readonly ChatFormOption[]) { return page.some(option => option.definitionId === selection.definitionId && option.versionId !== selection.versionId); }
export function formOptionKey(option: ChatFormOption) { return option.definitionId + ":" + option.versionId; }

export function formOptionName(option: ChatFormOption, culture: RecipientCulture): string {
  return option.name[culture]?.trim() ? option.name[culture]! : option.name[culture === "es" ? "en" : "es"]!;
}

/** The name as the message writes it: with the emoji of the form before it, like the server (IW1-B). */
export function formOptionTitle(option: ChatFormOption, culture: RecipientCulture): string {
  const name = formOptionName(option, culture);
  return option.icon ? `${option.icon} ${name}` : name;
}

/** The opening above «Abrir formulario», like the server's default: it names the chosen form; before choosing, it is generic. */
export function formOpening(t: TFunction<"whatsapp">, culture: RecipientCulture, option?: ChatFormOption): string {
  return option ? t("forms.defaultMessage", { lng: culture, name: formOptionTitle(option, culture) }) : t("forms.defaultMessageUnselected", { lng: culture });
}

/** The question whose list depends on another answer, in the recipient's language when it has it: the form cannot be sent. */
export function formOptionDependentQuestion(option: ChatFormOption, culture: RecipientCulture): string | null {
  const label = option.dependentQuestion;
  return !label ? null : label[culture]?.trim() ? label[culture]! : label[culture === "es" ? "en" : "es"] ?? null;
}
