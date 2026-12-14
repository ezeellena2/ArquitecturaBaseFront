import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Banner } from "@/shared/ui/Banner";
import { CheckboxField } from "@/shared/ui/CheckboxField";
import { channelModesOf, conversationNotices, withChannelMode } from "../completion";
import type { ChannelMode, ConversationProblem, DraftEditorValue, FormCulture } from "../model";

// CC1-A: «Por WhatsApp, se completa», with its two checkboxes and, with the conversation checked, the saved questions that are not
// loaded conversing and why.
export function ConversationCompletion({ value, problems, culture, disabled, error, onChange }: {
  value: DraftEditorValue; problems: readonly ConversationProblem[]; culture: FormCulture; disabled: boolean; error?: string;
  onChange: (value: DraftEditorValue) => void;
}) {
  const { t } = useTranslation("forms");
  const errorId = useId();
  const chosen = channelModesOf(value.draft);
  const list = new Intl.ListFormat(culture, { type: "conjunction" });
  const notices = chosen.includes("conversation") ? conversationNotices(problems, value, culture) : { count: 0, reasons: [] };
  const box = (mode: ChannelMode, label: string, description: string) => <CheckboxField label={label} description={description} disabled={disabled}
    checked={chosen.includes(mode)} error={mode === "channelForm" ? error : undefined}
    onCheckedChange={checked => onChange({ ...value, draft: withChannelMode(value.draft, mode, checked) })} />;
  return <fieldset className="min-w-0 rounded-md border border-[var(--color-border)] px-1 pb-1" aria-describedby={notices.count ? errorId : undefined}>
    <legend className="px-1 text-sm font-medium">{t("completedIn.byChannel")}</legend>
    {box("channelForm", t("completedIn.channelForm"), t("completedIn.channelFormDescription"))}
    {box("conversation", t("completedIn.conversationMode"), t("completedIn.conversationDescription"))}
    {notices.count ? <div id={errorId} className="px-2.5 pb-1.5 pt-1"><Banner tone="warning">
      <span className="block font-medium">{t("conversationNotice.title", { count: notices.count })}</span>
      {notices.reasons.map(reason => <span key={reason.code} className="block">{t("conversationNotice.list", {
        list: list.format(reason.names.map(name => "«" + name + "»")), reason: t("conversationNotice.reasons." + reason.code as "conversationNotice.reasons.Forms.Conversation.Rows") })}</span>)}
      <span className="block text-[var(--color-content-muted)]">{t(chosen.includes("channelForm") ? "conversationNotice.stillPublishes" : "conversationNotice.blocksPublishing")}</span>
    </Banner></div> : null}
  </fieldset>;
}
