import {test,expect,type Page} from "@playwright/test";
import esWA from "../../locales/es/whatsapp.json" with { type: "json" };
import enWA from "../../locales/en/whatsapp.json" with { type: "json" };
import esCommon from "../../locales/es/common.json" with { type: "json" };
import enCommon from "../../locales/en/common.json" with { type: "json" };
import type {createChatFormFixtures} from "./chatFormFixtures";
const attempts=(page:Page)=>page.evaluate(()=>(window as typeof window & {chatFormsFixture:ReturnType<typeof createChatFormFixtures>}).chatFormsFixture.attempts);
async function openChat(page:Page,lang:"es"|"en",scenario:string,width:number){await page.setViewportSize({width,height:900});await page.goto(`/src/test/visual/index.html?screen=/whatsapp/chat&scenario=${scenario}&lang=${lang}`);await page.getByRole("button",{name:"Juan Gómez",exact:true}).click();await expect(page.getByRole("heading",{name:"Juan Gómez",exact:true})).toBeVisible();await page.evaluate(()=>document.fonts.ready);}
// The form is chosen in the only piece to choose (2026-11-22): its field opens the list, which searches and pages in the server
// and, on the phone, takes the screen.
async function chooseForm(page:Page,text:typeof esWA,name:string){await page.getByRole("dialog").getByRole("button",{name:new RegExp("^"+text.forms.formLabel+" ")}).click();await page.getByRole("listbox",{name:text.forms.formLabel,exact:true}).getByRole("option",{name,exact:true}).click();}
for (const [lang, width] of [["es", 320], ["en", 390]] as const) {
  test(`WhatsApp templates fit the closed chat and its form at ${width}px in ${lang}`, async ({ page }) => {
    const text = lang === "es" ? esWA : enWA;
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/src/test/visual/index.html?screen=/whatsapp/chat&scenario=forms-chat-recipient-en&lang=${lang}`);
    const contact = page.getByRole("button", { name: "Juan Gómez", exact: true });
    await expect(contact).toBeVisible();
    await page.evaluate(() => {
      const fetch = window.fetch;
      window.fetch = async (input, init) => {
        const path = new URL(input instanceof Request ? input.url : String(input), location.origin).pathname;
        if (path.endsWith("/resume-template")) return Response.json({ body: "Please reply so we can continue with your request.", buttonText: "Continue", revision: "resume-fixture" });
        if (path.endsWith("/template")) return Response.json({ body: "Please complete the form for your request.", buttonText: "Open visit form", revision: "flow-fixture" });
        const response = await fetch(input, init);
        if (path.endsWith("/messages") && (!init?.method || init.method === "GET")) {
          const thread = await response.json();
          thread.contact.lastInboundAtUtc = new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString();
          return Response.json(thread);
        }
        return response;
      };
    });
    await contact.click();
    const reply = page.getByRole("textbox", { name: text.send.label });
    await expect(reply).toBeDisabled();
    const resume = page.getByRole("button", { name: text.templates.resume, exact: true });
    await resume.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Please reply so we can continue with your request.")).toBeVisible();
    const resumeSend = dialog.getByRole("button", { name: text.templates.send, exact: true });
    await expect(resumeSend).toBeDisabled();
    // CheckboxField intentionally extends the associated label over the full pointer target.
    await dialog.getByText(text.templates.consent, { exact: true }).click();
    await expect(dialog.getByRole("checkbox", { name: text.templates.consent })).toBeChecked();
    await expect(resumeSend).toBeEnabled();
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `test-results/visual/whatsapp-resume-template-${lang}-${width}.png`, fullPage: true });
    await page.keyboard.press("Escape");
    await expect(resume).toBeFocused();

    await page.getByRole("button", { name: text.forms.action, exact: true }).click();
    await chooseForm(page, text, "Register visit");
    await expect(dialog.getByText("Open visit form", { exact: true })).toBeVisible();
    await expect(dialog.getByRole("textbox", { name: text.forms.messageLabel })).toHaveCount(0);
    await dialog.getByRole("checkbox", { name: text.templates.consent }).press("Space");
    await expect(dialog.getByRole("button", { name: text.forms.action, exact: true })).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: `test-results/visual/whatsapp-flow-template-${lang}-${width}.png`, fullPage: true });
  });
}

for(const lang of ["es","en"] as const)for(const width of [1440,390,320]){const text=lang==="es"?esWA:enWA;const common=lang==="es"?esCommon:enCommon;
 test(`C1 linked account and guarded access ${lang} at ${width}px`,async({page})=>{
 await openChat(page,lang,"forms-chat-unlinked",width);await expect(page.getByText(text.forms.unlinkedHeader)).toBeVisible();await expect(page.getByRole("textbox",{name:text.send.label})).toBeEnabled();await expect(page.getByRole("button",{name:text.forms.action,exact:true})).toBeDisabled();await expect(page.getByRole("button",{name:text.forms.action,exact:true})).toHaveAccessibleDescription(text.forms.noLinkedAccount);await expect(page.getByText(text.forms.noLinkedAccount)).toBeHidden();await page.evaluate(()=>document.fonts.ready);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);await page.screenshot({path:`test-results/forms-chat-unlinked-${lang}-${width}.png`,fullPage:true});
 await openChat(page,lang,"forms-chat-read",width);await expect(page.getByRole("button",{name:text.forms.action,exact:true})).toHaveCount(0);await expect(page.getByRole("button",{name:text.send.action,exact:true})).toHaveCount(0);await expect(page.getByText(text.forms.unlinkedHeader,{exact:true})).toHaveCount(0);await expect(page.getByText(text.forms.linkedHeader.replace("{{account}}","juan@example.com"),{exact:true})).toHaveCount(0);await expect(page.locator(".message-history").getByText(lang==="es"?"Hola, ya terminé la visita.":"Hello, I finished the visit.",{exact:true})).toBeVisible();await page.screenshot({path:`test-results/forms-chat-read-${lang}-${width}.png`,fullPage:true});
 });
 test(`C2 C3 select across pages and send exact recipient-language message ${lang} at ${width}px`,async({page})=>{
 await openChat(page,lang,"forms-chat-recipient-en",width);const ordinary=page.getByRole("textbox",{name:text.send.label});await ordinary.fill("Ordinary draft retained");const trigger=page.getByRole("button",{name:text.forms.action,exact:true});await trigger.click();let dialog=page.getByRole("dialog");const field=dialog.getByRole("button",{name:new RegExp("^"+text.forms.formLabel+" ")});const list=page.getByRole("listbox",{name:text.forms.formLabel,exact:true});await field.focus();await page.keyboard.press("Enter");await expect(list.getByRole("option",{name:"Register visit",exact:true})).toBeVisible();await page.keyboard.press("Enter");await expect(field).toHaveAccessibleName(text.forms.formLabel+" Register visit");await expect(field).toBeFocused();const message=dialog.getByRole("textbox",{name:text.forms.messageLabel});await expect(message).toHaveValue(enWA.forms.defaultMessage.replace("{{name}}","Register visit"));
 await field.click();await page.getByRole("button",{name:common.picker.more.replace("{{count}}","4"),exact:true}).click();await expect(list.getByRole("option",{name:"Form 5",exact:true})).toBeVisible();await expect(list.getByRole("option",{name:"Register visit",exact:true})).toHaveAttribute("aria-selected","true");
 const search=page.getByRole("combobox",{name:common.picker.search.replace("{{label}}",text.forms.formLabel)});await search.fill("9");await expect(list.getByRole("option",{name:"Form 9",exact:true})).toBeVisible();await search.fill("no-match");await expect(page.getByText(common.picker.noMatches.replace("{{search}}","no-match"))).toBeVisible();await page.keyboard.press("Escape");await expect(field).toHaveAccessibleName(text.forms.formLabel+" Register visit");
 await message.fill("");await dialog.getByRole("button",{name:text.forms.action,exact:true}).click();await expect(message).toBeFocused();await expect(dialog.getByText(text.forms.required)).toBeVisible();await message.fill("x".repeat(1025));await dialog.getByRole("button",{name:text.forms.action,exact:true}).click();await expect(message).toHaveValue("x".repeat(1025));await expect(dialog.getByText(text.forms.tooLong)).toBeVisible();expect(await attempts(page)).toHaveLength(0);
 await message.fill(" Edited message in English. ");await dialog.press("Escape");await expect(trigger).toBeFocused();await trigger.click();dialog=page.getByRole("dialog");await expect(dialog.getByRole("textbox",{name:text.forms.messageLabel})).toHaveValue(" Edited message in English. ");await expect(dialog.getByRole("textbox",{name:text.forms.messageLabel})).toHaveAccessibleDescription(/Open form.*Confirm visit/);await page.evaluate(()=>document.fonts.ready);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);await page.screenshot({path:`test-results/forms-chat-send-${lang}-${width}.png`,fullPage:true});
 await dialog.getByRole("button",{name:text.forms.action,exact:true}).click();await expect(dialog).toHaveCount(0);const sent=await attempts(page);expect(sent).toHaveLength(1);expect(sent[0]).toMatchObject({definitionId:"01990000-0000-7000-8000-000000000620",versionId:"01990000-0000-7000-8000-000000000640",expectedModeRevision:7,expectedRecipientContextRevision:"fixture-context-1",message:" Edited message in English. "});expect(sent[0]).not.toHaveProperty("culture");expect(sent[0]).not.toHaveProperty("userId");await expect(ordinary).toHaveValue("Ordinary draft retained");await expect(page.getByText(text.status.Pending,{exact:true})).toBeVisible();await expect(page.getByText("Register visit",{exact:true})).toBeVisible();await page.screenshot({path:`test-results/forms-chat-queued-${lang}-${width}.png`,fullPage:true});
 });
 test(`C4 context conflict preserves message and blocks sending ${lang} at ${width}px`,async({page})=>{
 await openChat(page,lang,"forms-chat-conflict",width);await page.getByRole("button",{name:text.forms.action,exact:true}).click();const dialog=page.getByRole("dialog");await chooseForm(page,text,"Registrar visita");const message=dialog.getByRole("textbox",{name:text.forms.messageLabel});await message.fill("Private draft preserved");await dialog.getByRole("button",{name:text.forms.action,exact:true}).click();await expect(dialog.getByText(text.forms.recipientChanged)).toBeVisible();await expect(message).toHaveValue("Private draft preserved");await expect(dialog.getByRole("button",{name:text.forms.action,exact:true})).toBeDisabled();expect(await attempts(page)).toHaveLength(1);await page.screenshot({path:`test-results/forms-chat-context-${lang}-${width}.png`,fullPage:true});
 });
 test(`C5 existing timeline and uncertain HTTP recovery ${lang} at ${width}px`,async({page})=>{
 await openChat(page,lang,"forms-chat-states",width);await expect(page.getByText("Registrar visita",{exact:true})).toBeVisible();await expect(page.getByRole("button",{name:text.reuse,exact:true})).toHaveCount(0);await expect(page.getByText(text.status.Reviewed,{exact:true})).toBeVisible();await expect(page.getByText(text.status.Delivered,{exact:true})).toHaveCount(0);await page.getByRole("button",{name:text.review.action,exact:true}).click();const review=page.getByRole("dialog",{name:text.review.title,exact:true});await review.getByRole("button",{name:text.review.confirm,exact:true}).click();await expect(page.getByText(text.review.byYou,{exact:true})).toBeVisible();await expect(page.getByRole("button",{name:text.review.action,exact:true})).toHaveCount(0);await expect(page.getByText(text.status.Reviewed,{exact:true})).toHaveCount(1);await page.screenshot({path:`test-results/forms-chat-states-${lang}-${width}.png`,fullPage:true});
 await openChat(page,lang,"forms-chat-uncertain",width);await page.getByRole("button",{name:text.forms.action,exact:true}).click();const dialog=page.getByRole("dialog");await chooseForm(page,text,"Registrar visita");await dialog.getByRole("button",{name:text.forms.action,exact:true}).click();await expect(dialog.getByRole("textbox",{name:text.forms.messageLabel})).toBeDisabled();await expect(dialog.locator('[data-slot="dialog-footer"]').getByRole("button",{name:text.send.check,exact:true})).toBeEnabled();await page.locator("[data-sonner-toast]").getByRole("button",{name:common.notifications.close,exact:true}).click();await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);await dialog.getByRole("button",{name:text.forms.cancel,exact:true}).click();await expect(dialog).toHaveCount(0);
 await page.getByRole("button",{name:text.send.check,exact:true}).click();await expect(dialog).toBeVisible();await expect(dialog.getByRole("textbox",{name:text.forms.messageLabel})).toBeDisabled();await expect(dialog.getByRole("button",{name:text.send.retry,exact:true})).toBeEnabled();await page.locator("[data-sonner-toast]").getByRole("button",{name:common.notifications.close,exact:true}).click();await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);await page.screenshot({path:`test-results/forms-chat-recovered-${lang}-${width}.png`,fullPage:true});expect(await attempts(page)).toHaveLength(1);await dialog.getByRole("button",{name:text.send.retry,exact:true}).click();await expect(dialog).toHaveCount(0);const sent=await attempts(page);expect(sent).toHaveLength(2);expect(sent[1]).toEqual(sent[0]);
 });
}

// The message counter is the hint of its field (lista de chequeo, 2026-11-11): it follows the help in the description.
const withCounter=(hint:string)=>new RegExp("^"+hint.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+" \\d+ / 1024 ");
for(const lang of ["es","en"] as const){const text=lang==="es"?esWA:enWA;test(`sealed final button labels follow the recipient, independently of ${lang} UI`,async({page})=>{for(const recipient of ["es","en"] as const){await openChat(page,lang,"forms-chat-recipient-"+recipient,1440);await page.getByRole("button",{name:text.forms.action,exact:true}).click();const dialog=page.getByRole("dialog");await chooseForm(page,text,recipient==="es"?"Registrar visita":"Register visit");const cta=recipient==="es"?esWA.forms.openForm:enWA.forms.openForm;const label=recipient==="es"?"Confirmar visita":"Confirm visit";const otherLabel=recipient==="es"?"Confirm visit":"Confirmar visita";const hint=text.forms.messageHelp.replace("{{cta}}",cta).replace("{{submitLabel}}",label);const message=dialog.getByRole("textbox",{name:text.forms.messageLabel});await expect(message).toHaveAccessibleDescription(withCounter(hint));await expect(dialog.getByText(new RegExp(otherLabel))).toHaveCount(0);await message.fill("Operator text stays exactly as written.");await dialog.press("Escape");await page.getByRole("button",{name:text.forms.action,exact:true}).click();await expect(page.getByRole("dialog").getByRole("textbox",{name:text.forms.messageLabel})).toHaveValue("Operator text stays exactly as written.");await expect(page.getByRole("dialog").getByRole("textbox",{name:text.forms.messageLabel})).toHaveAccessibleDescription(withCounter(hint));expect(await attempts(page)).toHaveLength(0);}});}
