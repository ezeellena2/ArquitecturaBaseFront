import { act,screen,waitFor,within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useEffect } from "react";
import { useQueryClient,type QueryClient } from "@tanstack/react-query";
import { http,HttpResponse } from "msw";
import { beforeEach,expect,it,vi } from "vitest";
import { server } from "@/test/mocks/server";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import { notify,dismissNotification } from "@/shared/ui/notifications";
import { FormSuggestionsSection } from "./FormSuggestionsSection";
const id="0199a0c0-0000-7000-8000-000000000010",destinationId="0199a0c0-0000-7000-8000-000000000020",version="0199a0c0-0000-7000-8000-000000000030",fieldId="0199a0c0-0000-7000-8000-000000000040",targetId="0199a0c0-0000-7000-8000-000000000050",actor="0199a0c0-0000-7000-8000-000000000060";
const scope={actorId:actor,culture:"es" as const,permissions:["formsuggestions.manage"]};
const current=()=>({id:null,definitionId:id,sourceVersionId:null,revision:0,suggestions:[],createdAtUtc:null,author:null});
const question=(fieldId:string,label:string,type="shortText")=>({fieldId,key:"field_"+fieldId.replaceAll("-",""),label:{es:label},help:null,type,required:false,maxLength:type==="shortText"?100:null,options:null});
const source={definitionId:id,versionId:version,name:{es:"Entrega"},originalCulture:"es",questions:[question(fieldId,"Bultos","decimal")]};
const destination={definitionId:destinationId,versionId:version,name:{es:"Facturar entrega"},originalCulture:"es",questions:[question(targetId,"Entrega asociada")]};
function setup(){server.use(http.get("/api/forms/definitions/:id/suggestions",()=>HttpResponse.json(current())),http.get("/api/forms/definitions/:id/suggestions/options",()=>HttpResponse.json({source,destinations:[destination],unavailableDestinations:[],conditionChoices:{}})),http.get("/api/forms/definitions/:id/suggestions/revisions",()=>HttpResponse.json({items:[],page:1,pageSize:10,totalCount:0,totalPages:0,hasPrevious:false,hasNext:false})));}
const props=()=>({definitionId:id,definitionRevision:1,scope,onDirtyChange:vi.fn()});
function serveSavedSuggestions() {
  server.use(http.get("/api/forms/definitions/:id/suggestions", () => HttpResponse.json({
    ...current(), id: version, sourceVersionId: version, revision: 1, createdAtUtc: "2026-10-17T12:00:00Z",
  })));
}

it("reads suggestions once across a form draft revision and loads history on demand", async () => {
  setup();
  const read = vi.fn(() => HttpResponse.json({
    ...current(), id: version, sourceVersionId: version, revision: 1, createdAtUtc: "2026-10-17T12:00:00Z",
  }));
  const history = vi.fn(() => HttpResponse.json({ items: [{
    id: version, revision: 1, createdAtUtc: "2026-10-17T12:00:00Z", author: null,
    changes: { addedSuggestions: 1, updatedSuggestions: 0, removedSuggestions: 0, orderChanged: false },
  }], page: 1, pageSize: 10, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false }));
  server.use(http.get("/api/forms/definitions/:id/suggestions", read),
    http.get("/api/forms/definitions/:id/suggestions/revisions", history));
  const initial = props();
  const screenView = renderWithProviders(<FormSuggestionsSection {...initial} publishedVersionId={version} />);
  const trigger = await screen.findByRole("button", { name: "Historial" });
  await waitFor(() => expect(trigger).toBeEnabled());
  expect(history).not.toHaveBeenCalled();

  screenView.rerender(<FormSuggestionsSection {...initial} publishedVersionId={version} definitionRevision={2} />);
  expect(read).toHaveBeenCalledTimes(1);
  expect(history).not.toHaveBeenCalled();

  await userEvent.click(trigger);
  expect(await screen.findByRole("button", { name: "Revisión 1" })).toBeInTheDocument();
  expect(history).toHaveBeenCalledTimes(1);
});
async function add(){await userEvent.click(await screen.findByRole("button",{name:"Agregar sugerencia"}));await pick(/^Formulario a sugerir /,"Facturar entrega");await userEvent.type(screen.getByRole("textbox",{name:"Cuándo sugerirlo"}),"Cuando pide factura");}
beforeEach(()=>vi.clearAllMocks());
// The band of a surface: its title, the (i) of its help and its actions.
const bandOf=(title:string)=>screen.getByRole("heading",{name:title}).closest("section")!.firstElementChild as HTMLElement;
const suggestionsHelp="Después de esta respuesta, el asistente puede ofrecer estos formularios a quien respondió. Se aplica al guardar: no hace falta volver a publicar en WhatsApp.";
it("saves a monolingual suggestion independently with a record number mapping and stable identities",async()=>{setup();const writes=vi.fn();server.use(http.post("/api/forms/definitions/:id/suggestions",async({request})=>{const body=await request.json() as {suggestions:unknown[]};writes(body);return HttpResponse.json({...current(),id:version,sourceVersionId:version,revision:1,suggestions:body.suggestions.map(row=>({...row as object,destinationVersionId:version})),createdAtUtc:"2026-10-17T12:00:00Z"},{status:201});}));const p=props();renderWithProviders(<FormSuggestionsSection {...p}/>);await add();await userEvent.click(screen.getByRole("button",{name:"Agregar dato"}));await pick(/^Dato de origen 1 /,/· Número de la respuesta$/);await pick(/^Pregunta de destino 1 /,"Entrega asociada");await userEvent.click(screen.getByRole("button",{name:"Guardar sugerencias"}));await waitFor(()=>expect(writes).toHaveBeenCalledOnce());expect(writes).toHaveBeenCalledWith({expectedRevision:0,suggestions:[{id:expect.any(String),destinationDefinitionId:destinationId,mode:"Assistant",when:"Cuando pide factura",isActive:true,conditions:[],mappings:[{source:{kind:"RecordNumber",fieldId:null},destinationFieldId:targetId}]}]});await waitFor(()=>expect(p.onDirtyChange).toHaveBeenLastCalledWith(false));expect(vi.mocked(notify).mock.calls.at(-1)?.[0]).toMatchObject({kind:"success"});});
it("retains its own whole draft through a conflict and uses the reread revision only after an explicit choice",async()=>{setup();let revision=0;const writes:unknown[]=[];server.use(http.get("/api/forms/definitions/:id/suggestions",()=>HttpResponse.json({...current(),revision,id:revision?version:null})),http.post("/api/forms/definitions/:id/suggestions",async({request})=>{const body=await request.json() as {suggestions:unknown[]};writes.push(body);if(writes.length===1){revision=2;return HttpResponse.json({code:"Forms.Suggestion.RevisionConflict"},{status:409});}return HttpResponse.json({...current(),id:version,sourceVersionId:version,revision:3,suggestions:body.suggestions.map(row=>({...row as object,destinationVersionId:version})),createdAtUtc:"2026-10-17T12:00:00Z"},{status:201});}));renderWithProviders(<FormSuggestionsSection {...props()}/>);await add();await userEvent.click(screen.getByRole("button",{name:"Guardar sugerencias"}));await userEvent.click(await screen.findByRole("button",{name:"Releer sugerencias"}));expect(screen.getByRole("textbox",{name:"Cuándo sugerirlo"})).toHaveValue("Cuando pide factura");await userEvent.click(await screen.findByRole("button",{name:"Conservar mis cambios"}));expect(writes).toHaveLength(1);await userEvent.click(screen.getByRole("button",{name:"Guardar sugerencias"}));await waitFor(()=>expect(writes).toHaveLength(2));expect(writes[1]).toEqual({...writes[0] as object,expectedRevision:2});});
it("notifies one recoverable save failure without duplicating the cause or losing the draft",async()=>{setup();server.use(http.post("/api/forms/definitions/:id/suggestions",()=>HttpResponse.json({code:"Test.Save",detail:"Falló este guardado."},{status:500})));const view=renderWithProviders(<FormSuggestionsSection {...props()}/>);await add();await userEvent.click(screen.getByRole("button",{name:"Guardar sugerencias"}));await waitFor(()=>expect(notify).toHaveBeenCalledOnce());const notice=vi.mocked(notify).mock.calls[0][0];expect(notice.kind).toBe("error");expect(screen.queryByText(notice.message)).not.toBeInTheDocument();expect(screen.getByRole("textbox",{name:"Cuándo sugerirlo"})).toHaveValue("Cuando pide factura");expect(screen.getByRole("button",{name:"Guardar sugerencias"})).toBeEnabled();view.unmount();expect(dismissNotification).toHaveBeenCalledWith(notice.id);});
it("does not request configuration without its own permission",async()=>{setup();const calls=vi.fn();server.use(http.get("/api/forms/definitions/:id/suggestions",()=>{calls();return HttpResponse.json(current());}));await act(async()=>{renderWithProviders(<FormSuggestionsSection {...props()} scope={{...scope,permissions:["formtemplates.read"]}}/>);});expect(calls).not.toHaveBeenCalled();expect(screen.queryByRole("button",{name:"Guardar sugerencias"})).not.toBeInTheDocument();});
it("removes the private draft and all configuration queries after a confirmed permission denial",async()=>{setup();const secret="Contenido privado sugerido";const row={id:version,destinationDefinitionId:destinationId,destinationVersionId:version,mode:"Assistant",when:secret,isActive:true,conditions:[],mappings:[]};server.use(http.get("/api/forms/definitions/:id/suggestions",()=>HttpResponse.json({...current(),id:version,sourceVersionId:version,revision:1,suggestions:[row],createdAtUtc:"2026-10-17T12:00:00Z"})),http.post("/api/forms/definitions/:id/suggestions",()=>HttpResponse.json({code:"Test.Forbidden"},{status:403})));let client:QueryClient|undefined;function Probe(){const value=useQueryClient();useEffect(()=>{client=value;},[value]);return null;}renderWithProviders(<><Probe/><FormSuggestionsSection {...props()}/></>);await userEvent.click(await screen.findByRole("button",{name:"Editar sugerencia 1"}));await userEvent.type(screen.getByRole("textbox",{name:"Cuándo sugerirlo"})," propio");await userEvent.click(screen.getByRole("button",{name:"Guardar sugerencias"}));await screen.findByText("Ya no tenés permiso para administrar las sugerencias.");expect(screen.queryByDisplayValue(new RegExp(secret))).not.toBeInTheDocument();await waitFor(()=>expect(client?.getQueryCache().getAll().some(query=>JSON.stringify(query.state.data)?.includes(secret))).toBe(false));});
it("returns focus to the same row after Done and to Add after removing the last suggestion",async()=>{setup();renderWithProviders(<FormSuggestionsSection {...props()}/>);await add();await userEvent.click(screen.getByRole("button",{name:"Listo"}));const edit=screen.getByRole("button",{name:"Editar sugerencia 1"});await waitFor(()=>expect(edit).toHaveFocus());await userEvent.click(screen.getByRole("button",{name:"Quitar sugerencia 1"}));await waitFor(()=>expect(screen.getByRole("button",{name:"Agregar sugerencia"})).toHaveFocus());});
it("explains the unpublished source as configuration state without issuing an operational notice",async()=>{setup();server.use(http.get("/api/forms/definitions/:id/suggestions/options",()=>HttpResponse.json({code:"Forms.Suggestion.SourceNotPublished"},{status:409})));renderWithProviders(<FormSuggestionsSection {...props()}/>);expect(await screen.findByText("Publicá el formulario para configurar qué sugerir después.")).toBeVisible();expect(notify).not.toHaveBeenCalled();expect(screen.queryByRole("button",{name:"Agregar sugerencia"})).not.toBeInTheDocument();});
vi.mock("@/shared/ui/notifications",async()=>({...await vi.importActual<typeof import("@/shared/ui/notifications")>("@/shared/ui/notifications"),notify:vi.fn(),dismissNotification:vi.fn()}));

it("refreshes published metadata after publishing without overwriting an unsaved suggestion",async()=>{setup();let available=false;server.use(http.get("/api/forms/definitions/:id/suggestions/options",()=>available?HttpResponse.json({source,destinations:[destination],unavailableDestinations:[],conditionChoices:{}}):HttpResponse.json({code:"Forms.Suggestion.SourceNotPublished"},{status:409})));const p=props();const view=renderWithProviders(<FormSuggestionsSection {...p} publishedVersionId={null}/>);await screen.findByText("Publicá el formulario para configurar qué sugerir después.");available=true;view.rerender(<FormSuggestionsSection {...p} publishedVersionId={version}/>);await add();expect(screen.getByRole("textbox",{name:"Cuándo sugerirlo"})).toHaveValue("Cuando pide factura");const updated={...destination,questions:[question(targetId,"Nueva pregunta publicada")]};server.use(http.get("/api/forms/definitions/:id/suggestions/options",()=>HttpResponse.json({source,destinations:[updated],unavailableDestinations:[],conditionChoices:{}})));view.rerender(<FormSuggestionsSection {...p} publishedVersionId={destinationId}/>);await userEvent.click(screen.getByRole("button",{name:"Agregar dato"}));expect(await within(await openList(/^Pregunta de destino 1 /)).findByRole("option",{name:"Nueva pregunta publicada"})).toBeInTheDocument();await userEvent.keyboard("{Escape}");expect(screen.getByRole("textbox",{name:"Cuándo sugerirlo"})).toHaveValue("Cuando pide factura");});

it("views a fixed historical suggestion without relabeling its old destination or adopting it",async()=>{setup();serveSavedSuggestions();const oldVersion=crypto.randomUUID();const row={id:version,destinationDefinitionId:destinationId,destinationVersionId:oldVersion,mode:"Assistant",when:"Motivo histórico",isActive:true,conditions:[],mappings:[]};let details=0;server.use(http.get("/api/forms/definitions/:id/suggestions/revisions",()=>HttpResponse.json({items:[{id:version,revision:1,createdAtUtc:"2026-10-17T12:00:00Z",author:null,changes:{addedSuggestions:1,updatedSuggestions:0,removedSuggestions:0,orderChanged:false}}],page:1,pageSize:10,totalCount:1,totalPages:1,hasPrevious:false,hasNext:false})),http.get("/api/forms/definitions/:id/suggestions/revisions/:revision",()=>{details++;return HttpResponse.json({...current(),id:version,sourceVersionId:version,revision:1,suggestions:[row],createdAtUtc:"2026-10-17T12:00:00Z"});}));const p=props();renderWithProviders(<FormSuggestionsSection {...p}/>);const history=await screen.findByRole("button",{name:"Historial"});await waitFor(()=>expect(history).toBeEnabled());await userEvent.click(history);const panel=await screen.findByRole("dialog",{name:"Historial de sugerencias"});expect(details).toBe(0);await userEvent.click(await within(panel).findByRole("button",{name:"Revisión 1"}));expect(await within(panel).findByRole("heading",{name:"Revisión 1"})).toBeVisible();expect(within(panel).getByText(/Motivo histórico/)).toBeVisible();expect(within(panel).getByText("Formulario de otra versión")).toBeVisible();expect(within(panel).queryByRole("textbox")).not.toBeInTheDocument();expect(p.onDirtyChange).toHaveBeenLastCalledWith(false);await userEvent.click(within(panel).getByRole("button",{name:"Cerrar"}));await waitFor(()=>expect(history).toHaveFocus());});

it("opens the stable suggestion of a nested HTTP field error and focuses the marked source without losing the other draft",async()=>{setup();server.use(http.post("/api/forms/definitions/:id/suggestions",()=>HttpResponse.json({code:"Forms.Suggestion.ContentInvalid",detail:"Revisá los datos marcados.",errors:{"suggestions[0].mappings[0].source":["La pregunta de origen cambió."]}},{status:400})));renderWithProviders(<FormSuggestionsSection {...props()}/>);await add();await userEvent.click(screen.getByRole("button",{name:"Agregar dato"}));await pick(/^Pregunta de destino 1 /,"Entrega asociada");await userEvent.click(screen.getByRole("button",{name:"Listo"}));await add();await userEvent.type(screen.getByRole("textbox",{name:"Cuándo sugerirlo"})," segundo borrador");await userEvent.click(screen.getByRole("button",{name:"Guardar sugerencias"}));const first=within(screen.getByRole("region",{name:"Sugerencia 1"}));await waitFor(()=>expect(first.getByRole("button",{name:"Editar sugerencia 1"})).toHaveAttribute("aria-expanded","true"),{timeout:1000});const control=first.getByRole("button",{name:/^Dato de origen 1 /});expect(control).toHaveAttribute("aria-invalid","true");expect(control).toHaveAccessibleDescription("La pregunta de origen cambió.");await waitFor(()=>expect(control).toHaveFocus());expect(within(screen.getByRole("region",{name:"Sugerencia 2"})).getByText(/Cuando pide factura segundo borrador/)).toBeVisible();expect(notify).not.toHaveBeenCalled();});
it("keeps one general notification for an unknown HTTP validation path instead of dropping its message",async()=>{setup();server.use(http.post("/api/forms/definitions/:id/suggestions",()=>HttpResponse.json({code:"Forms.Suggestion.ContentInvalid",detail:"Cambió una parte de la configuración que hay que revisar.",errors:{"unknown.field":["No se reconoce este dato."]}},{status:400})));renderWithProviders(<FormSuggestionsSection {...props()}/>);await add();await userEvent.click(screen.getByRole("button",{name:"Guardar sugerencias"}));await waitFor(()=>expect(notify).toHaveBeenCalledOnce());expect(vi.mocked(notify).mock.calls[0][0]).toMatchObject({kind:"error",message:"Cambió una parte de la configuración que hay que revisar."});expect(screen.queryByText("Cambió una parte de la configuración que hay que revisar.")).not.toBeInTheDocument();expect(screen.getByRole("textbox",{name:"Cuándo sugerirlo"})).toHaveValue("Cuando pide factura");await waitFor(()=>expect(screen.getByRole("button",{name:"Guardar sugerencias"})).toBeEnabled());});

it("keeps the suggestions header to Add and Save without draft state or revision", async () => {
  setup();
  const row = {id:version,destinationDefinitionId:destinationId,destinationVersionId:version,mode:"Assistant",when:"Cuando pide factura",isActive:true,conditions:[],mappings:[]};
  server.use(http.get("/api/forms/definitions/:id/suggestions",()=>HttpResponse.json({...current(),id:version,sourceVersionId:version,revision:3,suggestions:[row],createdAtUtc:"2026-10-17T12:00:00Z"})));
  renderWithProviders(<FormSuggestionsSection {...props()}/>);
  const save = await screen.findByRole("button",{name:"Guardar sugerencias"});
  // Besides the title, the band has only its (i), whose help is hidden until it is asked for, and the two actions.
  const band = bandOf("Qué sugerir después");
  expect(within(band).getAllByRole("button").map(button=>button.getAttribute("aria-label")??button.textContent)).toEqual(["Más información sobre Qué sugerir después","Historial","Agregar sugerencia","Guardar sugerencias"]);
  const visible=()=>band.textContent!.replace(suggestionsHelp,"").replace("Todavía no hay revisiones.","");
  expect(visible()).toBe("Qué sugerir despuésHistorialAgregar sugerenciaGuardar sugerencias");
  expect(save).toBeDisabled();
  expect(save).not.toHaveAccessibleDescription();
  await userEvent.click(screen.getByRole("button",{name:"Editar sugerencia 1"}));
  await userEvent.type(screen.getByRole("textbox",{name:"Cuándo sugerirlo"})," propio");
  expect(visible()).toBe("Qué sugerir despuésHistorialAgregar sugerenciaGuardar sugerencias");
  expect(save).toBeEnabled();
  expect(screen.queryByText("Cambios sin guardar")).not.toBeInTheDocument();
  expect(screen.queryByText(/revisión 3/i)).not.toBeInTheDocument();
  // How the data are joined is the (i) next to «Datos que pasan», not a note under the title (2026-10-31).
  const mappingHelp = "Solo se unen preguntas del mismo tipo. El resto lo completa la persona; siempre revisa los datos antes de confirmar.";
  expect(screen.queryByText(mappingHelp,{ignore:"script, style, [hidden]"})).not.toBeInTheDocument();
  expect(screen.getByRole("button",{name:"Más información sobre Datos que pasan"})).toHaveAccessibleDescription(mappingHelp);
  expect(screen.getByRole("button",{name:"Agregar dato"})).toBeInTheDocument();
});
it("marks a new suggestion without destination only after trying to save", async () => {
  setup();
  const writes = vi.fn();
  server.use(http.post("/api/forms/definitions/:id/suggestions",()=>{writes();return HttpResponse.json(current());}));
  renderWithProviders(<FormSuggestionsSection {...props()}/>);
  await userEvent.click(await screen.findByRole("button",{name:"Agregar sugerencia"}));
  const region = within(screen.getByRole("region",{name:"Sugerencia 1"}));
  expect(region.getByRole("button",{name:/^Formulario a sugerir /})).not.toHaveAttribute("aria-invalid");
  // Only the hidden reason of the disabled «Agregar dato» says it: no error is shown before trying.
  expect(region.queryByText("Elegí un formulario publicado disponible.",{ignore:"script, style, [hidden]"})).not.toBeInTheDocument();
  expect(region.queryByText("Completá este dato.")).not.toBeInTheDocument();
  // Without a destination yet, its title is neutral, open and summed up: it is not an unavailable form.
  expect(region.queryByText(/Formulario publicado no disponible/)).not.toBeInTheDocument();
  expect(region.getByText("Sugerencia 1")).toBeVisible();
  await userEvent.click(region.getByRole("button",{name:"Listo"}));
  expect(region.queryByText(/Formulario publicado no disponible/)).not.toBeInTheDocument();
  expect(region.getByText(/^Sugerencia 1/)).toBeVisible();
  const save = screen.getByRole("button",{name:"Guardar sugerencias"});
  expect(save).toBeEnabled();
  await userEvent.click(save);
  expect(screen.getByRole("button",{name:"Editar sugerencia 1"})).toHaveAttribute("aria-expanded","true");
  const target = region.getByRole("button",{name:/^Formulario a sugerir /});
  expect(target).toHaveAttribute("aria-invalid","true");
  expect(target).toHaveAccessibleDescription("Elegí un formulario publicado disponible.");
  await waitFor(()=>expect(target).toHaveFocus());
  const when = region.getByRole("textbox",{name:"Cuándo sugerirlo"});
  // Its help is the (i) next to the label, read before the error.
  expect(when).toHaveAccessibleDescription("Es lo que lee el asistente para decidirlo. Escribilo como se lo explicarías a un compañero. Completá este dato.");
  await pick(target,"Facturar entrega");
  expect(target).not.toHaveAttribute("aria-invalid");
  await userEvent.type(when,"Cuando pide factura");
  expect(when).not.toHaveAttribute("aria-invalid");
  expect(region.queryByText("Completá este dato.")).not.toBeInTheDocument();
  expect(save).toBeEnabled();
  expect(writes).not.toHaveBeenCalled();
});
it("does not mark a new mapping before trying to save and then marks its destination question live", async () => {
  setup();
  const writes = vi.fn();
  server.use(http.post("/api/forms/definitions/:id/suggestions",()=>{writes();return HttpResponse.json(current());}));
  renderWithProviders(<FormSuggestionsSection {...props()}/>);
  await add();
  await userEvent.click(screen.getByRole("button",{name:"Agregar dato"}));
  const target = screen.getByRole("button",{name:/^Pregunta de destino 1 /});
  expect(target).not.toHaveAttribute("aria-invalid");
  expect(screen.queryByText("Elegí preguntas del mismo tipo.")).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button",{name:"Guardar sugerencias"}));
  expect(target).toHaveAttribute("aria-invalid","true");
  expect(target).toHaveAccessibleDescription("Elegí preguntas del mismo tipo.");
  await waitFor(()=>expect(target).toHaveFocus());
  await pick(target,"Entrega asociada");
  expect(target).not.toHaveAttribute("aria-invalid");
  expect(writes).not.toHaveBeenCalled();
});
it("puts a conflict in its own titled surface with reread and the choices at the right of its header", async () => {
  setup();
  let revision = 0;
  server.use(http.get("/api/forms/definitions/:id/suggestions",()=>HttpResponse.json({...current(),revision,id:revision?version:null})),
    http.post("/api/forms/definitions/:id/suggestions",()=>{revision=2;return HttpResponse.json({code:"Forms.Suggestion.RevisionConflict"},{status:409});}));
  renderWithProviders(<FormSuggestionsSection {...props()}/>);
  await add();
  await userEvent.click(screen.getByRole("button",{name:"Guardar sugerencias"}));
  const review = await screen.findByRole("region",{name:"Revisión de las sugerencias"});
  const band = within(review).getByRole("heading",{name:"Revisión de las sugerencias"}).parentElement!;
  expect(within(band).getAllByRole("button").map(button=>button.textContent)).toEqual(["Releer sugerencias"]);
  expect(within(review).getByRole("alert")).toHaveTextContent("Las sugerencias cambiaron. Releelas y elegí qué conservar.");
  await userEvent.click(within(band).getByRole("button",{name:"Releer sugerencias"}));
  await waitFor(()=>expect(within(band).getAllByRole("button").map(button=>button.textContent)).toEqual(["Releer sugerencias","Usar la revisión actual","Conservar mis cambios"]));
  const header = bandOf("Qué sugerir después");
  expect(within(header).getAllByRole("button").map(button=>button.getAttribute("aria-label")??button.textContent)).toEqual(["Más información sobre Qué sugerir después","Historial","Agregar sugerencia","Guardar sugerencias"]);
  await userEvent.click(within(band).getByRole("button",{name:"Conservar mis cambios"}));
  expect(screen.queryByRole("region",{name:"Revisión de las sugerencias"})).not.toBeInTheDocument();
  expect(screen.getByRole("textbox",{name:"Cuándo sugerirlo"})).toHaveValue("Cuando pide factura");
});
// What each unavailable target says: its badge and, as the reason of Save, what to do (SA4-A adds the one that moved to the app).
const unavailableTexts = {
 Deactivated: { badge: "Dado de baja", hint: "Este formulario está dado de baja. Quitá la sugerencia para guardar." },
 Deleted: { badge: "Eliminado", hint: "Este formulario fue eliminado. Quitá la sugerencia para guardar." },
 AppOnly: { badge: "Sólo en la app", hint: "Este formulario se completa sólo en la app y WhatsApp no lo sugiere. Quitá la sugerencia para guardar." },
} as const;
it.each(["Deactivated", "Deleted", "AppOnly"] as const)("keeps a %s target named and removable only, blocking save until it is removed and restoring focus", async state => {
 setup();
 const otherId = "0199a0c0-0000-7000-8000-000000000021";
 const row = {id:version,destinationDefinitionId:destinationId,destinationVersionId:version,mode:"Assistant",when:"Cuando pide factura",isActive:true,conditions:[],mappings:[]};
 server.use(
  http.get("/api/forms/definitions/:id/suggestions",()=>HttpResponse.json({...current(),id:version,sourceVersionId:version,revision:1,suggestions:[row,{...row,id:otherId}],createdAtUtc:"2026-10-17T12:00:00Z"})),
  http.get("/api/forms/definitions/:id/suggestions/options",()=>HttpResponse.json({source,destinations:[],unavailableDestinations:[{definitionId:destinationId,name:{es:"Facturar entrega",en:"Invoice delivery"},state}],conditionChoices:{}}))
 );
 renderWithProviders(<FormSuggestionsSection {...props()}/>);
 const first=within(await screen.findByRole("region",{name:"Sugerencia 1"}));
 expect(first.getByText("Facturar entrega")).toBeVisible();
 expect(first.getByText(unavailableTexts[state].badge)).toBeVisible();
 expect(first.queryByRole("alert")).not.toBeInTheDocument();
 expect(first.queryByRole("button",{name:/Editar/})).not.toBeInTheDocument();
 expect(first.getAllByRole("button")).toHaveLength(1);
 expect(screen.getByRole("button",{name:"Guardar sugerencias"})).toHaveAttribute("aria-disabled", "true");
 expect(screen.getByRole("button",{name:"Guardar sugerencias"})).toHaveAccessibleDescription(unavailableTexts[state].hint);
 await userEvent.click(first.getByRole("button",{name:"Quitar sugerencia 1"}));
 await waitFor(()=>expect(screen.getByRole("button",{name:"Quitar sugerencia 1"})).toHaveFocus());
 expect(screen.getByRole("button",{name:"Guardar sugerencias"})).toHaveAttribute("aria-disabled", "true");
 await userEvent.click(screen.getByRole("button",{name:"Quitar sugerencia 1"}));
 await waitFor(()=>expect(screen.getByRole("button",{name:"Agregar sugerencia"})).toHaveFocus());
 expect(screen.getByRole("button",{name:"Guardar sugerencias"})).toBeEnabled();
 await userEvent.click(screen.getByRole("button",{name:"Agregar sugerencia"}));
 expect(within(await openList(/^Formulario a sugerir /)).queryByRole("option",{name:"Facturar entrega"})).not.toBeInTheDocument();
 await userEvent.keyboard("{Escape}");
});


it("clears a condition value after changing its question and focuses the surviving condition when removed", async () => {
  setup(); const textId = crypto.randomUUID();
  server.use(http.get("/api/forms/definitions/:id/suggestions/options", () => HttpResponse.json({ source: { ...source, questions: [...source.questions, question(textId, "Notas")] }, destinations: [destination], unavailableDestinations: [], conditionChoices: {} })));
  renderWithProviders(<FormSuggestionsSection {...props()}/>); await add();
  await userEvent.click(screen.getByRole("button", { name: "Agregar condición" }));
  await pick(/^Condición /, "Es mayor o igual a");
  await userEvent.type(screen.getByRole("textbox", { name: "Valor" }), "12");
  await pick(/^Pregunta (?!de destino)/, "Notas");
  expect(screen.getByRole("button", { name: "Condición Tiene respuesta" })).toBeInTheDocument();
  expect(screen.queryByRole("textbox", { name: "Valor" })).not.toBeInTheDocument();
  await pick(/^Condición /, "Contiene");
  expect(screen.getByRole("textbox", { name: "Valor" })).toHaveValue("");
  await userEvent.click(screen.getByRole("button", { name: "Agregar condición" }));
  await userEvent.click(screen.getByRole("button", { name: "Quitar condición 1" }));
  await waitFor(() => expect(screen.getByRole("button", { name: /^Pregunta (?!de destino)/ })).toHaveFocus());
  await userEvent.click(screen.getByRole("button", { name: "Quitar condición 1" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Agregar condición" })).toHaveFocus());
});


it("omits multiple-choice questions from both mapping selectors while retaining valid record-number mapping", async () => {
  setup();
  const sourceMultiId = "0199a0c0-0000-7000-8000-000000000070";
  const targetMultiId = "0199a0c0-0000-7000-8000-000000000071";
  const multiple = (fieldId: string, label: string) => ({ ...question(fieldId, label, "multiChoice"), source: { catalog: id },
    selection: { minSelected: 0, maxSelected: 3 }, options: null });
  server.use(http.get("/api/forms/definitions/:id/suggestions/options", () => HttpResponse.json({
    source: { ...source, questions: [...source.questions, multiple(sourceMultiId, "Fallas de origen")] },
    destinations: [{ ...destination, questions: [...destination.questions, multiple(targetMultiId, "Fallas de destino")] }],
    unavailableDestinations: [], conditionChoices: {},
  })));
  renderWithProviders(<FormSuggestionsSection {...props()}/>); await add();
  await userEvent.click(screen.getByRole("button", { name: "Agregar dato" }));
  const origin = await openList(/^Dato de origen 1 /);
  expect(within(origin).queryByRole("option", { name: "Fallas de origen" })).not.toBeInTheDocument();
  await userEvent.click(within(origin).getByRole("option", { name: /· Número de la respuesta$/ }));
  const target = await openList(/^Pregunta de destino 1 /);
  expect(within(target).queryByRole("option", { name: "Fallas de destino" })).not.toBeInTheDocument();
  expect(within(target).getByRole("option", { name: "Entrega asociada" })).toBeInTheDocument();
  await userEvent.keyboard("{Escape}");
});
// A limit or a missing destination is the reason of the disabled add button: tooltip and accessible description.
it("explains why a suggestion without destination cannot take data", async () => {
  setup();
  renderWithProviders(<FormSuggestionsSection {...props()}/>);
  await userEvent.click(await screen.findByRole("button",{name:"Agregar sugerencia"}));
  const addMapping = screen.getByRole("button",{name:"Agregar dato"});
  expect(addMapping).toHaveAttribute("aria-disabled", "true");
  expect(addMapping).toHaveAccessibleDescription("Elegí un formulario publicado disponible.");
  await userEvent.hover(addMapping);
  expect(await screen.findByRole("tooltip")).toHaveTextContent("Elegí un formulario publicado disponible.");
  await pick(/^Formulario a sugerir /,"Facturar entrega");
  expect(screen.getByRole("button",{name:"Agregar dato"})).toBeEnabled();
  expect(screen.getByRole("button",{name:"Agregar dato"})).not.toHaveAccessibleDescription();
});
it("explains the limits of suggestions and of data in a suggestion", async () => {
  setup();
  const row = (mappings: number) => ({id:crypto.randomUUID(),destinationDefinitionId:destinationId,destinationVersionId:version,mode:"Assistant",when:"Cuando pide factura",isActive:true,conditions:[],mappings:Array.from({length:mappings},()=>({source:{kind:"RecordNumber",fieldId:null},destinationFieldId:targetId}))});
  server.use(http.get("/api/forms/definitions/:id/suggestions",()=>HttpResponse.json({...current(),id:version,sourceVersionId:version,revision:1,suggestions:[row(40),...Array.from({length:19},()=>row(0))],createdAtUtc:"2026-10-17T12:00:00Z"})));
  renderWithProviders(<FormSuggestionsSection {...props()}/>);
  const addSuggestion = await screen.findByRole("button",{name:"Agregar sugerencia"});
  expect(addSuggestion).toHaveAttribute("aria-disabled", "true");
  expect(addSuggestion).toHaveAccessibleDescription("Se alcanzó el límite.");
  await userEvent.click(screen.getByRole("button",{name:"Editar sugerencia 1"}));
  const addMapping = screen.getByRole("button",{name:"Agregar dato"});
  expect(addMapping).toHaveAttribute("aria-disabled", "true");
  expect(addMapping).toHaveAccessibleDescription("Se alcanzó el límite.");
});

// Each control has its own sign (2026-10-31): rereading and opening a revision say so on themselves, and Save says it saves
// only while it saves.
it("rereads with its own sign without making Save say it saves",async()=>{
  setup();let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});let reads=0;
  server.use(http.get("/api/forms/definitions/:id/suggestions",async()=>{reads++;if(reads>1)await gate;return HttpResponse.json({...current(),revision:reads>1?2:0,id:reads>1?version:null});}),
    http.post("/api/forms/definitions/:id/suggestions",()=>HttpResponse.json({code:"Forms.Suggestion.RevisionConflict"},{status:409})));
  renderWithProviders(<FormSuggestionsSection {...props()}/>);
  await add();
  await userEvent.click(screen.getByRole("button",{name:"Guardar sugerencias"}));
  await userEvent.click(await screen.findByRole("button",{name:"Releer sugerencias"}));
  const rereading=await screen.findByRole("button",{name:"Releyendo…"});
  expect(rereading).toHaveAttribute("aria-busy","true");
  expect(screen.getByRole("button",{name:"Guardar sugerencias"})).not.toHaveAttribute("aria-busy");
  expect(screen.queryByRole("button",{name:"Guardando sugerencias…"})).not.toBeInTheDocument();
  await act(async()=>release());
  expect(await screen.findByRole("button",{name:"Usar la revisión actual"})).toBeInTheDocument();
});

it("opens a revision with its own sign and without a description",async()=>{
  setup();serveSavedSuggestions();let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
  server.use(http.get("/api/forms/definitions/:id/suggestions/revisions",()=>HttpResponse.json({items:[{id:version,revision:1,createdAtUtc:"2026-10-17T12:00:00Z",author:null,changes:{addedSuggestions:1,updatedSuggestions:0,removedSuggestions:0,orderChanged:false}}],page:1,pageSize:10,totalCount:1,totalPages:1,hasPrevious:false,hasNext:false})),
    http.get("/api/forms/definitions/:id/suggestions/revisions/:revision",async()=>{await gate;return HttpResponse.json({...current(),id:version,sourceVersionId:version,revision:1,createdAtUtc:"2026-10-17T12:00:00Z"});}));
  renderWithProviders(<FormSuggestionsSection {...props()}/>);
  const history=await screen.findByRole("button",{name:"Historial"});
  await waitFor(()=>expect(history).toBeEnabled());
  await userEvent.click(history);
  const panel=await screen.findByRole("dialog",{name:"Historial de sugerencias"});
  expect(panel).not.toHaveAccessibleDescription();
  expect(screen.queryByText("Cada guardado conserva una copia. Ver una revisión no cambia el borrador.")).not.toBeInTheDocument();
  const trigger=await within(panel).findByRole("button",{name:"Revisión 1"});
  await userEvent.click(trigger);
  await waitFor(()=>expect(trigger).toHaveAttribute("aria-busy","true"));
  expect(screen.getByRole("button",{name:"Guardar sugerencias",hidden:true})).not.toHaveAttribute("aria-busy");
  await act(async()=>release());
  expect(await within(panel).findByRole("heading",{name:"Revisión 1"})).toBeVisible();
});

// No notes in a suggestion (2026-10-31): what it does is the (i) of the title, how it is offered and when to suggest it are
// (i)s, the conditions say «la sugerencia», and an empty history says only that.
it("explains a suggestion in its (i) instead of notes",async()=>{
  setup();
  renderWithProviders(<FormSuggestionsSection {...props()}/>);
  await userEvent.click(await screen.findByRole("button",{name:"Agregar sugerencia"}));
  const hidden={ignore:"script, style, [hidden]"};
  expect(screen.queryByText(suggestionsHelp,hidden)).not.toBeInTheDocument();
  expect(screen.getByRole("button",{name:"Más información sobre Qué sugerir después"})).toHaveAccessibleDescription(suggestionsHelp);
  expect(screen.queryByText("Solo aparecen formularios publicados.")).not.toBeInTheDocument();
  expect(screen.getByRole("button",{name:/^Formulario a sugerir /})).not.toHaveAccessibleDescription();
  expect(screen.getByRole("button",{name:"Más información sobre Cómo se ofrece"})).toHaveAccessibleDescription("La IA decide: lo ofrece si encaja con el cuándo o si la persona lo pide. Preguntar siempre: lo ofrece después de cada respuesta, sin IA. Se puede limitar con «Si (opcional)».");
  // «Cómo se ofrece» is the only piece to choose (2026-11-22): its (i) describes the button, and its options say only their names.
  expect(screen.getByRole("button",{name:"Cómo se ofrece La IA decide"})).toHaveAccessibleDescription(/^La IA decide: lo ofrece si encaja/);
  const modes=await openList("Cómo se ofrece La IA decide");
  expect(within(modes).getAllByRole("option").map(option=>option.textContent)).toEqual(["La IA decide","Preguntar siempre"]);
  for(const option of within(modes).getAllByRole("option"))expect(option).not.toHaveAccessibleDescription();
  await userEvent.keyboard("{Escape}");
  expect(screen.getByRole("textbox",{name:"Cuándo sugerirlo"})).toHaveAccessibleDescription("Es lo que lee el asistente para decidirlo. Escribilo como se lo explicarías a un compañero.");
  expect(screen.getByRole("button",{name:"Más información sobre Si (opcional)"})).toHaveAccessibleDescription("Sin condición, la sugerencia corre siempre. Las condiciones usan las preguntas del formulario.");
  expect(screen.queryByText(/la regla corre siempre/)).not.toBeInTheDocument();
  const history=screen.getByRole("button",{name:"Historial"});
  await waitFor(()=>expect(history).toHaveAttribute("aria-disabled", "true"));
  expect(history).toHaveAccessibleDescription("Todavía no hay revisiones.");
  expect(screen.queryByText("Todavía no hay revisiones.",hidden)).not.toBeInTheDocument();
});

// Board LR1-A: a saved suggestion reads in steps, like a rule: the form it offers with how, when the AI offers it, if (the
// same words as the rules) and the data that pass as tags, without «Label: value» loose in a line.
it("reads a saved suggestion in steps: the form and how, when, if and the data that pass", async () => {
  setup();
  const row = { id: version, destinationDefinitionId: destinationId, destinationVersionId: version, mode: "Assistant", when: "Cuando pide factura", isActive: true,
    conditions: [{ fieldId, operator: "gte", values: ["50"] }],
    mappings: [{ source: { kind: "Field", fieldId }, destinationFieldId: targetId }, { source: { kind: "RecordNumber", fieldId: null }, destinationFieldId: targetId }] };
  server.use(http.get("/api/forms/definitions/:id/suggestions", () => HttpResponse.json({ ...current(), id: version, sourceVersionId: version, revision: 1, suggestions: [row], createdAtUtc: "2026-10-17T12:00:00Z" })));
  renderWithProviders(<FormSuggestionsSection {...props()}/>);
  const suggestion = await screen.findByRole("region", { name: "Sugerencia 1" });
  expect(suggestion).not.toHaveTextContent(":");
  const steps = [...suggestion.querySelectorAll<HTMLElement>("ol > li")];
  expect(steps).toHaveLength(4);
  expect(suggestion.querySelectorAll("[data-step-icon]")).toHaveLength(4);
  expect(steps[0]).toHaveTextContent(/^Facturar entrega\s*La IA decide$/);
  expect(steps[1]).toHaveTextContent(/^Cuando pide factura$/);
  expect(steps[2]).toHaveTextContent(/^Si Bultos desde 50$/);
  expect(steps[3]).toHaveTextContent(/^Datos que pasan\s*Bultos\s*Número de la respuesta$/);
  expect(within(steps[3]).getByText("Bultos")).not.toHaveTextContent("Número");
});

it("offers a question of the block in a condition with «Algún ítem con» and only the operators with a value",async()=>{
  setup();
  const groupId="0199a0c0-0000-7000-8000-000000000070",quantityId="0199a0c0-0000-7000-8000-000000000080";
  const withBlock={...source,questions:[...source.questions,{...question(groupId,"Artículos","group"),rows:{minRows:0,maxRows:10}},{...question(quantityId,"Cantidad","decimal"),repeated:true}]};
  server.use(http.get("/api/forms/definitions/:id/suggestions/options",()=>HttpResponse.json({source:withBlock,destinations:[destination],unavailableDestinations:[],conditionChoices:{}})));
  renderWithProviders(<FormSuggestionsSection {...props()}/>);
  await add();
  await userEvent.click(screen.getByRole("button",{name:"Agregar condición"}));
  const questions=await openList(/^Pregunta (?!de destino)/);
  expect(within(questions).getAllByRole("option").map(option=>option.textContent)).toEqual(["Bultos","Artículos › Cantidad"]);
  await userEvent.click(within(questions).getByRole("option",{name:"Artículos › Cantidad"}));
  expect(screen.getByText("Algún ítem con")).toBeVisible();
  expect(within(await openList(/^Condición /)).getAllByRole("option").map(option=>option.textContent)).toEqual(["Es igual a","Es mayor o igual a","Es menor o igual a"]);
  await userEvent.keyboard("{Escape}");
});

// The Picker opens with the keyboard, like the other Radix lists in the tests; its button says the label and the chosen one.
async function openList(trigger: string | RegExp | HTMLElement) {
  const button = trigger instanceof HTMLElement ? trigger : screen.getByRole("button", { name: trigger });
  await act(async () => { button.focus(); });
  await userEvent.keyboard("{Enter}");
  return screen.findByRole("listbox");
}
async function pick(trigger: string | RegExp | HTMLElement, option: string | RegExp) {
  await userEvent.click(within(await openList(trigger)).getByRole("option", { name: option }));
}
