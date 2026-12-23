import i18n from "@/shared/i18n";
import {act,fireEvent,screen,waitFor,within} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {http,HttpResponse} from "msw";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {currentUserQueryKey} from "@/auth/useCurrentUser";
import {queryClient} from "@/shared/api/queryClient";
import {renderRouteWithProviders} from "@/test/utils/renderWithProviders";
import {cellUnder} from "@/test/utils/tableCells";
import {formatDateTimeInZone} from "@/shared/lib/dateTime";
import {server} from "@/test/mocks/server";
import {createFormFixtureStore} from "@/test/visual/formFixtures";
import {notify} from "@/shared/ui/notifications";
vi.mock("react-oidc-context",async()=>({...await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context"),useAuth:()=>({isAuthenticated:true,isLoading:false,user:{access_token:"test"}})}));
vi.mock("@/shared/ui/notifications",async()=>({...await vi.importActual<typeof import("@/shared/ui/notifications")>("@/shared/ui/notifications"),notify:vi.fn()}));
const id="11111111-1111-4111-8111-111111111111";
// The state of the requests is the button of the bar of the only piece to choose (2026-11-22): «Estado del pedido» and the chosen
// one, and its list without counts. With the keyboard, for the known mismatch of userEvent with the `pointerdown` of Radix.
async function openStates(current="Pendientes"){const trigger=await screen.findByRole("button",{name:"Estado del pedido "+current});await act(async()=>{trigger.focus();});await userEvent.keyboard("{Enter}");return screen.findByRole("listbox",{name:"Estado del pedido"});}
async function chooseState(option:string,current?:string){await userEvent.click(within(await openStates(current)).getByRole("option",{name:option}));}
const topic={id,revision:2,name:"Reclamos de clientes",description:"Dejar asentado qué pasó y qué pide.",originalCulture:"es",requestCount:5,personCount:3,lastRequestedAtUtc:"2026-10-17T12:00:00Z",state:"Pending",discardedBy:null,discardedAtUtc:null,reviewedBy:null,reviewedAtUtc:null};
const page=(items:unknown[]=[topic],extra:Record<string,unknown>={})=>({items,page:1,pageSize:20,totalCount:items.length,totalRequests:5,stateCounts:{pending:1,discarded:0},totalPages:items.length?1:0,hasPrevious:false,hasNext:false,...extra});
function setup(permissions=["formtemplates.manage"],culture: "es"|"en" = "es"){
 const store=createFormFixtureStore(culture,"");
 server.use(http.all("/api/forms/definitions*",({request})=>store.handle(request)),http.get("/api/forms/missing-requests",()=>HttpResponse.json(page())),http.get("/api/me",()=>HttpResponse.json({id:"actor",displayName:"Ana",email:"ana@example.com",emailConfirmed:true,phoneNumber:null,formattedPhoneNumber:null,maskedPhoneNumber:null,phoneNumberConfirmed:false,hasGoogleLogin:false,culture,timeZoneId:"America/Argentina/Buenos_Aires",lastLoginAtUtc:null,roles:[],permissions})));
 return store;
}
beforeEach(()=>{queryClient.clear();vi.mocked(notify).mockClear();});
afterEach(()=>{vi.useRealTimers();});
it("reads and discards aggregate requests with Manage only, while Create still requires template Read",async()=>{
 setup();let body:unknown;
 server.use(http.post("/api/forms/missing-requests/:id/discard",async({request})=>{body=await request.json();return HttpResponse.json({...topic,revision:3,state:"Discarded",discardedBy:{userId:id,displayName:"Ana"},discardedAtUtc:"2026-10-17T13:00:00Z"});}));
 renderRouteWithProviders("/formularios/faltantes");
 await screen.findByText(topic.name);expect(screen.getByText(topic.description)).toBeInTheDocument();expect(screen.queryByRole("link",{name:/Crear formulario/})).not.toBeInTheDocument();
 await userEvent.click(screen.getByRole("button",{name:"Descartar Reclamos de clientes"}));
 const dialog=await screen.findByRole("dialog",{name:"Descartar pedido"});await userEvent.click(within(dialog).getByRole("button",{name:"Descartar"}));
 await waitFor(()=>expect(body).toEqual({expectedRevision:2}));expect(vi.mocked(notify).mock.calls.filter(([notice])=>notice.kind==="success")).toHaveLength(1);
});
it("puts the actions of a topic as icons, and marking it reviewed swaps its drawing for the ring while it works",async()=>{
 setup(["formtemplates.manage","formtemplates.read"]);let answer:(()=>void)|undefined;
 server.use(http.post("/api/forms/missing-requests/:id/review",()=>new Promise<Response>(resolve=>{answer=()=>resolve(HttpResponse.json({...topic,revision:3}));})));
 renderRouteWithProviders("/formularios/faltantes");await screen.findByText(topic.name);
 const table=screen.getByRole("table");const actions=cellUnder(table,within(table).getAllByRole("row")[1],"Acciones");
 // A table row carries no text buttons: each action is an icon with its name in the tooltip; going elsewhere stays a link.
 expect(actions).toHaveTextContent(/^$/);
 expect(within(actions).getByRole("link",{name:"Crear formulario Reclamos de clientes"})).toHaveAttribute("href","/formularios/nuevo");
 const review=within(actions).getByRole("button",{name:"Marcar como revisado Reclamos de clientes"});
 await userEvent.hover(review);expect(await screen.findByRole("tooltip")).toHaveTextContent("Marcar como revisado");
 await userEvent.click(review);
 await waitFor(()=>expect(review).toHaveAttribute("aria-busy","true"));
 expect(within(actions).getByRole("button",{name:"Descartar Reclamos de clientes"})).toBeDisabled();
 answer?.();
 await waitFor(()=>expect(review).not.toHaveAttribute("aria-busy"));
});
it("marks an unreviewed topic as reviewed with the expected revision, and a reviewed one has neither the badge nor the action",async()=>{
 setup();let body:unknown;const reviewed={...topic,id:"22222222-2222-4222-8222-222222222222",name:"Pedidos de compra",reviewedBy:{userId:id,displayName:"Ana"},reviewedAtUtc:"2026-10-17T13:00:00Z"};
 server.use(http.get("/api/forms/missing-requests",()=>HttpResponse.json(page([topic,reviewed]))),http.post("/api/forms/missing-requests/:id/review",async({request})=>{body=await request.json();return HttpResponse.json({...topic,revision:3,reviewedBy:{userId:id,displayName:"Ana"},reviewedAtUtc:"2026-10-17T13:00:00Z"});}));
 renderRouteWithProviders("/formularios/faltantes");await screen.findByText(topic.name);
 expect(screen.getAllByText("Sin revisar")).toHaveLength(1);expect(screen.getAllByRole("button",{name:/^Marcar como revisado /})).toHaveLength(1);expect(screen.getByRole("button",{name:"Descartar Pedidos de compra"})).toBeInTheDocument();
 await userEvent.click(screen.getByRole("button",{name:"Marcar como revisado Reclamos de clientes"}));
 await waitFor(()=>expect(body).toEqual({expectedRevision:2}));expect(vi.mocked(notify).mock.calls.filter(([notice])=>notice.kind==="success")).toHaveLength(1);
});
it("rereads the list on a review conflict and never repeats the POST automatically",async()=>{
 setup();let reads=0;let posts=0;
 server.use(http.get("/api/forms/missing-requests",()=>{reads++;return HttpResponse.json(page([{...topic,revision:reads+1}]));}),http.post("/api/forms/missing-requests/:id/review",()=>{posts++;return HttpResponse.json({code:"Forms.MissingRequest.RevisionConflict",detail:"El pedido cambió."},{status:409});}));
 renderRouteWithProviders("/formularios/faltantes");await screen.findByText(topic.name);await userEvent.click(screen.getByRole("button",{name:"Marcar como revisado Reclamos de clientes"}));
 await waitFor(()=>expect(reads).toBe(2));expect(posts).toBe(1);expect(vi.mocked(notify).mock.calls.filter(([notice])=>notice.kind==="warning")).toHaveLength(1);
});
it("keeps search/state on discard conflict, refreshes the server revision and never repeats POST automatically",async()=>{
 setup();let reads=0;let posts=0;const params:URLSearchParams[]=[];
 server.use(http.get("/api/forms/missing-requests",({request})=>{reads++;params.push(new URL(request.url).searchParams);return HttpResponse.json(page([{...topic,revision:reads+1}]));}),http.post("/api/forms/missing-requests/:id/discard",()=>{posts++;return HttpResponse.json({code:"Forms.MissingRequest.RevisionConflict",detail:"El pedido cambió."},{status:409});}));
 const {router}=renderRouteWithProviders("/formularios/faltantes?search=reclamo&state=Pending&pageSize=10");
 await screen.findByText(topic.name);await userEvent.click(screen.getByRole("button",{name:"Descartar Reclamos de clientes"}));await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button",{name:"Descartar"}));
 await waitFor(()=>expect(reads).toBe(2));expect(posts).toBe(1);expect(router.state.location.search).toContain("search=reclamo");expect(screen.getByRole("searchbox",{name:"Buscar por tema"})).toHaveValue("reclamo");expect(params[0]?.get("pageSize")).toBe("10");
 expect(vi.mocked(notify).mock.calls.filter(([notice])=>notice.kind==="warning")).toHaveLength(1);
});
it("opens a normal new form seeded by the actor-owned original topic name without resolving the topic",async()=>{
 setup(["formtemplates.manage","formtemplates.read"]);let posts=0;server.use(http.post("/api/forms/missing-requests/:id/discard",()=>{posts++;return HttpResponse.error();}));
 const {router}=renderRouteWithProviders("/formularios/faltantes");await screen.findByText(topic.name);
 expect(screen.getByRole("link",{name:"Formularios"})).not.toHaveAttribute("aria-current","page");
 expect(screen.getByRole("link",{name:"Formularios que faltan"})).toHaveAttribute("aria-current","page");
 await userEvent.click(screen.getByRole("link",{name:"Crear formulario Reclamos de clientes"}));
 // The first test that opens the editor pays its lazy load: alone, the name showed up past the 3 s three times in three.
 expect(await screen.findByLabelText("Nombre",{},{timeout:10_000})).toHaveValue(topic.name);expect(router.state.location.pathname).toBe("/formularios/nuevo");expect(router.state.location.search).toBe("");expect(posts).toBe(0);
},20_000);
it("uses the discarded history, without claiming that no one has ever asked for a form",async()=>{
 setup();const queries:URLSearchParams[]=[];
 server.use(http.get("/api/forms/missing-requests",({request})=>{const q=new URL(request.url).searchParams;queries.push(q);return HttpResponse.json(q.get("state")==="Discarded"?page([{...topic,state:"Discarded",discardedBy:{userId:id,displayName:"Ana"},discardedAtUtc:"2026-10-17T13:00:00Z"}],{stateCounts:{pending:0,discarded:1}}):page([],{stateCounts:{pending:0,discarded:1}}));}));
 renderRouteWithProviders("/formularios/faltantes");await screen.findByRole("button",{name:"Estado del pedido Pendientes"});expect(screen.queryByText("Nadie pidió formularios que no existen")).not.toBeInTheDocument();await chooseState("Descartados");
 await screen.findByText(topic.name);
 // Who discarded it and when are a person and a date: each in its column (UD5); the description stays under the topic (A).
 const table=screen.getByRole("table"),row=within(table).getByText(topic.name).closest("tr")!;
 expect(cellUnder(table,row,"Descartó")).toHaveTextContent(/^Ana$/);
 expect(cellUnder(table,row,"Descartado")).toHaveTextContent(new RegExp("^"+formatDateTimeInZone("2026-10-17T13:00:00Z","es","America/Argentina/Buenos_Aires")+"$"));
 expect(cellUnder(table,row,"Tema")).toHaveTextContent(topic.description);
 expect(screen.queryByText(/Descartado por/)).not.toBeInTheDocument();
 expect(queries.at(-1)?.get("state")).toBe("Discarded");expect(screen.queryByRole("button",{name:"Descartar Reclamos de clientes"})).not.toBeInTheDocument();
});
it("withdraws observed private rows and queries immediately after a server 403",async()=>{
 setup();const {router}=renderRouteWithProviders("/formularios/faltantes");await screen.findByText(topic.name);server.use(http.get("/api/forms/missing-requests",()=>HttpResponse.json({code:"Authorization.Forbidden"},{status:403})));
 await act(async()=>{await queryClient.invalidateQueries({queryKey:["form-missing-requests"]});});
 await screen.findByText("No tenés permiso");expect(screen.queryByText(topic.name)).not.toBeInTheDocument();await waitFor(()=>expect(queryClient.getQueryCache().findAll({queryKey:["form-missing-requests"]}).every(q=>q.state.data===undefined)).toBe(true));expect(router.state.location.pathname).toBe("/formularios/faltantes");
});

it("retains local search with one operational notice and explicit recovery on a read failure",async()=>{
 setup();let calls=0;server.use(http.get("/api/forms/missing-requests",()=>{calls++;return calls===1?HttpResponse.json({detail:"No pudimos leer los pedidos ahora."},{status:500}):HttpResponse.json(page());}));
 renderRouteWithProviders("/formularios/faltantes?search=reclamo");
 await screen.findByRole("button",{name:"Reintentar"});expect(screen.getByRole("searchbox",{name:"Buscar por tema"})).toHaveValue("reclamo");expect(screen.queryByText("No pudimos leer los pedidos ahora.")).not.toBeInTheDocument();expect(vi.mocked(notify).mock.calls.filter(([notice])=>notice.kind==="error")).toHaveLength(1);
 await userEvent.click(screen.getByRole("button",{name:"Reintentar"}));await screen.findByText(topic.name);expect(calls).toBe(2);
});
it("honors discard Retry-After and waits for an explicit new confirmation after the deadline",async()=>{
 setup();let calls=0;let now=100;const clock=vi.spyOn(performance,"now").mockImplementation(()=>now);
 server.use(http.post("/api/forms/missing-requests/:id/discard",()=>{calls++;return calls===1?HttpResponse.json({detail:"Esperá para descartar.",retryAfter:2},{status:429}):HttpResponse.json({...topic,revision:3,state:"Discarded",discardedBy:{userId:id,displayName:"Ana"},discardedAtUtc:"2026-10-17T13:00:00Z"});}));
 renderRouteWithProviders("/formularios/faltantes");await screen.findByText(topic.name);await userEvent.click(screen.getByRole("button",{name:"Descartar Reclamos de clientes"}));await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button",{name:"Descartar"}));
 await waitFor(()=>expect(screen.getByRole("button",{name:"Descartar Reclamos de clientes"})).toBeDisabled());
 await act(async()=>{now+=3000;document.dispatchEvent(new Event("visibilitychange"));});await waitFor(()=>expect(screen.getByRole("button",{name:"Descartar Reclamos de clientes"})).toBeEnabled());expect(calls).toBe(1);clock.mockRestore();
});
it("does not apply an old actor's discard result or retain its query data",async()=>{
 setup();let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});let started=false;
 server.use(http.post("/api/forms/missing-requests/:id/discard",async()=>{started=true;await gate;return HttpResponse.json({...topic,revision:3,state:"Discarded",discardedBy:{userId:id,displayName:"Ana"},discardedAtUtc:"2026-10-17T13:00:00Z"});}));
 renderRouteWithProviders("/formularios/faltantes");await screen.findByText(topic.name);await userEvent.click(screen.getByRole("button",{name:"Descartar Reclamos de clientes"}));await userEvent.click(within(await screen.findByRole("dialog")).getByRole("button",{name:"Descartar"}));await waitFor(()=>expect(started).toBe(true));
 await act(async()=>{queryClient.setQueryData(currentUserQueryKey(),(old:Record<string,unknown>|undefined)=>({...old,id:"other",permissions:[]}));});await screen.findByText("No tenés permiso");await act(async()=>release());
 expect(vi.mocked(notify).mock.calls.some(([notice])=>notice.kind==="success")).toBe(false);expect(queryClient.getQueryCache().findAll({queryKey:["form-missing-requests","actor"]})).toHaveLength(0);
});
it("does not replace an already edited new draft with a later navigation seed",async()=>{
 setup(["formtemplates.manage","formtemplates.read"]);
 const {router}=renderRouteWithProviders("/formularios/nuevo",{state:{formSeed:{ownerActorId:"actor",name:"Tema original"}}});
 const name=await screen.findByLabelText("Nombre");await userEvent.type(name," editado");
 await act(async()=>{await router.navigate("/formularios/nuevo",{replace:true,state:{formSeed:{ownerActorId:"actor",name:"Otra semilla"}}});});
 expect(screen.getByLabelText("Nombre")).toHaveValue("Tema original editado");
});

// The form is written in the menu language, which is its original, whatever the topic's language.
it("creates the form for a topic in the other language with its name and prefix in the menu language",async()=>{
 setup(["formtemplates.manage","formtemplates.read"]);
 renderRouteWithProviders("/formularios/nuevo",{state:{formSeed:{ownerActorId:"actor",name:"Customer complaints"}}});
 const name=await screen.findByLabelText("Nombre");expect(name).toHaveValue("Customer complaints");
 await userEvent.click(name);await userEvent.paste(" del local");
 const prefix=screen.getByLabelText("Prefijo de numeración");expect(prefix).not.toHaveAttribute("readonly");expect(prefix).not.toHaveValue("");
 await userEvent.clear(prefix);await userEvent.type(prefix,"REC");expect(prefix).toHaveValue("REC");
});

// The search waits 300 ms and the 429 takes as long as the machine needs: with a busy processor the search went out first, as a
// third request (AB-452). So the clock stops before the typing and moves only by hand until the wait ends. Meanwhile neither
// userEvent nor waitFor can be used: both wait for a timer of their own.
it("recovers a throttled refresh explicitly while retaining the previously loaded rows",async()=>{
 setup();let calls=0;
 server.use(http.get("/api/forms/missing-requests",()=>{calls++;return calls===2?HttpResponse.json({detail:"Esperá para consultar.",retryAfter:2},{status:429}):HttpResponse.json(page());}));
 renderRouteWithProviders("/formularios/faltantes");await screen.findByText(topic.name);
 vi.useFakeTimers({toFake:["setTimeout","clearTimeout","performance"]});
 fireEvent.change(screen.getByRole("searchbox",{name:"Buscar por tema"}),{target:{value:"materiales"}});
 await act(async()=>{await queryClient.invalidateQueries({queryKey:["form-missing-requests"]});});await act(()=>vi.advanceTimersByTimeAsync(0));
 // The wait is the tooltip of Retry once it is off, so the button is read again each time.
 const retry=()=>screen.getByRole("button",{name:"Reintentar"});expect(retry()).toHaveAttribute("aria-disabled", "true");expect(screen.getByText(topic.name)).toBeInTheDocument();
 expect(screen.getByRole("searchbox",{name:"Buscar por tema"})).toBeDisabled();
 expect(screen.getByRole("button",{name:"Estado del pedido Pendientes"})).toBeDisabled();
 expect(screen.getByRole("button",{name:"Último pedido"})).toBeDisabled();
 expect(screen.getByRole("button",{name:"Ordenar por: Último pedido, más reciente primero"})).toBeDisabled();
 expect(screen.getByRole("button",{name:/^Filas por página/})).toBeDisabled();
 await act(()=>vi.advanceTimersByTimeAsync(350));expect(calls).toBe(2);
 await act(()=>vi.advanceTimersByTimeAsync(2000));expect(retry()).toBeEnabled();expect(calls).toBe(2);
 vi.useRealTimers();
 await userEvent.click(retry());await waitFor(()=>expect(calls).toBe(3));
});

it.each([
 ["es",0,0,"0 temas · 0 pedidos"],
 ["es",1,1,"1 tema · 1 pedido"],
 ["es",1,2,"1 tema · 2 pedidos"],
 ["es",2,2,"2 temas · 2 pedidos"],
 ["en",0,0,"0 topics · 0 requests"],
 ["en",1,1,"1 topic · 1 request"],
 ["en",1,2,"1 topic · 2 requests"],
 ["en",2,2,"2 topics · 2 requests"],
] as const)("pluralizes topic and request totals independently in %s for %i topics and %i requests",async(language,topics,requests,expected)=>{
 await i18n.changeLanguage(language);setup(["formtemplates.manage"],language);
 const items=Array.from({length:topics},(_,index)=>({...topic,id:id.slice(0,-1)+(index+1),name:topic.name+" "+index,requestCount:requests/topics,personCount:1}));
 server.use(http.get("/api/forms/missing-requests",()=>HttpResponse.json(page(items,{totalCount:topics,totalRequests:requests,stateCounts:{pending:topics,discarded:0}}))));
 renderRouteWithProviders("/formularios/faltantes");
 expect(await screen.findByText(expected)).toBeInTheDocument();
});

// What the page is goes in the (i) of its title, not in a paragraph under it (2026-10-31).
it("explains the page in the (i) of its title",async()=>{
 setup();renderRouteWithProviders("/formularios/faltantes");await screen.findByText(topic.name);
 const description="Lo que alguien quiso registrar por WhatsApp y no tenía un formulario que pudiera completar. El asistente los agrupa por tema; no se guardan nombres ni mensajes.";
 expect(screen.queryByText(description,{ignore:"script, style, [hidden]"})).not.toBeInTheDocument();
 expect(screen.getByRole("button",{name:"Más información sobre Formularios que faltan"})).toHaveAccessibleDescription(description);
});

it("offers the two states without counts, and choosing the one it has keeps the page",async()=>{
 setup();server.use(http.get("/api/forms/missing-requests",()=>HttpResponse.json(page())));
 const {router}=renderRouteWithProviders("/formularios/faltantes?page=2");await screen.findByText(topic.name);
 const list=await openStates();
 expect(within(list).getAllByRole("option").map(option=>option.textContent)).toEqual(["Pendientes","Descartados"]);
 expect(within(list).getByRole("option",{name:"Pendientes"})).toHaveAttribute("aria-selected","true");
 await userEvent.click(within(list).getByRole("option",{name:"Pendientes"}));
 await waitFor(()=>expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
 expect(screen.getByRole("button",{name:"Estado del pedido Pendientes"})).toHaveFocus();
 expect(new URLSearchParams(router.state.location.search).get("page")).toBe("2");
});

// The list keeps its rows while it reads again (2026-10-31): the table runs its line and dims its rows until they arrive.
it("shows that the list reads again while the state changes",async()=>{
 setup();let reads=0;let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
 server.use(http.get("/api/forms/missing-requests",async()=>{reads++;if(reads>1)await gate;return HttpResponse.json(page());}));
 renderRouteWithProviders("/formularios/faltantes");await screen.findByText(topic.name);
 const container=()=>screen.getByRole("table").closest('[data-slot="table-container"]');
 expect(container()).not.toHaveAttribute("aria-busy");
 await chooseState("Descartados");
 await waitFor(()=>expect(reads).toBe(2));
 expect(container()).toHaveAttribute("aria-busy","true");
 await act(async()=>release());
 await waitFor(()=>expect(container()).not.toHaveAttribute("aria-busy"));
});

// Discarding waits in its confirmation, with «Descartando…», until the topic left the list: the row never stays behind it.
it("keeps the discard confirmation open with «Descartando…» until the list is read again",async()=>{
 setup();let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});let discarded=false;
 server.use(http.get("/api/forms/missing-requests",()=>HttpResponse.json(discarded?page([],{stateCounts:{pending:0,discarded:1}}):page())),
  http.post("/api/forms/missing-requests/:id/discard",async()=>{await gate;discarded=true;return HttpResponse.json({...topic,revision:3,state:"Discarded",discardedBy:{userId:id,displayName:"Ana"},discardedAtUtc:"2026-10-17T13:00:00Z"});}));
 renderRouteWithProviders("/formularios/faltantes");await screen.findByText(topic.name);
 await userEvent.click(screen.getByRole("button",{name:"Descartar Reclamos de clientes"}));
 const dialog=await screen.findByRole("dialog",{name:"Descartar pedido"});
 // One sentence with what is affected, a new request included (lista de chequeo, 2026-11-11).
 expect(dialog).toHaveAccessibleDescription("«Reclamos de clientes» pasa a Descartados hasta que lo vuelvan a pedir.");
 await userEvent.click(within(dialog).getByRole("button",{name:"Descartar"}));
 const working=await within(dialog).findByRole("button",{name:"Descartando…"});
 expect(working).toHaveAttribute("aria-busy","true");
 expect(within(dialog).getByRole("button",{name:"Cancelar"})).toBeDisabled();
 await act(async()=>release());
 await waitFor(()=>expect(screen.queryByRole("dialog",{name:"Descartar pedido"})).not.toBeInTheDocument());
 expect(screen.queryByText(topic.name)).not.toBeInTheDocument();
});

// The wait of a 429 is the reason of the controls it turns off, not a text above the table (2026-10-31).
// Reintentar is searched again on each try: the error shows it first, the wait starts in the next render, and DisabledReason
// then draws another button with the reason. A button kept from the first render never gets it (shard 1/6, 2026-11-26).
it("gives the wait of a 429 as the reason of the disabled controls",async()=>{
 setup();let calls=0;
 server.use(http.get("/api/forms/missing-requests",()=>{calls++;return calls===2?HttpResponse.json({detail:"Esperá para consultar.",retryAfter:30},{status:429}):HttpResponse.json(page());}));
 renderRouteWithProviders("/formularios/faltantes");await screen.findByText(topic.name);
 await act(async()=>{await queryClient.invalidateQueries({queryKey:["form-missing-requests"]});});
 await waitFor(()=>expect(screen.getByRole("button",{name:"Reintentar"})).toHaveAccessibleDescription(/^Esperá \d+ segundos para volver a intentar\.$/));
 expect(screen.getAllByText(/^Esperá \d+ segundos para volver a intentar\.$/).every(node=>node.closest("[hidden]"))).toBe(true);
 expect(screen.getByRole("searchbox",{name:"Buscar por tema"})).toBeDisabled();
 await userEvent.hover(screen.getByRole("table"));
 expect(await screen.findByRole("tooltip")).toHaveTextContent(/^Esperá \d+ segundos para volver a intentar\.$/);
});

// OT1-C (2026-11-22): every column with a datum orders in the server, by its header and by «Ordenar por», with the same `sort`.
const sortHeader=(name:string)=>within(within(screen.getByRole("table")).getByRole("columnheader",{name})).getByRole("button",{name});
function readsOrder(){const asked:URLSearchParams[]=[];server.use(http.get("/api/forms/missing-requests",({request})=>{asked.push(new URL(request.url).searchParams);return HttpResponse.json(page());}));return asked;}
it("orders by a header in its useful direction, back on the first page with the search and the state, and keeps the order in the address",async()=>{
 setup();const asked=readsOrder();
 const {router}=renderRouteWithProviders("/formularios/faltantes?page=2&search=reclamo&state=Discarded");const table=await screen.findByRole("table");
 // Without an order chosen, the usual one is a column: its arrow is seen and the button says it, and the request does not carry it.
 expect(asked.at(-1)?.has("sort")).toBe(false);
 expect(within(table).getByRole("columnheader",{name:"Último pedido"})).toHaveAttribute("aria-sort","descending");
 expect(screen.getByRole("button",{name:"Ordenar por: Último pedido, más reciente primero"})).toBeVisible();
 await userEvent.click(sortHeader("Pedidos"));
 await waitFor(()=>expect(asked.at(-1)?.get("sort")).toBe("-requestCount"));
 expect(asked.at(-1)?.get("page")).toBe("1");expect(asked.at(-1)?.get("search")).toBe("reclamo");expect(asked.at(-1)?.get("state")).toBe("Discarded");
 const params=new URLSearchParams(router.state.location.search);
 expect(params.get("sort")).toBe("-requestCount");expect(params.has("page")).toBe(false);expect(params.get("search")).toBe("reclamo");expect(params.get("state")).toBe("Discarded");
 expect(within(screen.getByRole("table")).getByRole("columnheader",{name:"Pedidos"})).toHaveAttribute("aria-sort","descending");
 expect(within(screen.getByRole("table")).getByRole("columnheader",{name:"Último pedido"})).toHaveAttribute("aria-sort","none");
 await userEvent.click(sortHeader("Pedidos"));
 await waitFor(()=>expect(asked.at(-1)?.get("sort")).toBe("requestCount"));
});
it("orders each column by its server field, and the actions do not order",async()=>{
 setup();const asked=readsOrder();
 renderRouteWithProviders("/formularios/faltantes?state=Discarded");await screen.findByRole("table");
 expect(within(screen.getByRole("columnheader",{name:"Acciones"})).queryByRole("button")).not.toBeInTheDocument();
 // The first touch on «Último pedido» turns the usual order around; each other column starts in the useful direction of its datum.
 for(const [name,sort] of [["Último pedido","lastRequestedAtUtc"],["Tema","name"],["Descartó","discardedBy"],["Descartado","-discardedAtUtc"],["Pedidos","-requestCount"],["Personas","-personCount"]] as const){
  await userEvent.click(sortHeader(name));await waitFor(()=>expect(asked.at(-1)?.get("sort")).toBe(sort));
 }
});
it("changes the order from «Ordenar por», last in the bar, which moves the arrow of the header",async()=>{
 setup();const asked=readsOrder();
 renderRouteWithProviders("/formularios/faltantes?sort=name");await screen.findByRole("table");
 expect(asked.at(-1)?.get("sort")).toBe("name");
 const trigger=screen.getByRole("button",{name:"Ordenar por: Tema, de la A a la Z"});
 expect(within(trigger.closest<HTMLElement>('[data-slot="filter-bar"]')!).getAllByRole("button").at(-1)).toBe(trigger);
 act(()=>trigger.focus());await userEvent.keyboard("{Enter}");
 const columns=within(await screen.findByRole("menu")).getByRole("group",{name:"Columna"});
 expect(within(columns).getAllByRole("menuitemradio").map(item=>item.textContent)).toEqual(["Tema","Pedidos","Personas","Último pedido"]);
 await userEvent.click(within(columns).getByRole("menuitemradio",{name:"Personas"}));
 await waitFor(()=>expect(asked.at(-1)?.get("sort")).toBe("-personCount"));
 await userEvent.click(within(screen.getByRole("menu")).getByRole("menuitemradio",{name:"De menor a mayor"}));
 await waitFor(()=>expect(asked.at(-1)?.get("sort")).toBe("personCount"));
 await userEvent.keyboard("{Escape}");await waitFor(()=>expect(screen.queryByRole("menu")).not.toBeInTheDocument());
 expect(within(screen.getByRole("table")).getByRole("columnheader",{name:"Personas"})).toHaveAttribute("aria-sort","ascending");
 expect(screen.getByRole("button",{name:"Ordenar por: Personas, de menor a mayor"})).toHaveFocus();
});
it("leaves out an order the server does not know",async()=>{
 setup();const asked=readsOrder();
 renderRouteWithProviders("/formularios/faltantes?sort=-secret");await screen.findByRole("table");
 expect(asked.at(-1)?.has("sort")).toBe(false);
 expect(screen.getByRole("button",{name:"Ordenar por: Último pedido, más reciente primero"})).toBeVisible();
});
