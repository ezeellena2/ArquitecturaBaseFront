import * as notifications from "@/shared/ui/notifications";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";
import { queryClient } from "@/shared/api/queryClient";
import { chatKey, type Chat, type Thread } from "../api/chat";
import type { ChatFormOption } from "../api/forms";
import type { FormMessageRequest } from "../lib/formSendSession";
vi.mock("react-oidc-context", async () => ({ ...(await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context")), useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { access_token: "t" } }) }));
// Choosing a form opens its list and waits for the server: with the machine busy, a whole send passes the 5 s.
vi.setConfig({ testTimeout: 15_000 });
const definitionId="019abcde-1000-7000-8000-000000000001",versionId="019abcde-1000-7000-8000-000000000002";
let contact: Chat; let thread: Thread; let posts: FormMessageRequest[]; let options: ChatFormOption[];
const receipt=(request:FormMessageRequest,culture=contact.formEligibility?.recipientCulture??"es")=>({ quickReplies: null, assistant: null,id:"019abcde-1000-7000-8000-000000000003",requestId:request.requestId,operatorUserId:currentUser.id,body:(request.message??(culture==="en"?"Complete the form “"+options[0].name.en+"”.":"Completá el formulario «"+options[0].name.es+"».")).trim(),requestedAtUtc:"2026-10-10T12:00:00Z",state:"Pending",waMessageId:null,kind:"Flow",origin:"Conversation" as const,recoveryPath:"/api/whatsapp/chats/"+contact.id+"/outgoing/"+request.requestId,form:{definitionId,versionId,versionNumber:1,name:options[0].name,culture}});
const formsPage=(items=options,page=1,totalPages=1,totalCount=options.length)=>({page:{items,page,pageSize:4,totalCount,totalPages,hasPrevious:page>1,hasNext:page<totalPages},recipientCulture:contact.formEligibility?.recipientCulture,recipientContextRevision:contact.formEligibility?.recipientContextRevision});
// A response held until the test releases it, to see what the dialog shows while it waits.
function held(){let release!:()=>void;const answer=new Promise<void>(resolve=>{release=resolve;});return {answer,release:()=>act(async()=>release())};}
/// The value next to a datum of a `DataList`.
const valueOf=(scope:HTMLElement,label:string)=>within(scope).getByText(label,{selector:"dt"}).nextElementSibling;
// The form is chosen in the only piece to choose (2026-11-22): its button opens the list, which searches and pages in the server.
async function openForms(dialog:HTMLElement){await userEvent.click(await within(dialog).findByRole("button",{name:/^Formulario /}));return screen.findByRole("listbox",{name:"Formulario"});}
async function chooseForm(dialog:HTMLElement,name:string|RegExp){const list=await openForms(dialog);await userEvent.click(await within(list).findByRole("option",{name}));}
async function openDialog(){await openChat();await waitFor(()=>expect(screen.getByRole("button",{name:"Enviar formulario"})).toBeEnabled());await userEvent.click(screen.getByRole("button",{name:"Enviar formulario"}));return screen.findByRole("dialog");}
beforeEach(()=>{
 queryClient.clear();posts=[];options=[{definitionId,versionId,versionNumber:1,prefix:"VIS",name:{es:"Registrar visita",en:"Register visit"},questionCount:4,submitLabel:{es:"Confirmar visita",en:"Confirm visit"}}];
 contact={id:"chat-forms",profileName:"Juan",phoneNumber:"+54 9 351 555-1234",mode:"Manual",modeRevision:7,lastInboundAtUtc:new Date().toISOString(),lastInboundSequence:1,unreadCount:0,preview:"Hola",linkedAccount:{userId:"employee",displayName:"Juan Gómez",email:"juan@example.com",isActive:true},formEligibility:{status:"Eligible",recipientCulture:"es",recipientContextRevision:"opaque-1"}};
 thread={ assistantSuggestion: null, assistantAvailability: { state: "notInstalled" },contact,messages:[],outgoing:[],beforeAtUtc:null,beforeId:null};
 server.use(http.get("/api/me",()=>HttpResponse.json({...currentUser,permissions:["whatsapp.read","whatsapp.send","users.read"]})),http.get("/api/whatsapp/chats",()=>HttpResponse.json({items:[contact],page:1,pageSize:20,hasNext:false})),http.get("/api/whatsapp/chats/:id/messages",()=>HttpResponse.json(thread)),http.put("/api/whatsapp/chats/:id/read",()=>new HttpResponse(null,{status:204})),http.get("/api/whatsapp/chats/:id/forms",()=>HttpResponse.json(formsPage())),http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/preparation",()=>HttpResponse.json({culture:contact.formEligibility?.recipientCulture,recipientContextRevision:contact.formEligibility?.recipientContextRevision,preparation:{canSend:true,catalogs:[],issues:[]}})),http.post("/api/whatsapp/chats/:id/form-messages",async({request})=>{const body=await request.json() as FormMessageRequest;posts.push(body);const result=receipt(body);thread.outgoing=[result as Thread['outgoing'][number]];return HttpResponse.json(result,{status:202});}));
});
afterEach(()=>{queryClient.clear();vi.restoreAllMocks();});
async function openChat(){renderRouteWithProviders("/whatsapp/chat");await userEvent.click(await screen.findByRole("button",{name:"Juan"}));return screen.findByLabelText("Respuesta al cliente");}

it("does not start a one-second interval in an idle form composer", async () => {
  const intervals = vi.spyOn(window, "setInterval");
  await openChat();
  expect(intervals.mock.calls.filter(([, delay]) => delay === 1_000)).toEqual([]);
});
async function openForm(){await openChat();await waitFor(()=>expect(screen.getByRole("button",{name:"Enviar formulario"})).toBeEnabled());await userEvent.click(screen.getByRole("button",{name:"Enviar formulario"}));const dialog=await screen.findByRole("dialog");await chooseForm(dialog,"Registrar visita");if(!options[0].hasCatalogQuestions)await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toBeEnabled());return dialog;}
it("keeps free text closed after a template is sent and enables it after the contact replies", { timeout: 35_000 }, async () => {
  contact.lastInboundAtUtc = "2020-01-01T00:00:00Z";
  const template = { body: "Te escribimos para retomar tu solicitud.", buttonText: "Continuar", revision: "resume-preview" };
  const sends: unknown[] = [];
  server.use(
    http.get("/api/whatsapp/chats/:id/resume-template", () => HttpResponse.json(template)),
    http.post("/api/whatsapp/chats/:id/resume-template", async ({ request }) => {
      const submitted = await request.json() as { requestId: string };
      sends.push(submitted);
      const outgoing = { id: "019abcde-1000-7000-8000-000000000004", requestId: submitted.requestId, operatorUserId: currentUser.id,
        body: template.body, requestedAtUtc: new Date().toISOString(), state: "Accepted", waMessageId: "wamid.resume", kind: "QuickReplies",
        origin: "Conversation", quickReplies: [template.buttonText], assistant: null, recoveryPath: `/api/whatsapp/chats/${contact.id}/outgoing/${submitted.requestId}` } as const;
      thread.outgoing = [{ ...outgoing, quickReplies: [...outgoing.quickReplies] }];
      return HttpResponse.json(outgoing, { status: 202 });
    }),
  );

  const reply = await openChat();
  expect(reply).toBeDisabled();
  await userEvent.click(screen.getByRole("button", { name: "Retomar conversación" }));
  const dialog = await screen.findByRole("dialog");
  expect(await within(dialog).findByText(template.body)).toBeInTheDocument();
  expect(within(dialog).getByText("Continuar")).toBeInTheDocument();
  const submit = () => within(dialog).getByRole("button", { name: "Enviar plantilla" });
  expect(submit()).toHaveAttribute("aria-disabled", "true");
  await userEvent.click(within(dialog).getByRole("checkbox", { name: /la persona aceptó recibir mensajes/i }));
  await userEvent.click(submit());
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(sends).toEqual([{ requestId: expect.any(String), consentConfirmed: true, expectedTemplateRevision: template.revision }]);
  expect(reply).toBeDisabled();

  contact.lastInboundAtUtc = new Date().toISOString();
  contact.lastInboundSequence++;
  thread.messages = [{ id: "019abcde-1000-7000-8000-000000000005", direction: "Inbound", kind: "ButtonReply", body: "Continuar",
    occurredAtUtc: contact.lastInboundAtUtc, inboundSequence: contact.lastInboundSequence, operatorUserId: null,
    audio: null, status: null, errorCode: null, origin: "Conversation", quickReplies: null, assistant: null }];
  await act(() => queryClient.invalidateQueries({ queryKey: chatKey }));
  await waitFor(() => expect(reply).toBeEnabled());
  expect(screen.getAllByText("Continuar").length).toBeGreaterThan(0);
  expect(screen.queryByRole("button", { name: "Retomar conversación" })).not.toBeInTheDocument();
});

it("sends an approved Flow template outside the window after the operator confirms consent", { timeout: 35_000 }, async () => {
  contact.lastInboundAtUtc = "2020-01-01T00:00:00Z";
  const template = { body: "Completá el formulario de tu solicitud.", buttonText: "Abrir solicitud", revision: "flow-preview" };
  server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/template", () => HttpResponse.json(template)));
  const dialog = await openDialog();
  await chooseForm(dialog, "Registrar visita");
  expect(await within(dialog).findByText(template.body)).toBeInTheDocument();
  expect(within(dialog).getByText(template.buttonText)).toBeInTheDocument();
  expect(within(dialog).queryByRole("textbox", { name: "Mensaje que lo acompaña" })).not.toBeInTheDocument();
  const submit = () => within(dialog).getByRole("button", { name: "Enviar formulario" });
  expect(submit()).toHaveAttribute("aria-disabled", "true");
  await userEvent.click(within(dialog).getByRole("checkbox", { name: /la persona aceptó recibir mensajes/i }));
  await waitFor(() => expect(submit()).toBeEnabled());
  await userEvent.click(submit());
  await waitFor(() => expect(posts).toHaveLength(1));
  expect(posts[0]).toMatchObject({ definitionId, versionId, message: null, templateConsent: true, expectedTemplateRevision: template.revision });
  expect(screen.getByLabelText("Respuesta al cliente")).toBeDisabled();
});

it("blocks a closed-window Flow with no approved template and keeps the form chooser available", { timeout: 35_000 }, async () => {
  contact.lastInboundAtUtc = "2020-01-01T00:00:00Z";
  server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/template", () =>
    HttpResponse.json({ code: "WhatsApp.Template.Unavailable" }, { status: 409 })));
  const dialog = await openDialog();
  await chooseForm(dialog, "Registrar visita");
  expect(await within(dialog).findByText(/no tiene una plantilla aprobada/i, { selector: "p" })).toBeVisible();
  expect(within(dialog).getByRole("button", { name: "Enviar formulario" })).toHaveAttribute("aria-disabled", "true");
  expect(within(dialog).getByRole("button", { name: /^Formulario / })).toBeEnabled();
  expect(posts).toEqual([]);
});

describe("WhatsApp form sending with simulated server",()=>{
 it("keeps read access without either sending action when the operator lacks send permission",async()=>{server.use(http.get("/api/me",()=>HttpResponse.json({...currentUser,permissions:["whatsapp.read"]})));await openChat();expect(screen.queryByRole("button",{name:"Enviar"})).not.toBeInTheDocument();expect(screen.queryByRole("button",{name:"Enviar formulario"})).not.toBeInTheDocument();});
 it("keeps ordinary text available when the recipient has no linked account",async()=>{contact.linkedAccount=null;contact.formEligibility={status:"NoLinkedAccount",recipientCulture:null,recipientContextRevision:null};const text=await openChat();expect(text).toBeEnabled();expect(screen.getByRole("button",{name:"Enviar formulario"})).toHaveAttribute("aria-disabled", "true");expect(screen.getByText("Número sin cuenta vinculada")).toBeInTheDocument();expect(posts).toEqual([]);});
 it("queues the exact selected version and message without losing the ordinary chat draft",async()=>{const dialog=await openForm();fireEvent.change(screen.getByLabelText("Respuesta al cliente"),{target:{value:"Borrador del chat"}});const message=within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"});fireEvent.change(message,{target:{value:" Cuando termines, completá la visita. "}});await userEvent.click(within(dialog).getByRole("button",{name:"Enviar formulario"}));await waitFor(()=>expect(posts).toHaveLength(1));await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());expect(posts[0]).toMatchObject({definitionId,versionId,expectedModeRevision:7,expectedRecipientContextRevision:"opaque-1",message:" Cuando termines, completá la visita. "});expect(posts[0]).not.toHaveProperty("userId");expect(posts[0]).not.toHaveProperty("culture");expect(screen.getByLabelText("Respuesta al cliente")).toHaveValue("Borrador del chat");expect(await screen.findByText("En cola")).toBeInTheDocument();expect(screen.getByText("Registrar visita")).toBeInTheDocument();expect(queryClient.getMutationCache().getAll().some(m=>JSON.stringify(m.state.variables).includes("Cuando termines"))).toBe(false);});
 it("looks up a lost response before repeating the same UUID and frozen body explicitly",async()=>{server.use(http.post("/api/whatsapp/chats/:id/form-messages",async({request})=>{const body=await request.json() as FormMessageRequest;posts.push(body);return posts.length===1?HttpResponse.error():HttpResponse.json(receipt(body),{status:202});}),http.get("/api/whatsapp/chats/:id/outgoing/:requestId",()=>new HttpResponse(null,{status:404})));const dialog=await openForm();const message=within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"});fireEvent.change(message,{target:{value:"Texto que se conserva"}});await userEvent.click(within(dialog).getByRole("button",{name:"Enviar formulario"}));await userEvent.click((await screen.findAllByRole("button",{name:"Consultar envío"}))[0]);expect(message).toHaveValue("Texto que se conserva");expect(message).toBeDisabled();expect(posts).toHaveLength(1);await userEvent.click(await within(dialog).findByRole("button",{name:"Repetir el mismo pedido"}));await waitFor(()=>expect(posts).toHaveLength(2));expect(posts[1]).toEqual(posts[0]);});
 // A changed recipient asks to close and refresh: it goes in a red notice, like the 409 of the preparation (C4, 2026-11-01).
 it("blocks a changed recipient context with a red notice while preserving what the operator wrote",async()=>{const dialog=await openForm();const message=within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"});fireEvent.change(message,{target:{value:"Mensaje privado intacto"}});contact.formEligibility={...contact.formEligibility!,recipientContextRevision:"opaque-2",recipientCulture:"en"};await queryClient.invalidateQueries({queryKey:chatKey});await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toBeDisabled());const changed="Cambió la cuenta vinculada o su idioma. Cerrá el diálogo, actualizá el chat y revisá el destinatario antes de enviar.";expect(within(dialog).getByRole("alert")).toHaveTextContent(changed);expect(within(dialog).getAllByText(changed)).toHaveLength(1);expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).not.toHaveAccessibleDescription(changed);expect(message).toHaveValue("Mensaje privado intacto");expect(posts).toEqual([]);});
});

it.each(["InactiveAccount","NoEligibleForms"] as const)("keeps ordinary messages enabled for form-only restriction %s",async status=>{contact.formEligibility={...contact.formEligibility!,status};if(status==="InactiveAccount")contact.linkedAccount!.isActive=false;const text=await openChat();expect(text).toBeEnabled();expect(screen.getByRole("button",{name:"Enviar formulario"})).toHaveAttribute("aria-disabled", "true");expect(posts).toEqual([]);});
it("supports an eligible account without email",async()=>{contact.linkedAccount!.email=null;await openChat();expect(screen.getByText(/sin correo/)).toBeInTheDocument();expect(screen.getByRole("button",{name:"Enviar formulario"})).toBeEnabled();});
it("uses the recipient language for the initial message and both buttons, independently of Spanish UI",async()=>{contact.formEligibility!.recipientCulture="en";options[0]={...options[0],name:{es:"Registrar visita",en:"Register visit"},submitLabel:{es:"Confirmar visita",en:"Confirm visit"}};await openChat();await waitFor(()=>expect(screen.getByRole("button",{name:"Enviar formulario"})).toBeEnabled());await userEvent.click(screen.getByRole("button",{name:"Enviar formulario"}));const dialog=await screen.findByRole("dialog");await chooseForm(dialog,"Register visit");await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toBeEnabled());expect(within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"})).toHaveValue("Complete the form “Register visit”.");expect(within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"})).toHaveAccessibleDescription(/«Open form».*«Confirm visit»/);expect(valueOf(dialog,"Idioma")).toHaveTextContent(/^Inglés$/);expect(posts).toEqual([]);});
// NI1-A (2026-11-03): the language is named only when it is not the menu's, now in its row (DL, 2026-11-11).
it("does not say it arrives in the menu language",async()=>{const dialog=await openForm();expect(within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"})).toHaveValue("Completá el formulario «Registrar visita».");expect(within(dialog).queryByText("Idioma",{selector:"dt"})).not.toBeInTheDocument();expect(within(dialog).queryByText(/^Le llega en/)).not.toBeInTheDocument();});
// DL (2026-11-11): the language (only the other one) and until when it can be sent read in two columns, not in loose paragraphs
// of two sizes; the field of the forms already names the chosen one, with its version in its list, so the data do not say them again. The count of the
// message is the datum of its field.
it("reads the language and the deadline in two columns, without repeating the chosen form, and counts the message under its field",async()=>{contact.formEligibility!.recipientCulture="en";await openChat();await waitFor(()=>expect(screen.getByRole("button",{name:"Enviar formulario"})).toBeEnabled());await userEvent.click(screen.getByRole("button",{name:"Enviar formulario"}));const dialog=await screen.findByRole("dialog");
 expect(valueOf(dialog,"Se puede mandar hasta")).toHaveTextContent(/^\d{2}\/\d{2}\/\d{4}, \d{1,2}:\d{2}$/);
 expect(within(dialog).queryByText(/^Se puede mandar hasta .+\.$/)).not.toBeInTheDocument();
 await chooseForm(dialog,"Register visit");await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toBeEnabled());
 expect(valueOf(dialog,"Idioma")).toHaveTextContent(/^Inglés$/);
 expect(within(dialog).getByText("Idioma",{selector:"dt"}).closest("dl")).toBe(within(dialog).getByText("Se puede mandar hasta",{selector:"dt"}).closest("dl"));
 expect(within(dialog).queryByText("Formulario",{selector:"dt"})).not.toBeInTheDocument();
 expect(within(dialog).queryByText("Versión",{selector:"dt"})).not.toBeInTheDocument();
 expect(within(dialog).getByText("35 / 1024 caracteres")).toBeVisible();
 expect(within(dialog).queryByText(/^\d+ \/ 1024$/)).not.toBeInTheDocument();
 fireEvent.change(within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"}),{target:{value:"Hola"}});
 expect(within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"})).toHaveAccessibleDescription(/4 \/ 1024 caracteres$/);
});
// The opening names the chosen form and follows the choice, without touching what the operator wrote (2026-11-07).
it("names the chosen form and follows another choice until the operator edits the opening",async()=>{
 options=[options[0],{...options[0],definitionId:"019abcde-1000-7000-8000-000000000011",versionId:"019abcde-1000-7000-8000-000000000012",prefix:"INS",name:{es:"Recepción de insumos",en:"Supplies received"}}];
 const dialog=await openDialog();const message=within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"});
 expect(message).toHaveValue("Completá este formulario.");
 await chooseForm(dialog,"Registrar visita");
 expect(message).toHaveValue("Completá el formulario «Registrar visita».");
 await chooseForm(dialog,"Recepción de insumos");
 expect(message).toHaveValue("Completá el formulario «Recepción de insumos».");
 fireEvent.change(message,{target:{value:"Pasá por la oficina antes de las 10."}});
 await chooseForm(dialog,"Registrar visita");
 await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toBeEnabled());
 expect(message).toHaveValue("Pasá por la oficina antes de las 10.");
});
it("names a newly chosen form while its preparation is still loading",async()=>{
 const preparing=held();
 server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/preparation",async()=>{await preparing.answer;return HttpResponse.json({culture:"es",recipientContextRevision:"opaque-1",preparation:{canSend:true,catalogs:[],issues:[]}});}));
 const dialog=await openDialog();
 await chooseForm(dialog,"Registrar visita");
 expect(within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"})).toHaveValue("Completá el formulario «Registrar visita».");
 expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toBeDisabled();
 await preparing.release();
 await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toBeEnabled());
 expect(within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"})).toHaveValue("Completá el formulario «Registrar visita».");
});
it.each(["", "x".repeat(1025)])("validates message without truncating or posting",async text=>{const dialog=await openForm();const message=within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"});fireEvent.change(message,{target:{value:text}});await userEvent.click(within(dialog).getByRole("button",{name:"Enviar formulario"}));await waitFor(()=>expect(message).toHaveFocus());expect(message).toHaveValue(text);expect(posts).toEqual([]);});
it.each(["Assistant","Closed"])("invalidates send availability while preserving the message when %s",async reason=>{const dialog=await openForm();const message=within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"});fireEvent.change(message,{target:{value:"Texto intacto"}});if(reason==="Assistant")contact.mode="Assistant";else contact.lastInboundAtUtc="2020-01-01T00:00:00Z";await queryClient.invalidateQueries({queryKey:chatKey});await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toHaveAttribute("aria-disabled", "true"));expect(message).toHaveValue("Texto intacto");expect(posts).toEqual([]);});
it("hides form metadata after permission is revoked by the API while preserving written text",async()=>{const dialog=await openForm();const message=within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"});fireEvent.change(message,{target:{value:"Mensaje privado"}});server.use(http.post("/api/whatsapp/chats/:id/form-messages",()=>HttpResponse.json({code:"General.Forbidden"},{status:403})));await userEvent.click(within(dialog).getByRole("button",{name:"Enviar formulario"}));await waitFor(()=>expect(within(dialog).queryByRole("button",{name:/^Formulario /})).not.toBeInTheDocument());expect(message).toHaveValue("Mensaje privado");expect(within(dialog).queryByText("Registrar visita")).not.toBeInTheDocument();expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toHaveAttribute("aria-disabled", "true");});
it("blocks a withdrawn selected version without converting it to a text send",async()=>{const dialog=await openForm();server.use(http.post("/api/whatsapp/chats/:id/form-messages",()=>HttpResponse.json({code:"WhatsApp.Flow.FormUnavailable"},{status:409})));const message=within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"});fireEvent.change(message,{target:{value:"Conservar texto"}});await userEvent.click(within(dialog).getByRole("button",{name:"Enviar formulario"}));await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toBeDisabled());expect(message).toHaveValue("Conservar texto");expect(posts).toEqual([]);});
// The chosen form the server says is no longer available stays chosen but off, with why (MA1-A); the field asks for another one.
it("turns off the chosen form the server says is no longer available, with why",async()=>{
 const dialog=await openForm();
 server.use(http.post("/api/whatsapp/chats/:id/form-messages",()=>HttpResponse.json({code:"WhatsApp.Flow.FormUnavailable"},{status:409})));
 await userEvent.click(within(dialog).getByRole("button",{name:"Enviar formulario"}));
 await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Formulario Registrar visita"})).toHaveAccessibleDescription("El formulario elegido ya no está disponible. Elegí otro."));
 expect(within(dialog).getByRole("button",{name:"Formulario Registrar visita"})).toHaveFocus();
 const list=await openForms(dialog);
 const option=within(list).getByRole("option",{name:"Registrar visita"});
 expect(option).toHaveAttribute("aria-selected","true");
 expect(option).toHaveAttribute("aria-disabled","true");
 expect(option).toHaveAccessibleDescription("Versión 1 · 4 preguntas Ya no está disponible.");
 await userEvent.keyboard("{Escape}");
 expect(posts).toEqual([]);
});
it("recovers a persisted lost response by GET without reposting",async()=>{server.use(http.post("/api/whatsapp/chats/:id/form-messages",async({request})=>{posts.push(await request.json() as FormMessageRequest);return HttpResponse.error();}),http.get("/api/whatsapp/chats/:id/outgoing/:requestId",()=>HttpResponse.json(receipt(posts[0]))));const dialog=await openForm();await userEvent.click(within(dialog).getByRole("button",{name:"Enviar formulario"}));await userEvent.click((await screen.findAllByRole("button",{name:"Consultar envío"}))[0]);await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());expect(posts).toHaveLength(1);});
it.each(["Failed","Uncertain","Reviewed"] as const)("keeps a %s form card in the existing timeline without text reuse or false delivery",async state=>{const request={requestId:"019abcde-1000-7000-8000-000000000004",definitionId,versionId,expectedModeRevision:7,expectedRecipientContextRevision:"opaque-1",message:"Pedido previo"};thread.outgoing=[{...receipt(request),state} as Thread['outgoing'][number]];await openChat();expect(screen.getByText("Registrar visita")).toBeInTheDocument();expect(screen.queryByRole("button",{name:"Usar este texto en el borrador"})).not.toBeInTheDocument();expect(screen.queryByText("Entregado",{exact:true})).not.toBeInTheDocument();expect(screen.queryByText(/El formulario no le llegó/)).not.toBeInTheDocument();if(state==="Uncertain")expect(screen.getByRole("button",{name:"Ya revisé el WhatsApp"})).toBeInTheDocument();});

it("respects Retry-After when checking a lost form send without repeating its POST",async()=>{let reads=0;server.use(http.post("/api/whatsapp/chats/:id/form-messages",async({request})=>{posts.push(await request.json() as FormMessageRequest);return HttpResponse.error();}),http.get("/api/whatsapp/chats/:id/outgoing/:requestId",()=>{reads++;return HttpResponse.json({code:"General.TooManyRequests"},{status:429,headers:{"Retry-After":"30"}});}));const dialog=await openForm();const message=within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"});fireEvent.change(message,{target:{value:"Pedido privado congelado"}});await userEvent.click(within(dialog).getByRole("button",{name:"Enviar formulario"}));await userEvent.click(await within(dialog).findByRole("button",{name:"Consultar envío"}));await waitFor(()=>expect(reads).toBe(1));await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Consultar envío"})).toHaveAttribute("aria-disabled", "true"));expect(message).toHaveValue("Pedido privado congelado");expect(message).toBeDisabled();for(const action of screen.getAllByRole("button",{name:"Consultar envío"}))fireEvent.click(action);expect(reads).toBe(1);expect(posts).toHaveLength(1);});

// Why a form cannot be sent, and the wait of a 429, are not written under the buttons: they are the help (tooltip and description) of the disabled button.
it("explains why a form cannot be sent as help of the button",async()=>{
 contact.linkedAccount=null;contact.formEligibility={status:"NoLinkedAccount",recipientCulture:null,recipientContextRevision:null};
 await openChat();
 const reason="Para mandar un formulario, el número tiene que estar vinculado a una cuenta.";
 const trigger=screen.getByRole("button",{name:"Enviar formulario"});
 expect(trigger).toHaveAttribute("aria-disabled", "true");
 expect(trigger).toHaveAccessibleDescription(reason);
 expect(screen.getAllByText(reason)).toHaveLength(1);
 await userEvent.hover(trigger);
 expect(await screen.findByRole("tooltip")).toHaveTextContent(reason);
});
it("explains the wait of a form send as help of the footer action",async()=>{
 server.use(http.post("/api/whatsapp/chats/:id/form-messages",async({request})=>{posts.push(await request.json() as FormMessageRequest);return HttpResponse.error();}),http.get("/api/whatsapp/chats/:id/outgoing/:requestId",()=>HttpResponse.json({code:"General.TooManyRequests"},{status:429,headers:{"Retry-After":"30"}})));
 const dialog=await openForm();
 await userEvent.click(within(dialog).getByRole("button",{name:"Enviar formulario"}));
 await userEvent.click(await within(dialog).findByRole("button",{name:"Consultar envío"}));
 const wait=/^Esperá [0-9]+ segundos antes de volver a consultar o enviar\.$/;
 await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Consultar envío"})).toHaveAccessibleDescription(wait));
 expect(within(dialog).getByRole("button",{name:"Consultar envío"})).toHaveAttribute("aria-disabled", "true");
 // The wait is the reason of each control it turns off (the footer, the search, the forms, the pagination), never a visible text.
 for(const text of within(dialog).getAllByText(wait))expect(text).not.toBeVisible();
 expect(posts).toHaveLength(1);
});
// A 429 of the list or of the preparation also turns off what would ask again: the wait is its reason, with no text in the
// dialog. The list, which searches and pages, waits with its field off.
it("explains the wait of a form list as help of the form field",async()=>{
 server.use(http.get("/api/whatsapp/chats/:id/forms",()=>HttpResponse.json({code:"General.TooManyRequests"},{status:429,headers:{"Retry-After":"30"}})));
 await openChat();
 await waitFor(()=>expect(screen.getByRole("button",{name:"Enviar formulario"})).toBeEnabled());
 await userEvent.click(screen.getByRole("button",{name:"Enviar formulario"}));
 const dialog=await screen.findByRole("dialog");
 // The list is asked for when it opens (R5): its 429 closes it at once and turns the field off.
 await userEvent.click(within(dialog).getByRole("button",{name:"Formulario Elegí un formulario"}));
 const wait=/^Esperá [0-9]+ segundos antes de volver a consultar o enviar\.$/;
 await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Formulario Elegí un formulario"})).toHaveAccessibleDescription(wait));
 expect(within(dialog).getByRole("button",{name:"Formulario Elegí un formulario"})).toBeDisabled();
 expect(within(dialog).getByRole("group",{name:"Formulario"})).toHaveAccessibleDescription(wait);
 for(const text of within(dialog).getAllByText(wait))expect(text).not.toBeVisible();
});
it("explains the wait of a form preparation as help of its retry",async()=>{
 server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/preparation",()=>HttpResponse.json({code:"General.TooManyRequests"},{status:429,headers:{"Retry-After":"30"}})));
 await openChat();
 await waitFor(()=>expect(screen.getByRole("button",{name:"Enviar formulario"})).toBeEnabled());
 await userEvent.click(screen.getByRole("button",{name:"Enviar formulario"}));
 const dialog=await screen.findByRole("dialog");
 await chooseForm(dialog,"Registrar visita");
 const wait=/^Esperá [0-9]+ segundos antes de volver a consultar o enviar\.$/;
 const retry=await within(dialog).findByRole("button",{name:"Reintentar"});
 await waitFor(()=>expect(retry).toHaveAccessibleDescription(wait));
 expect(retry).toHaveAttribute("aria-disabled", "true");
 for(const text of within(dialog).getAllByText(wait))expect(text).not.toBeVisible();
});
// The same wait also turns off the field of the forms, whose list searches and pages: it is its reason too.
it("explains the wait of a form preparation as help of the form field",async()=>{
 server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/preparation",()=>HttpResponse.json({code:"General.TooManyRequests"},{status:429,headers:{"Retry-After":"30"}})));
 await openChat();
 await waitFor(()=>expect(screen.getByRole("button",{name:"Enviar formulario"})).toBeEnabled());
 await userEvent.click(screen.getByRole("button",{name:"Enviar formulario"}));
 const dialog=await screen.findByRole("dialog");
 await chooseForm(dialog,"Registrar visita");
 const wait=/^Esperá [0-9]+ segundos antes de volver a consultar o enviar\.$/;
 await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Reintentar"})).toHaveAccessibleDescription(wait));
 const field=within(dialog).getByRole("button",{name:"Formulario Registrar visita"});
 expect(field).toBeDisabled();
 expect(field).toHaveAccessibleDescription(wait);
 expect(within(dialog).getByRole("group",{name:"Formulario"})).toHaveAccessibleDescription(wait);
 for(const text of within(dialog).getAllByText(wait))expect(text).not.toBeVisible();
});
// With the dialog closed, the check next to «Enviar formulario» tells the same wait as its reason.
it("explains the wait of a frozen form send as help of the check beside the composer",async()=>{
 server.use(http.post("/api/whatsapp/chats/:id/form-messages",async({request})=>{posts.push(await request.json() as FormMessageRequest);return HttpResponse.error();}),http.get("/api/whatsapp/chats/:id/outgoing/:requestId",()=>HttpResponse.json({code:"General.TooManyRequests"},{status:429,headers:{"Retry-After":"30"}})));
 const dialog=await openForm();
 await userEvent.click(within(dialog).getByRole("button",{name:"Enviar formulario"}));
 await userEvent.click(await within(dialog).findByRole("button",{name:"Consultar envío"}));
 await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Consultar envío"})).toHaveAttribute("aria-disabled", "true"));
 await userEvent.click(within(dialog).getByRole("button",{name:"Cancelar"}));
 await waitFor(()=>expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
 const wait=/^Esperá [0-9]+ segundos antes de volver a consultar o enviar\.$/;
 const check=screen.getByRole("button",{name:"Consultar envío"});
 expect(check).toHaveAttribute("aria-disabled", "true");
 expect(check).toHaveAccessibleDescription(wait);
 for(const text of screen.getAllByText(wait))expect(text).not.toBeVisible();
});

it("keeps a request-conflict attempt frozen until its owned operation is checked", async () => {
  let reads = 0;
  server.use(http.post("/api/whatsapp/chats/:id/form-messages", async ({request}) => {
    posts.push(await request.json() as FormMessageRequest);
    return HttpResponse.json({code:"WhatsApp.Chat.RequestConflict"},{status:409});
  }), http.get("/api/whatsapp/chats/:id/outgoing/:requestId", () => { reads++; return HttpResponse.json(receipt(posts[0])); }));
  const dialog = await openForm();
  const message = within(dialog).getByRole("textbox", {name:"Mensaje que lo acompaña"});
  fireEvent.change(message, {target:{value:"Pedido privado exacto"}});
  await userEvent.click(within(dialog).getByRole("button", {name:"Enviar formulario"}));
  expect(await within(dialog).findByRole("button", {name:"Consultar envío"})).toBeEnabled();
  expect(message).toBeDisabled();
  expect(message).toHaveValue("Pedido privado exacto");
  expect(posts).toHaveLength(1);
  expect(reads).toBe(0);
  await userEvent.click(within(dialog).getByRole("button", {name:"Consultar envío"}));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  expect(reads).toBe(1);
  expect(posts).toHaveLength(1);
});

it("reopens the existing closed form dialog after a confirmed missing receipt and repeats only on request", async () => {
  let reads = 0;
  server.use(http.post("/api/whatsapp/chats/:id/form-messages", async ({request}) => {
    const body = await request.json() as FormMessageRequest;
    posts.push(body);
    return posts.length === 1 ? HttpResponse.error() : HttpResponse.json(receipt(body), {status:202});
  }), http.get("/api/whatsapp/chats/:id/outgoing/:requestId", () => {
    reads++;
    return new HttpResponse(null, {status:404});
  }));
  const dialog = await openForm();
  fireEvent.change(within(dialog).getByRole("textbox", {name:"Mensaje que lo acompaña"}), {target:{value:" Pedido exacto congelado "}});
  await userEvent.click(within(dialog).getByRole("button", {name:"Enviar formulario"}));
  await within(dialog).findByRole("button", {name:"Consultar envío"});
  await userEvent.click(within(dialog).getByRole("button", {name:"Cancelar"}));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(screen.getByRole("button", {name:"Enviar formulario"})).toBeDisabled();
  expect(reads).toBe(0);
  expect(posts).toHaveLength(1);
  await userEvent.click(screen.getAllByRole("button", {name:"Consultar envío"})[0]);
  const reopened = await screen.findByRole("dialog");
  expect(reads).toBe(1);
  const message = within(reopened).getByRole("textbox", {name:"Mensaje que lo acompaña"});
  expect(message).toBeDisabled();
  expect(message).toHaveValue(" Pedido exacto congelado ");
  expect(posts).toHaveLength(1);
  await userEvent.click(await within(reopened).findByRole("button", {name:"Repetir el mismo pedido"}));
  await waitFor(() => expect(posts).toHaveLength(2));
  expect(posts[1]).toEqual(posts[0]);
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
});

it("preserves read-only history when linked account and eligibility are withheld as null", async () => {
  contact.linkedAccount = null;
  contact.formEligibility = null;
  thread.messages.push({ audio: null, quickReplies: null, assistant: null, origin: "Conversation" as const,id:"019abcde-1000-7000-8000-000000000010",direction:"Inbound",kind:"Text",body:"Historial permitido",occurredAtUtc:contact.lastInboundAtUtc,inboundSequence:1,operatorUserId:null,status:null,errorCode:null,purpose:"Business"});
  server.use(http.get("/api/me", () => HttpResponse.json({...currentUser,permissions:["whatsapp.read"]})));
  await openChat();
  expect(screen.getByText("Historial permitido")).toBeInTheDocument();
  expect(screen.queryByText("Número sin cuenta vinculada")).not.toBeInTheDocument();
  expect(screen.queryByText(/Cuenta vinculada/)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", {name:"Enviar formulario"})).not.toBeInTheDocument();
  expect(screen.queryByRole("button", {name:"Enviar"})).not.toBeInTheDocument();
});
it.each([null, "juan@example.com"])("shows the authorized display name without inferring email absence when users.read is missing (%s)", async email => {
  contact.linkedAccount!.email = email;
  server.use(http.get("/api/me", () => HttpResponse.json({...currentUser,permissions:["whatsapp.read","whatsapp.send"]})));
  await openChat();
  expect(screen.queryByText(/juan@example.com/)).not.toBeInTheDocument();
  expect(screen.queryByText(/sin correo/)).not.toBeInTheDocument();
  expect(screen.getByText(/Juan Gómez/)).toBeInTheDocument();
  expect(screen.getByRole("button", {name:"Enviar formulario"})).toBeEnabled();
});


it("prepares recipient catalogs and shows their counts before sending", async () => {
  options[0] = {...options[0], hasCatalogQuestions: true};
  let preparations = 0;
  server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/preparation", () => {
    preparations++;
    return HttpResponse.json({culture:"es",recipientContextRevision:"opaque-1",preparation:{canSend:true,issues:[],catalogs:[{
      fieldId:"019abcde-1000-7000-8000-000000000020",label:"Cliente",count:1,
    }]}});
  }));
  const dialog = await openForm();
  expect(await within(dialog).findByText("Cliente: 1 opción" )).toBeInTheDocument();
  expect(preparations).toBe(1);
  await userEvent.click(within(dialog).getByRole("button", {name:"Enviar formulario"}));
  await waitFor(() => expect(posts).toHaveLength(1));
  expect(posts[0]).not.toHaveProperty("catalogs");
});

it.each([
  ["CatalogEmpty","Cliente: no tiene opciones y la pregunta es obligatoria."],
  ["RecipientDataMissing","No se puede mandar: Juan no tiene Zona, y «Cliente» muestra las opciones según ese dato. Cargáselo en «Editar usuario» y volvé a mandarlo."],
  ["CatalogFilterUnavailable","Cliente: el filtro no se puede usar. Avisale a quien administra el formulario."],
  ["CatalogTooLarge","Cliente: supera las 200 opciones que admite WhatsApp. Ajustá el catálogo antes de mandar."],
  ["CatalogUnavailable","Cliente: el catálogo no se puede usar. Avisale a quien lo administra."],
  ["CatalogOptionInvalid","Cliente: 2 opciones de Clientes no entran en WhatsApp. Revisá sus textos y detalles."],
])("blocks %s without losing either draft", async (reason, expected) => {
  options[0] = {...options[0], hasCatalogQuestions:true};
  server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/preparation", () => HttpResponse.json({
    culture:"es",recipientContextRevision:"opaque-1",preparation:{canSend:false,catalogs:[],issues:[{
      fieldId:"019abcde-1000-7000-8000-000000000020",label:"Cliente",code:"Forms.Record."+reason,catalogName:"Clientes",invalidOptionCount:reason==="CatalogOptionInvalid"?2:null,missingData:reason==="RecipientDataMissing"?"Zona":null,
    }]},
  })));
  const dialog = await openForm();
  const message = within(dialog).getByRole("textbox", {name:"Mensaje que lo acompaña"});
  fireEvent.change(message, {target:{value:"Mensaje intacto"}});
  expect(await within(dialog).findByText(expected)).toBeInTheDocument();
  expect(within(dialog).getByRole("button", {name:"Enviar formulario"})).toBeDisabled();
  expect(message).toHaveValue("Mensaje intacto");
  expect(posts).toEqual([]);
});

it("opens a fresh manual form send after an inactive item notice without posting automatically", async () => {
  thread.messages=[{ audio: null, quickReplies: null, assistant: null, origin: "Conversation" as const,id:"019abcde-1000-7000-8000-000000000029",direction:"Inbound",kind:"FlowReply",body:null,
    occurredAtUtc:contact.lastInboundAtUtc,inboundSequence:1,operatorUserId:null,status:null,errorCode:null,purpose:"Business",
    formReply:{state:"Rejected",definitionId,versionId,versionNumber:1,name:"Registrar visita",recordId:null,number:null,values:null,
      rejectionCode:"Forms.Record.CatalogItemInactive",rejectedQuestion:"Cliente"}}];
  await openChat();
  await userEvent.click(await screen.findByRole("button",{name:"Mandar de nuevo"}));
  const dialog=await screen.findByRole("dialog");
  expect(posts).toEqual([]);
  await chooseForm(dialog,"Registrar visita");
  await userEvent.click(within(dialog).getByRole("button",{name:"Enviar formulario"}));
  await waitFor(()=>expect(posts).toHaveLength(1));
  expect(posts[0]).not.toHaveProperty("flowToken");
});

it("retires prepared private options after an authoritative preparation denial", async () => {
  options[0]={...options[0],hasCatalogQuestions:true};
  let denied=false;
  server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/preparation",()=>denied?
    HttpResponse.json({code:"Http.Forbidden"},{status:403}):HttpResponse.json({culture:"es",recipientContextRevision:"opaque-1",
      preparation:{canSend:true,issues:[],catalogs:[{fieldId:"019abcde-1000-7000-8000-000000000020",label:"Cliente",count:1}]}})));
  const dialog=await openForm();
  await within(dialog).findByText("Cliente: 1 opción");
  const message=within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"});
  fireEvent.change(message,{target:{value:"Mensaje privado intacto"}});
  denied=true;
  await queryClient.invalidateQueries({queryKey:chatKey});
  await waitFor(()=>expect(within(dialog).queryByRole("button",{name:/^Formulario /})).not.toBeInTheDocument());
  await waitFor(()=>expect(JSON.stringify(queryClient.getQueryCache().getAll().map(query=>query.state.data))).not.toContain("Private option marker"));
  expect(message).toHaveValue("Mensaje privado intacto");
  expect(posts).toEqual([]);
});

it("explains how many options do not fit and names only their catalog", async () => {
  options[0] = {...options[0],hasCatalogQuestions:true};
  server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/preparation", () => HttpResponse.json({
    culture:"es",recipientContextRevision:"opaque-1",preparation:{canSend:false,catalogs:[],issues:[{
      fieldId:"019abcde-1000-7000-8000-000000000020",label:"Cliente",code:"Forms.Record.CatalogOptionInvalid",catalogName:"Clientes",invalidOptionCount:2,missingData:null,
    }]},
  })));
  const dialog = await openForm();
  expect(await within(dialog).findByText("Cliente: 2 opciones de Clientes no entran en WhatsApp. Revisá sus textos y detalles.")).toBeInTheDocument();
  expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toBeDisabled();
});

it("owns preparation network errors locally and retries once without losing the message", async () => {
  const notices = vi.spyOn(notifications,"notify").mockImplementation(()=>0);
  options[0]={...options[0],hasCatalogQuestions:true}; let reads=0;
  server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/preparation",()=>++reads===1?HttpResponse.error():HttpResponse.json({culture:"es",recipientContextRevision:"opaque-1",preparation:{catalogs:[{fieldId:"019abcde-1000-7000-8000-000000000020",label:"Cliente",count:1}],issues:[],canSend:true}})));
  const dialog=await openForm();
  await within(dialog).findByText("No pudimos cargar las opciones del catálogo.");
  const message=within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"});
  fireEvent.change(message,{target:{value:"Conservar borrador"}});
  expect(notices).toHaveBeenCalledTimes(1);
  expect(notices.mock.calls[0]![0].id).toBe("whatsapp:form-preparation:"+contact.id);
  expect(within(dialog).getAllByRole("button",{name:"Reintentar"})).toHaveLength(1);
  await userEvent.click(within(dialog).getByRole("button",{name:"Reintentar"}));
  await within(dialog).findByText("Cliente: 1 opción");
  expect(reads).toBe(2); expect(message).toHaveValue("Conservar borrador");
  expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toBeEnabled();
});
it("presents preparation 409 as a blocked form rather than a failed read", async () => {
  const notices=vi.spyOn(notifications,"notify").mockImplementation(()=>0);
  options[0]={...options[0],hasCatalogQuestions:true};
  server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/preparation",()=>HttpResponse.json({code:"WhatsApp.Flow.FormUnavailable"},{status:409})));
  const dialog=await openForm();
  await within(dialog).findByText("El formulario elegido ya no está disponible. Elegí otro.");
  expect(within(dialog).queryByRole("button",{name:"Reintentar"})).not.toBeInTheDocument();
  expect(notices).not.toHaveBeenCalled();
  expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toBeDisabled();
});

it.each(["NoLinkedAccount","InactiveAccount","NoEligibleForms","NoSend"])("hides resend when the form composer cannot open: %s", async reason => {
  thread.messages=[{ audio: null, quickReplies: null, assistant: null, origin: "Conversation" as const,id:"019abcde-1000-7000-8000-000000000029",direction:"Inbound",kind:"FlowReply",body:null,
    occurredAtUtc:contact.lastInboundAtUtc,inboundSequence:1,operatorUserId:null,status:null,errorCode:null,purpose:"Business",
    formReply:{state:"Rejected",definitionId,versionId,versionNumber:1,name:"Registrar visita",recordId:null,number:null,values:null,
      rejectionCode:"Forms.Record.CatalogItemInactive",rejectedQuestion:"Cliente"}}];
  if(reason==="NoSend") server.use(http.get("/api/me",()=>HttpResponse.json({...currentUser,permissions:["whatsapp.read"]})));
  else contact.formEligibility={...contact.formEligibility!,status:reason as "NoLinkedAccount"|"InactiveAccount"|"NoEligibleForms"};
  if(reason==="NoLinkedAccount")contact.linkedAccount=null;
  if(reason==="InactiveAccount")contact.linkedAccount!.isActive=false;
  await openChat();
  expect(screen.queryByRole("button",{name:"Mandar de nuevo"})).not.toBeInTheDocument();
  expect(posts).toEqual([]);
});

it("waits for complete presentation culture even without catalogs and sends the fallback opening without changing the account context", async () => {
 contact.formEligibility!.recipientCulture="en";
 let release!: () => void; const gate = new Promise<void>(resolve => { release=resolve; }); let preparations=0;
 server.use(http.post("/api/whatsapp/chats/:id/form-messages",async({request})=>{const body=await request.json() as FormMessageRequest;posts.push(body);return HttpResponse.json(receipt(body,"es"),{status:202});}));
 server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/preparation",async()=>{preparations++; await gate; return HttpResponse.json({culture:"es",recipientContextRevision:"opaque-1",preparation:{canSend:true,issues:[],catalogs:[]}});}));
 await openChat(); await waitFor(()=>expect(screen.getByRole("button",{name:"Enviar formulario"})).toBeEnabled()); await userEvent.click(screen.getByRole("button",{name:"Enviar formulario"})); const dialog=await screen.findByRole("dialog");
 await chooseForm(dialog,"Register visit");
 expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toBeDisabled();
 // While it prepares, the opening already names the chosen form, in the account's language.
 expect(within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"})).toHaveValue("Complete the form “Register visit”.");
 await waitFor(()=>expect(preparations).toBe(1)); await act(async()=>release());
 await waitFor(()=>expect(within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"})).toHaveValue("Completá el formulario «Registrar visita»."));
 expect(within(dialog).getByRole("button",{name:"Formulario Registrar visita"})).toBeInTheDocument();
 expect(within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"})).toHaveAccessibleDescription(/^Es lo que lee arriba del botón.*«Confirmar visita»/);
 expect(within(dialog).queryByText(/Cambió la cuenta/)).not.toBeInTheDocument();
 await userEvent.click(within(dialog).getByRole("button",{name:"Enviar formulario"})); await waitFor(()=>expect(posts).toHaveLength(1));
 expect(posts[0]).toMatchObject({expectedRecipientContextRevision:"opaque-1",message:null}); expect(posts[0]).not.toHaveProperty("culture");
});

it("preserves an edited opening while presentation culture is resolved after selecting a plain form", async () => {
 contact.formEligibility!.recipientCulture="en"; let release!: () => void; const gate=new Promise<void>(resolve=>{release=resolve;});
 server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/preparation",async()=>{await gate; return HttpResponse.json({culture:"es",recipientContextRevision:"opaque-1",preparation:{canSend:true,issues:[],catalogs:[]}});}));
 await openChat(); await waitFor(()=>expect(screen.getByRole("button",{name:"Enviar formulario"})).toBeEnabled()); await userEvent.click(screen.getByRole("button",{name:"Enviar formulario"})); const dialog=await screen.findByRole("dialog");
 await chooseForm(dialog,"Register visit"); const message=within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"});
 fireEvent.change(message,{target:{value:"Texto del operador intacto"}}); await act(async()=>release());
 await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Formulario Registrar visita"})).toBeInTheDocument());
 expect(message).toHaveValue("Texto del operador intacto"); await userEvent.click(within(dialog).getByRole("button",{name:"Enviar formulario"})); await waitFor(()=>expect(posts).toHaveLength(1)); expect(posts[0].message).toBe("Texto del operador intacto");
});

it("blocks a plain form after preparation fails and retries without losing the edited opening", async () => {
 contact.formEligibility!.recipientCulture="en"; let reads=0;
 server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/preparation",()=>++reads===1?HttpResponse.json({detail:"Falla temporal"},{status:500}):HttpResponse.json({culture:"es",recipientContextRevision:"opaque-1",preparation:{canSend:true,catalogs:[],issues:[]}})));
 await openChat(); await waitFor(()=>expect(screen.getByRole("button",{name:"Enviar formulario"})).toBeEnabled()); await userEvent.click(screen.getByRole("button",{name:"Enviar formulario"})); const dialog=await screen.findByRole("dialog"); await chooseForm(dialog,"Register visit");
 await within(dialog).findByText("No pudimos preparar el formulario."); expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toBeDisabled();
 const message=within(dialog).getByRole("textbox",{name:"Mensaje que lo acompaña"}); fireEvent.change(message,{target:{value:"Texto conservado"}});
 await userEvent.click(within(dialog).getByRole("button",{name:"Reintentar"})); await waitFor(()=>expect(within(dialog).getByRole("button",{name:"Formulario Registrar visita"})).toBeInTheDocument());
 expect(message).toHaveValue("Texto conservado"); expect(within(dialog).getByRole("button",{name:"Enviar formulario"})).toBeEnabled(); expect(reads).toBe(2); expect(posts).toEqual([]);
});

for (const original of ["es", "en"] as const) for (const secondaryText of [undefined, ""]) {
  it("selects and sends " + original + " original to the other account culture with " + (secondaryText === undefined ? "absent" : "empty") + " secondary", async () => {
    const secondary = original === "es" ? "en" : "es";
    const name = original === "es" ? "Registrar visita" : "Register visit";
    const submitLabel = original === "es" ? "Confirmar visita" : "Confirm visit";
    contact.formEligibility!.recipientCulture = secondary;
    options[0] = { ...options[0], name: { [original]: name, ...(secondaryText === undefined ? {} : { [secondary]: secondaryText }) }, submitLabel: { [original]: submitLabel, ...(secondaryText === undefined ? {} : { [secondary]: secondaryText }) } };
    server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/preparation", () => HttpResponse.json({ culture: original, recipientContextRevision: "opaque-1", preparation: { canSend: true, catalogs: [], issues: [] } })),
      http.post("/api/whatsapp/chats/:id/form-messages", async ({ request }) => { const body = await request.json() as FormMessageRequest; posts.push(body); const result = receipt(body, original); thread.outgoing = [result as Thread['outgoing'][number]]; return HttpResponse.json(result, { status: 202 }); }));
    await openChat();
    await userEvent.click(screen.getByRole("button", { name: "Enviar formulario" }));
    const dialog = await screen.findByRole("dialog");
    await chooseForm(dialog, name);
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Enviar formulario" })).toBeEnabled());
    expect(within(dialog).getByRole("textbox", { name: "Mensaje que lo acompaña" })).toHaveAccessibleDescription(new RegExp("^Es lo que lee arriba del botón.*«" + submitLabel + "»"));
    expect(within(dialog).getByRole("textbox", { name: "Mensaje que lo acompaña" })).toHaveValue(original === "es" ? "Completá el formulario «" + name + "»." : "Complete the form “" + name + "”.");
    await userEvent.click(within(dialog).getByRole("button", { name: "Enviar formulario" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(posts).toHaveLength(1);
    expect(posts[0]).toMatchObject({ definitionId, versionId, message: null, expectedRecipientContextRevision: "opaque-1" });
    expect(screen.getByText(name)).toBeInTheDocument();
    await act(async () => { await queryClient.invalidateQueries({ queryKey: chatKey }); });
    expect(screen.getByText(name)).toBeInTheDocument();
    expect(contact.formEligibility!.recipientCulture).toBe(secondary);
  });
}

// No explanations under the title or the message (2026-11-01): the message is marked required and its help goes in the (i).
it("opens the form dialog without explanations, with the message required and its help in the information icon", async () => {
 const dialog = await openDialog();
 expect(dialog).not.toHaveAttribute("aria-describedby");
 expect(within(dialog).queryByText(/Le llega por WhatsApp/)).not.toBeInTheDocument();
 const message = within(dialog).getByRole("textbox", { name: "Mensaje que lo acompaña" });
 expect(within(dialog).getByText("Mensaje que lo acompaña", { selector: "label" })).toHaveTextContent(/^Mensaje que lo acompaña \*$/);
 expect(message).toHaveAttribute("aria-required", "true");
 // Only its count describes it, as the datum of the field (DL, 2026-11-11).
 expect(message).toHaveAccessibleDescription("25 / 1024 caracteres");
 expect(within(dialog).queryByText(/El mensaje es obligatorio/)).not.toBeInTheDocument();
 await chooseForm(dialog,"Registrar visita");
 await waitFor(() => expect(within(dialog).getByRole("button", { name: "Enviar formulario" })).toBeEnabled());
 const help = "Es lo que lee arriba del botón «Abrir formulario». El botón final del formulario es otro: «Confirmar visita».";
 expect(message).toHaveAccessibleDescription(help + " 42 / 1024 caracteres");
 expect(within(dialog).getByRole("button", { name: "Más información sobre Mensaje que lo acompaña" })).toHaveAccessibleDescription(help);
 for (const text of within(dialog).getAllByText(help)) expect(text).not.toBeVisible();
 expect(valueOf(dialog, "Se puede mandar hasta")).toBeVisible();
 expect(within(dialog).queryByText(/24 horas después/)).not.toBeInTheDocument();
});

// Why the form cannot be sent any more is the reason of its disabled send, not a paragraph above the footer (C4, 2026-11-01).
it.each([
 ["Assistant", "Tomá la atención manual para contestar."],
 ["Closed", "Pasaron 24 horas desde el último mensaje del cliente."],
] as const)("gives the reason of a send that closes while the dialog is open (%s) as help of the footer action", async (reason, text) => {
 const dialog = await openForm();
 if (reason === "Assistant") contact.mode = "Assistant"; else contact.lastInboundAtUtc = "2020-01-01T00:00:00Z";
 await queryClient.invalidateQueries({ queryKey: chatKey });
 await waitFor(() => expect(within(dialog).getByRole("button", { name: "Enviar formulario" })).toHaveAccessibleDescription(text));
 expect(within(dialog).getByRole("button", { name: "Enviar formulario" })).toHaveAttribute("aria-disabled", "true");
 for (const shown of within(dialog).getAllByText(text)) expect(shown).not.toBeVisible();
 expect(within(dialog).queryByText(/El envío de plantillas/)).not.toBeInTheDocument();
});

// The list of forms is the only piece to choose, from the server (2026-11-22): the wait, the failure with its Retry, the search
// and «Mostrar N más» are said inside it.
// R5 (AB-363): opening the dialog reads nothing of the list; opening the list asks for its first page, twenty at a time.
it("asks for the forms when their list opens, not when the dialog opens", async () => {
 const lists: URLSearchParams[] = [];
 server.use(http.get("/api/whatsapp/chats/:id/forms", ({ request }) => { lists.push(new URL(request.url).searchParams); return HttpResponse.json(formsPage()); }));
 const dialog = await openDialog();
 await within(dialog).findByRole("button", { name: "Formulario Elegí un formulario" });
 await act(async () => { await new Promise(resolve => setTimeout(resolve, 50)); });
 expect(lists).toEqual([]);
 const list = await openForms(dialog);
 await within(list).findByRole("option", { name: "Registrar visita" });
 expect(lists.map(params => Object.fromEntries(params))).toEqual([{ page: "1", pageSize: "20", search: "" }]);
});
it("shows the forms loading inside the list until it answers, each with its version and questions in grey", async () => {
 const wait = held();
 server.use(http.get("/api/whatsapp/chats/:id/forms", async () => { await wait.answer; return HttpResponse.json(formsPage()); }));
 const dialog = await openDialog();
 const field = within(dialog).getByRole("button", { name: "Formulario Elegí un formulario" });
 const list = await openForms(dialog);
 try {
  expect(await within(list.parentElement!).findByRole("status", { name: "Buscando…" })).toBeInTheDocument();
 } finally { await wait.release(); }
 const option = await within(list).findByRole("option", { name: "Registrar visita" });
 expect(option).toHaveAccessibleDescription("Versión 1 · 4 preguntas");
 expect(option).toHaveAttribute("aria-selected", "false");
 await userEvent.click(option);
 expect(field).toHaveAccessibleName("Formulario Registrar visita");
 expect(field).toHaveFocus();
});

it("keeps the forms in sight while «Mostrar N más» brings the next page", async () => {
 const next = { ...options[0], definitionId: "019abcde-1000-7000-8000-000000000011", versionId: "019abcde-1000-7000-8000-000000000012", name: { es: "Otro formulario", en: "Another form" } };
 const wait = held();
 server.use(http.get("/api/whatsapp/chats/:id/forms", async ({ request }) => {
  const page = Number(new URL(request.url).searchParams.get("page"));
  if (page === 2) await wait.answer;
  return HttpResponse.json(formsPage(page === 2 ? [next] : options, page, 2, 5));
 }));
 const dialog = await openDialog();
 const list = await openForms(dialog);
 await within(list).findByRole("option", { name: "Registrar visita" });
 expect(within(list.parentElement!).getByRole("status")).toHaveTextContent("5 opciones");
 try {
  await userEvent.click(within(list.parentElement!).getByRole("button", { name: "Mostrar 4 más" }));
  expect(await within(list.parentElement!).findByRole("button", { name: "Cargando…" })).toHaveAttribute("aria-busy", "true");
  expect(within(list).getByRole("option", { name: "Registrar visita" })).toBeInTheDocument();
 } finally { await wait.release(); }
 expect(await within(list).findByRole("option", { name: "Otro formulario" })).toBeInTheDocument();
 expect(within(list).getAllByRole("option").map(option => option.querySelector("[id$='-label']")?.textContent)).toEqual(["Registrar visita", "Otro formulario"]);
});

it("searches the forms in the server from the list", async () => {
 const searches: string[] = [];
 options = [options[0], { ...options[0], definitionId: "019abcde-1000-7000-8000-000000000011", versionId: "019abcde-1000-7000-8000-000000000012", name: { es: "Recepción de insumos", en: "Supplies received" } }];
 server.use(http.get("/api/whatsapp/chats/:id/forms", ({ request }) => {
  const search = new URL(request.url).searchParams.get("search") ?? "";
  searches.push(search);
  const matching = options.filter(option => option.name.es!.toLowerCase().includes(search.toLowerCase()));
  return HttpResponse.json(formsPage(matching, 1, 1, matching.length));
 }));
 const dialog = await openDialog();
 const list = await openForms(dialog);
 await within(list).findByRole("option", { name: "Recepción de insumos" });
 await userEvent.type(within(list.parentElement!).getByRole("combobox", { name: "Buscar en Formulario" }), "visita");
 // What is typed waits until the person pauses: the server is asked once, and only for what matches.
 const found = await within(list).findByRole("option", { name: "Registrar visita" });
 expect(within(list).queryByRole("option", { name: "Recepción de insumos" })).not.toBeInTheDocument();
 expect(searches).toEqual(["", "visita"]);
 await userEvent.click(found);
 expect(within(dialog).getByRole("textbox", { name: "Mensaje que lo acompaña" })).toHaveValue("Completá el formulario «Registrar visita».");
});

// The chosen form of another page stays first in the list, chosen (LR3-A), never «Elegido: …», and the field keeps its name.
it("keeps the chosen form of another page first in the list, chosen, with its name in the field", { timeout: 15000 }, async () => {
 const next = { ...options[0], definitionId: "019abcde-1000-7000-8000-000000000011", versionId: "019abcde-1000-7000-8000-000000000012", versionNumber: 3, questionCount: 8, name: { es: "Visita técnica", en: "Technical visit" } };
 server.use(http.get("/api/whatsapp/chats/:id/forms", ({ request }) => {
  const page = Number(new URL(request.url).searchParams.get("page")) || 1;
  return HttpResponse.json(formsPage(page === 2 ? [next] : options, page, 2, 5));
 }));
 let dialog = await openDialog();
 let list = await openForms(dialog);
 await within(list).findByRole("option", { name: "Registrar visita" });
 await userEvent.click(within(list.parentElement!).getByRole("button", { name: "Mostrar 4 más" }));
 await userEvent.click(await within(list).findByRole("option", { name: "Visita técnica" }));
 // Another time the dialog opens, the list starts again from its first page.
 await userEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
 await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
 await userEvent.click(screen.getByRole("button", { name: "Enviar formulario" }));
 dialog = await screen.findByRole("dialog");
 const field = await within(dialog).findByRole("button", { name: "Formulario Visita técnica" });
 list = await openForms(dialog);
 await within(list).findByRole("option", { name: "Registrar visita" });
 const [chosen] = within(list).getAllByRole("option");
 expect(chosen).toHaveAccessibleName("Visita técnica");
 expect(chosen).toHaveAttribute("aria-selected", "true");
 expect(chosen).toHaveAccessibleDescription("Versión 3 · 8 preguntas");
 expect(list).not.toHaveTextContent("Elegido");
 await userEvent.click(within(list).getByRole("option", { name: "Registrar visita" }));
 expect(field).toHaveAccessibleName("Formulario Registrar visita");
 list = await openForms(dialog);
 expect(within(list).queryByRole("option", { name: "Visita técnica" })).not.toBeInTheDocument();
 await userEvent.keyboard("{Escape}");
});

it("says inside the list that the forms failed and searches again with its Retry until they answer", async () => {
 vi.spyOn(notifications, "notify").mockImplementation(() => 0);
 let reads = 0;
 const wait = held();
 server.use(http.get("/api/whatsapp/chats/:id/forms", async () => {
  if (++reads === 1) return HttpResponse.json({ code: "General.Unexpected" }, { status: 500 });
  await wait.answer;
  return HttpResponse.json(formsPage());
 }));
 const dialog = await openDialog();
 const list = await openForms(dialog);
 expect(await within(list.parentElement!).findByText("No se pudieron traer las opciones.")).toBeInTheDocument();
 try {
  await userEvent.click(within(list.parentElement!).getByRole("button", { name: "Reintentar" }));
  expect(await within(list.parentElement!).findByRole("status", { name: "Buscando…" })).toBeInTheDocument();
 } finally { await wait.release(); }
 expect(await within(list).findByRole("option", { name: "Registrar visita" })).toBeInTheDocument();
 expect(reads).toBe(2);
});

it("shows that it retries the preparation of a form until it answers", async () => {
 vi.spyOn(notifications, "notify").mockImplementation(() => 0);
 let reads = 0;
 const wait = held();
 server.use(http.get("/api/whatsapp/chats/:id/forms/:definitionId/versions/:versionId/preparation", async () => {
  if (++reads === 1) return HttpResponse.json({ detail: "Falla temporal" }, { status: 500 });
  await wait.answer;
  return HttpResponse.json({ culture: "es", recipientContextRevision: "opaque-1", preparation: { canSend: true, catalogs: [], issues: [] } });
 }));
 const dialog = await openDialog();
 await chooseForm(dialog,"Registrar visita");
 const retry = await within(dialog).findByRole("button", { name: "Reintentar" });
 try {
  await userEvent.click(retry);
  const working = await within(dialog).findByRole("button", { name: "Reintentando…" });
  expect(working).toHaveAttribute("aria-busy", "true");
  expect(working).toBeDisabled();
 } finally { await wait.release(); }
 await waitFor(() => expect(within(dialog).getByRole("button", { name: "Enviar formulario" })).toBeEnabled());
});

it("shows that it saves the form send until the request answers, without letting the dialog close", async () => {
 const wait = held();
 server.use(http.post("/api/whatsapp/chats/:id/form-messages", async ({ request }) => {
  const body = await request.json() as FormMessageRequest; posts.push(body); await wait.answer;
  const result = receipt(body); thread.outgoing = [result as Thread["outgoing"][number]];
  return HttpResponse.json(result, { status: 202 });
 }));
 const dialog = await openForm();
 try {
  await userEvent.click(within(dialog).getByRole("button", { name: "Enviar formulario" }));
  const working = await within(dialog).findByRole("button", { name: "Guardando…" });
  expect(working).toHaveAttribute("aria-busy", "true");
  expect(within(dialog).getByRole("button", { name: "Cancelar" })).toBeDisabled();
 } finally { await wait.release(); }
 await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
 expect(posts).toHaveLength(1);
});

it("shows that it checks an uncertain form send from the footer until the lookup answers", async () => {
 const wait = held();
 server.use(http.post("/api/whatsapp/chats/:id/form-messages", async ({ request }) => { posts.push(await request.json() as FormMessageRequest); return HttpResponse.error(); }),
  http.get("/api/whatsapp/chats/:id/outgoing/:requestId", async () => { await wait.answer; return HttpResponse.json(receipt(posts[0])); }));
 const dialog = await openForm();
 await userEvent.click(within(dialog).getByRole("button", { name: "Enviar formulario" }));
 const check = await within(dialog).findByRole("button", { name: "Consultar envío" });
 try {
  await userEvent.click(check);
  const working = await within(dialog).findByRole("button", { name: "Consultando…" });
  expect(working).toHaveAttribute("aria-busy", "true");
  expect(working).toBeDisabled();
 } finally { await wait.release(); }
 await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
 expect(posts).toHaveLength(1);
});

it("shows that it checks a frozen form send from beside the composer until the lookup answers", async () => {
 const wait = held();
 server.use(http.post("/api/whatsapp/chats/:id/form-messages", async ({ request }) => { posts.push(await request.json() as FormMessageRequest); return HttpResponse.error(); }),
  http.get("/api/whatsapp/chats/:id/outgoing/:requestId", async () => { await wait.answer; return HttpResponse.json(receipt(posts[0])); }));
 const dialog = await openForm();
 await userEvent.click(within(dialog).getByRole("button", { name: "Enviar formulario" }));
 await within(dialog).findByRole("button", { name: "Consultar envío" });
 await userEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
 await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
 try {
  await userEvent.click(screen.getAllByRole("button", { name: "Consultar envío" })[0]);
  const working = await screen.findByRole("button", { name: "Consultando…" });
  expect(working).toHaveAttribute("aria-busy", "true");
  expect(working).toBeDisabled();
 } finally { await wait.release(); }
 await waitFor(() => expect(screen.queryByRole("button", { name: "Consultando…" })).not.toBeInTheDocument());
 expect(posts).toHaveLength(1);
});

// CW7: a form with a list that depends on another answer is loaded in the app, so its option is off and says why (MA1-A).
it("shows a form whose list depends on another answer off, with the question that depends", async () => {
 options[0] = { ...options[0], dependentQuestion: { es: "Sucursal", en: "Branch" } };
 const dialog = await openDialog();
 const list = await openForms(dialog);
 const option = await within(list).findByRole("option", { name: "Registrar visita" });
 expect(option).toHaveAttribute("aria-disabled", "true");
 expect(option).toHaveAccessibleDescription("«Sucursal» depende de otra respuesta: se carga desde la app");
 expect(within(list).queryByText(/^Versión 1 ·/)).not.toBeInTheDocument();
 await userEvent.click(option);
 expect(screen.getByRole("listbox", { name: "Formulario" })).toBeInTheDocument();
 await userEvent.keyboard("{Escape}");
 expect(within(dialog).getByRole("button", { name: "Formulario Elegí un formulario" })).toHaveFocus();
});
