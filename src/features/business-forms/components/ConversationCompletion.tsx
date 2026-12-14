import { useId } from "react";
import { useTranslation } from "react-i18next";
import { Banner } from "@/shared/ui/Banner";
import { CheckboxField } from "@/shared/ui/CheckboxField";
import { channelModesOf, conversationNotices, withChannelMode } from "../completion";
import type { ChannelMode, ConversationProblem, DraftEditorValue, FormCulture } from "../model";

// CC1-A: «Por WhatsApp, se completa», with its two checkboxes and, with the conversation checked, the questions that are not loaded
// conversing and why, one sentence each.
export function ConversationCompletion({ value, problems, culture, disabled, error, onChange }: {
  value: DraftEditorValue; problems: readonly ConversationProblem[]; culture: FormCulture; disabled: boolean; error?: string;
  onChange: (value: DraftEditorValue) => void;
}) {
  const { t } = useTranslation("forms");
  const noticeId = useId(), errorId = useId();
  const chosen = channelModesOf(value.draft);
  const list = new Intl.ListFormat(culture, { type: "conjunction" });
  const notices = chosen.includes("conversation") ? conversationNotices(value, problems, culture) : { count: 0, excluded: [], tooLarge: [] };
  const box = (mode: ChannelMode, label: string, description: string) => <CheckboxField label={label} description={description} disabled={disabled}
    checked={chosen.includes(mode)} onCheckedChange={checked => onChange({ ...value, draft: withChannelMode(value.draft, mode, checked) })} />;
  const describedBy = [error ? errorId : null, notices.count ? noticeId : null].filter(Boolean).join(" ");
  return <fieldset className="min-w-0 rounded-md border border-[var(--color-border)] px-1 pb-1" aria-describedby={describedBy || undefined}>
    <legend className="px-1 text-sm font-medium">{t("completedIn.byChannel")}</legend>
    {box("channelForm", t("completedIn.channelForm"), t("completedIn.channelFormDescription"))}
    {box("conversation", t("completedIn.conversationMode"), t("completedIn.conversationDescription"))}
    {error ? <p id={errorId} role="alert" className="px-2.5 pb-1.5 text-sm text-[var(--color-danger)]">{error}</p> : null}
    {notices.count ? <div id={noticeId} className="px-2.5 pb-1.5 pt-1"><Banner tone="warning">
      <span className="block font-medium">{t("conversationNotice.title", { count: notices.count })}</span>
      {notices.excluded.map(item => <span key={item.key} className="block">{t("conversationNotice.reasons." + item.code as "conversationNotice.reasons.Forms.Conversation.Rows", { name: item.name })}</span>)}
      {notices.tooLarge.length ? <span className="block">{t("conversationNotice.tooLarge", { count: notices.tooLarge.length,
        list: list.format(notices.tooLarge.map(name => t("conversationNotice.quoted", { name }))) })}</span> : null}
      <span className="block text-[var(--color-content-muted)]">{t("conversationNotice.note")}</span>
    </Banner></div> : null}
  </fieldset>;
}
