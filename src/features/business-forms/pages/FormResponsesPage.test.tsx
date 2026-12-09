import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/shared/api/queryClient";
import { server } from "@/test/mocks/server";
import { currentUser } from "@/test/mocks/handlers";
import { renderRouteWithProviders } from "@/test/utils/renderWithProviders";
import {
  responseDetailFixture,
  responseWorkflowFixture,
  responseFormId,
  responseRecordId,
  responseSheetFixture,
} from "@/test/responseFixtures";
import { notify } from "@/shared/ui/notifications";
import { approvalTaskFixture, approvalTaskId, approveAndConfirm } from "@/test/approvalFixtures";
import { dashboardFixture } from "@/test/dashboardFixtures";
import type { ApprovalPage, ApprovalTask } from "../api/approvals";
import type { FormDashboard } from "../api/dashboard";
import type { ResponseAction, ResponseRecipient, ResponseWorkflow } from "../api/workflow";
vi.mock("react-oidc-context", async () => ({
  ...(await vi.importActual<typeof import("react-oidc-context")>(
    "react-oidc-context",
  )),
  useAuth: () => ({
    isAuthenticated: true,
    isLoading: false,
    user: { access_token: "test" },
  }),
}));
vi.mock("@/shared/ui/notifications", async () => ({
  ...(await vi.importActual<typeof import("@/shared/ui/notifications")>(
    "@/shared/ui/notifications",
  )),
  notify: vi.fn(),
}));
function setup(
  permissions = ["formrecords.read", "formrecords.export", "whatsapp.read"],
) {
  const emptyApprovals: ApprovalPage = { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false };
  server.use(
    http.get("/api/forms/approvals", () => HttpResponse.json(emptyApprovals)),
    http.get("/api/me", () =>
      HttpResponse.json({ ...currentUser, permissions }),
    ),
    http.post("/api/forms/definitions/:id/records/search", () =>
      HttpResponse.json(responseSheetFixture()),
    ),
    http.get("/api/forms/records/:id/workflow", ({ params }) => HttpResponse.json(responseWorkflowFixture(String(params.id)))),
    http.get("/api/forms/records/:id", ({ params }) =>
      HttpResponse.json(responseDetailFixture(String(params.id))),
    ),
    http.post(
      "/api/forms/definitions/:id/records/filter-counts/search",
      async ({ request }) => {
        const body = (await request.json()) as {
          dimension: string;
          fieldId?: string;
        };
        const sheet = responseSheetFixture();
        const field = sheet.columns.find(
          (column) => column.fieldId === body.fieldId,
        );
        const items =
          body.dimension === "version"
            ? sheet.versions.map((version) => ({
                id: version.id,
                label: String(version.number),
                count: 1,
              }))
            : body.dimension === "actor"
              ? [
                  {
                    id: sheet.records.items[0].actor.userId,
                    label: "Ana",
                    count: 2,
                  },
                ]
              : body.dimension === "presence"
                ? ["answered", "unanswered", "notAsked"].map((id, index) => ({
                    id,
                    label: id,
                    count:
                      field?.type === "shortText"
                        ? index === 0
                          ? 0
                          : 1
                        : index === 0
                          ? 2
                          : 0,
                  }))
                : field?.type === "choice"
                  ? field.options.map((option) => ({
                      id: option.id,
                      label: option.label,
                      count: 2,
                    }))
                  : [
                      { id: "true", label: "true", count: 0 },
                      { id: "false", label: "false", count: 2 },
                    ];
        return HttpResponse.json({
          items,
          page: 1,
          pageSize: 20,
          totalCount: items.length,
          totalPages: 1,
          hasPrevious: false,
          hasNext: false,
        });
      },
    ),
  );
}
const recipientUserId = "0199a0c0-0000-7000-8000-000000000092";
function recipientFixture(overrides: Partial<ResponseRecipient> = {}): ResponseRecipient {
  return { user: { userId: recipientUserId, displayName: "Juan" }, channelId: "WhatsApp", state: "Uncertain", reasonCode: null, reason: null, canReview: true, canRetry: false, deliveredAtUtc: null, readAtUtc: null, review: null, ...overrides };
}
function roleWorkflow(runId: string, recipients: readonly ResponseRecipient[], state: ResponseAction["state"] = "Uncertain"): ResponseWorkflow {
  return { ...responseWorkflowFixture(), actions: [{ id: runId, ruleId: runId, kind: "NotifyRole", event: "Received", order: 0, revision: 3, state, reasonCode: null, reason: null, canConsult: state === "Uncertain", canRetry: false, recipients: [...recipients], createdAtUtc: "2026-10-17T12:00:00Z", updatedAtUtc: "2026-10-17T12:00:00Z", completedAtUtc: state === "Completed" ? "2026-10-17T13:00:00Z" : null }] };
}
function setupDetailDecision() {
  setup(["formrecords.read", "formapprovals.decide"]);
  const fixture: { task: ApprovalTask; workflowReads: number; writes: unknown[] } = { task: { ...approvalTaskFixture(), number: "TEST-000002" }, workflowReads: 0, writes: [] as unknown[] };
  const complete = (decision: "Approved" | "Rejected", name = "Luz", reason: string | null = null) => {
    fixture.task = { ...fixture.task, state: decision, revision: 2, canDecide: false, cannotDecideReason: "AlreadyDecided", decidedAtUtc: "2026-10-17T13:00:00Z", decidedBy: { userId: currentUser.id, displayName: name }, reason };
  };
  const workflow = (): ResponseWorkflow => ({ ...responseWorkflowFixture(), recordState: fixture.task.state === "Open" ? "PendingApproval" : fixture.task.state, task: { id: fixture.task.id, roleId: fixture.task.role.id, roleName: fixture.task.role.name, requestedAtUtc: fixture.task.requestedAtUtc, revision: fixture.task.revision, state: fixture.task.state, decidedAtUtc: fixture.task.decidedAtUtc, decidedBy: fixture.task.decidedBy, reason: fixture.task.reason } });
  server.use(http.get("/api/forms/approvals/count", () => HttpResponse.json({ count: 1 })),
    http.get("/api/forms/approvals/" + approvalTaskId, () => HttpResponse.json(fixture.task)),
    http.get("/api/forms/records/:id/workflow", () => { fixture.workflowReads++; return HttpResponse.json(workflow()); }),
    http.post("/api/forms/approvals/:id/decisions", async ({ request }) => {
      const body = await request.json() as { decision: "Approved" | "Rejected"; reason?: string };
      fixture.writes.push(body); complete(body.decision, "Luz", body.reason ?? null);
      const task = fixture.task;
      return HttpResponse.json({ taskId: task.id, recordId: task.recordId, revision: task.revision, state: task.state, decidedAtUtc: task.decidedAtUtc, decidedBy: task.decidedBy, reason: task.reason });
    }));
  return { fixture, complete };
}
function uncertainWorkflow(runId: string): ResponseWorkflow {
  return { ...responseWorkflowFixture(), actions: [{ id: runId, ruleId: runId, kind: "NotifyAuthor", event: "Received", order: 0, revision: 0, state: "Uncertain", reasonCode: null, reason: null, canConsult: true, canRetry: false, recipients: [recipientFixture()], createdAtUtc: "2026-10-17T12:00:00Z", updatedAtUtc: "2026-10-17T12:00:00Z", completedAtUtc: null }] };
}

async function openResponseTab(name: "Respuesta" | "Actividad" | "PDF") {
  const panel = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));
  await userEvent.click(await panel.findByRole("tab", { name }));
  return within(await panel.findByRole("tabpanel", { name }));
}
// Board PL1-A: «Filtros» opens what can be filtered on the left and, on the right, what is chosen in the marked one.
/** A filter of «Filtros» is the only piece to choose (DS1-A): its button says the filter and what is chosen, and its list opens with
 * the keyboard, like the other Radix lists in the tests. */
async function pressFacetTrigger(dialog: HTMLElement, name: string) {
  const trigger = within(dialog).getByRole("button", { name: (accessible, element) => accessible.startsWith(name + " ") && element?.getAttribute("aria-haspopup") === "listbox" });
  await act(async () => { trigger.focus(); });
  await userEvent.keyboard("{Enter}");
}

async function openFacet(dialog: HTMLElement, name: string) {
  await pressFacetTrigger(dialog, name);
  return within(await screen.findByRole("listbox", { name }));
}

async function openFilters(section?: string) {
  await userEvent.click(screen.getByRole("button", { name: /^Filtros/ }));
  const dialog = await screen.findByRole("dialog", { name: "Filtros" });
  if (section) await userEvent.click(within(dialog).getByRole("button", { name: section }));
  return dialog;
}
// The tab already says «Actividad»: its columns go straight in it, without a surface that repeats the title (board TL3-A).
/** The only piece to choose opens with the keyboard, like the other Radix lists in the tests, and a click chooses. */
async function pickOption(trigger: HTMLElement, option: string | RegExp) {
  await act(async () => { trigger.focus(); });
  await userEvent.keyboard("{Enter}");
  await userEvent.click(within(await screen.findByRole("listbox")).getByRole("option", { name: option }));
}

async function openResponseActivity() {
  return openResponseTab("Actividad");
}
/// «¿Salió el envío?» of «Resolver el envío» goes in the only piece to choose (DS1-A, 2026-11-22), opened by keyboard.
const sentChoice = (dialog: ReturnType<typeof within>) => dialog.getByRole("button", { name: /^¿Salió el envío\?/ });
async function chooseSent(dialog: ReturnType<typeof within>, name: "Salió" | "No salió") {
  await act(async () => sentChoice(dialog).focus());
  await userEvent.keyboard("{Enter}");
  await userEvent.click(within(await screen.findByRole("listbox", { name: "¿Salió el envío?" })).getByRole("option", { name }));
}
// Decision 7 (VF2-A): in the quick view each thing that happened is a box, titled with what happened.
const activityRow = (heading: HTMLElement) => heading.closest<HTMLElement>("[data-activity-row]")!;

beforeEach(() => {
  queryClient.clear();
  vi.clearAllMocks();
});
describe("response sheet", () => {
  // SP1-B and SP2 (2026-11-24): a 403 reading a response in the quick view leaves the sheet without permission, with the name of
  // its section in the band and the standard empty state, never the whole screen drawn inside the panel.
  it("leaves the sheet without permission after a 403 of the quick view, with the name of its section", async () => {
    setup();
    server.use(http.get("/api/forms/records/:id", () => HttpResponse.json({ status: 403, title: "Forbidden" }, { status: 403 })));
    const { router } = renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    // The first test of the file pays the lazy screen.
    expect(await screen.findByRole("heading", { level: 1, name: "Formularios" }, { timeout: 15_000 })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "No tenés permiso" })).toBeInTheDocument();
    expect(screen.queryByText(/esta pantalla/)).not.toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
  });
  it.each([
    ["Received", "Recibida", "outline"],
    ["PendingApproval", "Por aprobar", "warning"],
    ["Approved", "Aprobada", "success"],
    ["Rejected", "Rechazada", "danger"],
  ] as const)("shows the semantic response state badge for %s", async (state, label, variant) => {
    setup();
    const payload = responseSheetFixture();
    payload.hasApproval = true;
    payload.records.items = [{ ...payload.records.items[0], state }];
    payload.records.totalCount = 1;
    server.use(http.post("/api/forms/definitions/:id/records/search", () => HttpResponse.json(payload)));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas");
    // The first case pays the lazy load of the page: alone and with a quiet machine it went past the 3 s once in three runs.
    await screen.findByRole("columnheader", { name: "Estado" }, { timeout: 10_000 });
    const cell = within(screen.getByRole("table")).getByRole("cell", { name: label });
    const badge = within(cell).getByText(label);
    expect(badge).toHaveAttribute("data-slot", "badge");
    expect(badge).toHaveAttribute("data-variant", variant);
  }, 20_000);
  it("keeps response values readable when approval permission is revoked",async()=>{setup(["formrecords.read","formapprovals.decide"]);const taskId=crypto.randomUUID();server.use(http.get("/api/forms/approvals/count",()=>HttpResponse.json({count:1})),http.get("/api/forms/records/:id/workflow",()=>HttpResponse.json({...responseWorkflowFixture(),recordState:"PendingApproval",task:{id:taskId,roleId:taskId,roleName:"Supervisión", requestedAtUtc:"2026-10-16T12:00:00Z",revision:1,state:"Open",decidedAtUtc:null,decidedBy:null,reason:null}})),http.get("/api/forms/approvals/:id",()=>HttpResponse.json({id:taskId,definitionId:responseFormId,recordId:responseRecordId,number:"TEST-000002",formName:"Visita",author:{userId:taskId,displayName:"Ana"},role:{id:taskId,name:"Supervisión"},requestedAtUtc:"2026-10-16T12:00:00Z",revision:1,state:"Open",canDecide:true,cannotDecideReason:null,decidedAtUtc:null,decidedBy:null,reason:null})),http.post("/api/forms/approvals/:id/decisions",()=>HttpResponse.json({code:"Authorization.Forbidden"},{status:403})));renderRouteWithProviders("/formularios/"+responseFormId+"/respuestas/"+responseRecordId);
    const responseView = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));await approveAndConfirm();await screen.findByText("Ya no tenés permiso para decidir esta aprobación.");expect(responseView.getByText("Texto completo para revisar")).toBeInTheDocument();});
  it("shows the historic decision to a reader without approval permission",async()=>{setup(["formrecords.read"]);const taskId=crypto.randomUUID();let metadataReads=0;server.use(http.get("/api/forms/records/:id/workflow",()=>HttpResponse.json({...responseWorkflowFixture(),recordState:"Rejected",task:{id:taskId,roleId:taskId,roleName:"Supervisión histórica", requestedAtUtc:"2026-10-16T12:00:00Z",revision:2,state:"Rejected",decidedAtUtc:"2026-10-16T13:00:00Z",decidedBy:{userId:taskId,displayName:"Luz"},reason:"Falta la firma"}})),http.get("/api/forms/approvals/:id",()=>{metadataReads++;return HttpResponse.json({});}));renderRouteWithProviders("/formularios/"+responseFormId+"/respuestas/"+responseRecordId);
    const responseView = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));await within((await responseView.findByRole("heading", { name: "Rechazada", level: 3 })).closest("li")!).findByText("Falta la firma");expect(within(responseView.getByRole("heading", { name: "Rechazada", level: 3 }).closest("li")!).getByText(/Luz/)).toBeInTheDocument();expect(metadataReads).toBe(0);expect(screen.queryByRole("button",{name:"Aprobar"})).not.toBeInTheDocument();});

  it("withdraws response values and workflow reasons when the follow-up read is forbidden", async () => {
    setup(["formrecords.read", "formrules.manage"]);
    const runId = crypto.randomUUID();
    let revoked = false;
    const privateReason = "private workflow reason";
    server.use(http.get("/api/forms/records/:id/workflow", () => revoked ? HttpResponse.json({ code: "Authorization.Forbidden" }, { status: 403 }) : HttpResponse.json({ ...responseWorkflowFixture(), ruleRevision: 1, actions: [{ id: runId, ruleId: crypto.randomUUID(), kind: "NotifyAuthor", event: "Received", order: 1, revision: 0, state: "Uncertain", reasonCode: null, reason: privateReason, canConsult: true, canRetry: false, recipients: [recipientFixture()], createdAtUtc: "2026-10-16T12:00:00Z", updatedAtUtc: "2026-10-16T12:00:00Z", completedAtUtc: null }] })),
      http.post("/api/forms/records/:id/actions/:runId/consult", () => { revoked = true; return HttpResponse.json({ code: "Authorization.Forbidden" }, { status: 403 }); }));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
    await activity.findByText(privateReason);
    await userEvent.click(activity.getByRole("button", { name: "Consultar" }));
    await screen.findByRole("heading", { name: /permiso/i });
    expect(screen.queryByText("Texto completo para revisar")).not.toBeInTheDocument();
    expect(screen.queryByText(privateReason)).not.toBeInTheDocument();
    await waitFor(() => expect(queryClient.getQueryCache().getAll().some(query => JSON.stringify(query.state.data)?.includes(privateReason))).toBe(false));
  });

  it("preserves the readable response when workflow recovery permission is revoked", async () => {
    setup(["formrecords.read", "formrules.manage"]);
    const runId = crypto.randomUUID();
    const payload = { ...responseWorkflowFixture(), ruleRevision: 1, actions: [{ id: runId, ruleId: crypto.randomUUID(), kind: "NotifyAuthor", event: "Received", order: 1, revision: 0, state: "Uncertain", reasonCode: null, reason: null, canConsult: true, canRetry: false, recipients: [recipientFixture()], createdAtUtc: "2026-10-16T12:00:00Z", updatedAtUtc: "2026-10-16T12:00:00Z", completedAtUtc: null }] };
    server.use(http.get("/api/forms/records/:id/workflow", () => HttpResponse.json(payload)),
      http.post("/api/forms/records/:id/actions/:runId/consult", () => HttpResponse.json({ code: "Authorization.Forbidden" }, { status: 403 })));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const responseView = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));
    const activity = await openResponseActivity();
    await userEvent.click(await activity.findByRole("button", { name: "Consultar" }));
    await screen.findByText("Ya no tenés permiso para recuperar acciones.");
    expect(screen.getByRole("heading", { name: "TEST-000002" })).toBeInTheDocument();
    expect(activity.queryByRole("button", { name: "Consultar" })).not.toBeInTheDocument();
    await openResponseTab("Respuesta");
    expect(responseView.getByText("Texto completo para revisar")).toBeInTheDocument();
    expect(notify).not.toHaveBeenCalled();
  });

  it("consults an uncertain workflow action first and retries only the unconfirmed failure", async () => {
    setup(["formrecords.read", "formrules.manage"]);
    const runId = "0199a0c0-0000-7000-8000-000000000090";
    let state: "Uncertain" | "Failed" | "Completed" = "Uncertain";
    const consulted = vi.fn();
    const retried = vi.fn();
    const payload = () => ({ ...responseWorkflowFixture(), recordState: "Approved", ruleRevision: 3, actions: [{ id: runId, ruleId: "0199a0c0-0000-7000-8000-000000000091", kind: "NotifyAuthor", event: "Approved", order: 1, revision: 0, state, reasonCode: state === "Completed" ? null : "Test.Delivery", reason: state === "Completed" ? null : "Revisá la entrega.", canConsult: state === "Uncertain", canRetry: state === "Failed", recipients: [recipientFixture({ state: state === "Completed" ? "Accepted" : state, canReview: state === "Uncertain", canRetry: false })], createdAtUtc: "2026-10-16T12:00:00Z", updatedAtUtc: "2026-10-16T12:00:00Z", completedAtUtc: state === "Completed" ? "2026-10-16T12:01:00Z" : null }] });
    server.use(http.get("/api/forms/records/:id/workflow", () => HttpResponse.json(payload())),
      http.post("/api/forms/records/:id/actions/:runId/consult", () => { consulted(); state = "Failed"; return HttpResponse.json(payload()); }),
      http.post("/api/forms/records/:id/actions/:runId/retry", () => { retried(); state = "Completed"; return HttpResponse.json(payload()); }));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
    await screen.findByRole("heading", { name: "TEST-000002" });
    const history = activity;
    expect(await history.findByText("Sin confirmar")).toBeInTheDocument();
    expect(history.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    await userEvent.click(history.getByRole("button", { name: "Consultar" }));
    await history.findByText("No se pudo");
    expect(consulted).toHaveBeenCalledTimes(1);
    expect(retried).not.toHaveBeenCalled();
    await userEvent.click(history.getByRole("button", { name: "Reintentar" }));
    await history.findByText("Enviado");
    expect(retried).toHaveBeenCalledTimes(1);
    expect(history.queryByRole("button", { name: "Consultar" })).not.toBeInTheDocument();
    expect(history.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
  });
  it("shows action states without recovery controls to a reader without RulesManage", async () => {
    setup(["formrecords.read"]);
    server.use(http.get("/api/forms/records/:id/workflow", () => HttpResponse.json({ ...responseWorkflowFixture(), ruleRevision: 1, actions: [{ id: crypto.randomUUID(), ruleId: crypto.randomUUID(), kind: "NotifyAuthor", event: "Received", order: 1, revision: 0, state: "Uncertain", reasonCode: null, reason: null, canConsult: true, canRetry: true, recipients: [recipientFixture()], createdAtUtc: "2026-10-16T12:00:00Z", updatedAtUtc: "2026-10-16T12:00:00Z", completedAtUtc: null }] })));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
    const history = activity;
    await history.findByText("Sin confirmar");
    expect(history.queryByRole("button", { name: "Consultar" })).not.toBeInTheDocument();
    expect(history.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    expect(history.queryByRole("button", { name: "Resolver envío" })).not.toBeInTheDocument();
  });

  it.each([true, false])("records a human decision wasSent=%s without resending an uncertain notice", async wasSent => {
    setup(["formrecords.read", "formrules.manage"]);
    const runId = "0199a0c0-0000-7000-8000-000000000090";
    const requests: unknown[] = [];
    let state: ResponseAction["state"] = "Uncertain";
    let review: ResponseRecipient["review"] = null;
    const payload = (): ResponseWorkflow => ({ ...responseWorkflowFixture(), ruleRevision: 1, actions: [{ id: runId, ruleId: runId, kind: "NotifyAuthor", event: "Received", order: 0, revision: 0, state, reasonCode: null, reason: null, canConsult: state === "Uncertain", canRetry: state === "Failed", recipients: [recipientFixture({ state: state === "Uncertain" ? "Uncertain" : state === "Failed" ? "Failed" : "Accepted", canReview: state === "Uncertain", canRetry: false, review })], createdAtUtc: "2026-10-17T12:00:00Z", updatedAtUtc: "2026-10-17T13:00:00Z", completedAtUtc: null }] });
    server.use(http.get("/api/forms/records/:id/workflow", () => HttpResponse.json(payload())),
      http.post("/api/forms/records/:id/actions/:runId/consult", () => HttpResponse.json(payload())),
      http.post("/api/forms/records/:id/actions/:runId/review", async ({ request, params }) => {
        expect(params).toMatchObject({ id: responseRecordId, runId });
        requests.push(await request.json());
        review = { wasSent, reviewedAtUtc: "2026-10-17T13:00:00Z", reviewedBy: { userId: currentUser.id, displayName: "Luz" } };
        state = wasSent ? "Waiting" : "Failed";
        return HttpResponse.json(payload(), { status: 202 });
      }));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
    const history = activity;
    await userEvent.click(await history.findByRole("button", { name: "Consultar" }));
    expect(history.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    await userEvent.click(history.getByRole("button", { name: "Resolver envío" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Resolver el envío" }));
    expect(dialog.getByRole("button", { name: "Confirmar revisión" })).toBeDisabled();
    expect(requests).toEqual([]);
    await chooseSent(dialog, wasSent ? "Salió" : "No salió");
    await userEvent.click(dialog.getByRole("button", { name: wasSent ? "Confirmar que salió" : "Confirmar que no salió" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(requests).toEqual([{ recipientUserId, expectedRevision: 0, wasSent }]);
    expect(await history.findByRole("heading", { name: wasSent ? "Se indicó que salió" : "Se indicó que no salió" })).toBeInTheDocument();
    expect(history.getByText("Revisión humana: no confirma la entrega de WhatsApp.")).toBeInTheDocument();
    expect(history.queryByText("Entregado")).not.toBeInTheDocument();
    expect(history.queryByRole("button", { name: "Resolver envío" })).not.toBeInTheDocument();
    expect(history.queryByRole("button", { name: "Reintentar" }) !== null).toBe(!wasSent);
    await waitFor(() => expect(activityRow(history.getByRole("heading", { name: "Se le avisó a quien la cargó" }))).toHaveFocus());
  });
  it("cancels a human review without writing and restores focus to its action", async () => {
    setup(["formrecords.read", "formrules.manage"]);
    const runId = crypto.randomUUID();
    const writes = vi.fn();
    server.use(http.get("/api/forms/records/:id/workflow", () => HttpResponse.json({ ...uncertainWorkflow(runId), actions: [{ ...uncertainWorkflow(runId).actions[0], canRetry: true }] })), http.post("/api/forms/records/:id/actions/:runId/review", () => { writes(); return HttpResponse.json({}); }));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
    const resolve = await activity.findByRole("button", { name: "Resolver envío" });
    await userEvent.click(resolve);
    const dialog = within(await screen.findByRole("dialog"));
    await chooseSent(dialog, "No salió");
    await userEvent.click(dialog.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(resolve).toHaveFocus());
    expect(writes).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    await userEvent.click(resolve);
    expect(sentChoice(within(screen.getByRole("dialog")))).toHaveAccessibleName("¿Salió el envío? Elegí una opción");
  });
  it("keeps the human choice after a network failure and never repeats the review automatically", async () => {
    setup(["formrecords.read", "formrules.manage"]);
    const runId = crypto.randomUUID();
    const writes = vi.fn();
    server.use(http.get("/api/forms/records/:id/workflow", () => HttpResponse.json(uncertainWorkflow(runId))), http.post("/api/forms/records/:id/actions/:runId/review", () => { writes(); return HttpResponse.error(); }));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const responseView = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));
    const activity = await openResponseActivity();
    await userEvent.click(await activity.findByRole("button", { name: "Resolver envío" }));
    const dialog = within(await screen.findByRole("dialog"));
    await chooseSent(dialog, "Salió");
    await userEvent.click(dialog.getByRole("button", { name: "Confirmar que salió" }));
    await waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
    expect(sentChoice(dialog)).toHaveAccessibleName("¿Salió el envío? Salió");
    expect(writes).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: "Cancelar" }));
    await openResponseTab("Respuesta");
    expect(responseView.getByText("Texto completo para revisar")).toBeInTheDocument();
  });
  it("removes human review controls after a forbidden operation without hiding readable response values", async () => {
    setup(["formrecords.read", "formrules.manage"]);
    const runId = crypto.randomUUID();
    server.use(http.get("/api/forms/records/:id/workflow", () => HttpResponse.json(uncertainWorkflow(runId))), http.post("/api/forms/records/:id/actions/:runId/review", () => HttpResponse.json({ code: "Authorization.Forbidden" }, { status: 403 })));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const responseView = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));
    const activity = await openResponseActivity();
    await userEvent.click(await activity.findByRole("button", { name: "Resolver envío" }));
    const dialog = within(await screen.findByRole("dialog"));
    await chooseSent(dialog, "No salió");
    await userEvent.click(dialog.getByRole("button", { name: "Confirmar que no salió" }));
    await screen.findByText("Ya no tenés permiso para recuperar acciones.");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Resolver envío" })).not.toBeInTheDocument();
    await openResponseTab("Respuesta");
    expect(responseView.getByText("Texto completo para revisar")).toBeInTheDocument();
    expect(notify).not.toHaveBeenCalled();
  });

  it("ignores a late human review after navigating to another response", async () => {
    setup(["formrecords.read", "formrules.manage"]);
    const runId = crypto.randomUUID();
    const other = responseSheetFixture().records.items.find(row => row.id !== responseRecordId)!;
    let release!: () => void;
    let requested = false;
    server.use(http.get("/api/forms/records/:id/workflow", ({ params }) => HttpResponse.json(params.id === responseRecordId ? uncertainWorkflow(runId) : responseWorkflowFixture(String(params.id)))),
      http.post("/api/forms/records/:id/actions/:runId/review", async () => {
        requested = true;
        await new Promise<void>(resolve => { release = resolve; });
        return HttpResponse.json({ ...uncertainWorkflow(runId), actions: [{ ...uncertainWorkflow(runId).actions[0], state: "Waiting", canConsult: false, recipients: [recipientFixture({ state: "Accepted", canReview: false, canRetry: false, review: { wasSent: true, reviewedAtUtc: "2026-10-17T13:00:00Z", reviewedBy: { userId: currentUser.id, displayName: "Old response reviewer" } } })] }] }, { status: 202 });
      }));
    const { router } = renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
    await userEvent.click(await activity.findByRole("button", { name: "Resolver envío" }));
    const dialog = within(await screen.findByRole("dialog"));
    await chooseSent(dialog, "Salió");
    await userEvent.click(dialog.getByRole("button", { name: "Confirmar que salió" }));
    await waitFor(() => expect(requested).toBe(true));
    await act(async () => { await router.navigate("/formularios/" + responseFormId + "/respuestas/" + other.id); });
    await screen.findByRole("heading", { name: other.number });
    await act(async () => { release(); });
    expect(screen.queryByText("Old response reviewer")).not.toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(notify).not.toHaveBeenCalled();
    await act(async () => { await router.navigate("/formularios/" + responseFormId + "/respuestas/" + responseRecordId); });
    await (await openResponseActivity()).findByRole("button", { name: "Resolver envío" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it.each(["network", "server", "conflict"] as const)("consults workflow after a lost or conflicting human review: %s", async failure => {
    setup(["formrecords.read", "formrules.manage"]);
    const runId = crypto.randomUUID();
    let reads = 0;
    const posts: unknown[] = [];
    let response: ResponseWorkflow = { ...uncertainWorkflow(runId), actions: [{ ...uncertainWorkflow(runId).actions[0], revision: 3 }] };
    server.use(http.get("/api/forms/records/:id/workflow", () => { reads++; return HttpResponse.json(response); }),
      http.post("/api/forms/records/:id/actions/:runId/review", async ({ request }) => {
        posts.push(await request.json());
        response = { ...response, actions: [{ ...response.actions[0], revision: 4, state: "Completed", canConsult: false, recipients: [recipientFixture({ state: "Accepted", canReview: false, canRetry: false, review: { wasSent: true, reviewedAtUtc: "2026-10-17T13:00:00Z", reviewedBy: { userId: currentUser.id, displayName: "Luz" } } })] }] };
        return failure === "network" ? HttpResponse.error() : HttpResponse.json({ code: failure === "conflict" ? "Forms.Action.StateConflict" : "Server.Error", detail: "La acción cambió." }, { status: failure === "conflict" ? 409 : 503 });
      }));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
    await userEvent.click(await activity.findByRole("button", { name: "Resolver envío" }));
    const dialog = within(await screen.findByRole("dialog"));
    await chooseSent(dialog, "Salió");
    await userEvent.click(dialog.getByRole("button", { name: "Confirmar que salió" }));
    await waitFor(() => expect(reads).toBe(2));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(posts).toEqual([{ recipientUserId, expectedRevision: 3, wasSent: true }]);
    expect(screen.getByRole("heading", { name: "Se indicó que salió" })).toBeInTheDocument();
    await waitFor(() => expect(activityRow(screen.getByRole("heading", { name: "Se le avisó a quien la cargó" }))).toHaveFocus());
    expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    expect(notify).toHaveBeenCalledTimes(failure === "conflict" ? 1 : 0);
  });

  it.each(["network", "rateLimit"] as const)("requires a successful workflow check before repeating a review when recovery also failed: %s", async failure => {
    setup(["formrecords.read", "formrules.manage"]);
    const runId = crypto.randomUUID();
    let reads = 0;
    const posts: unknown[] = [];
    server.use(http.get("/api/forms/records/:id/workflow", () => { reads++; return reads === 2 ? failure === "network" ? HttpResponse.error() : HttpResponse.json({ code: "RateLimit.Exceeded", retryAfter: 1 }, { status: 429 }) : HttpResponse.json(uncertainWorkflow(runId)); }),
      http.post("/api/forms/records/:id/actions/:runId/review", async ({ request }) => { posts.push(await request.json()); return HttpResponse.error(); }));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
    await userEvent.click(await activity.findByRole("button", { name: "Resolver envío" }));
    const dialog = within(await screen.findByRole("dialog"));
    await chooseSent(dialog, "No salió");
    await userEvent.click(dialog.getByRole("button", { name: "Confirmar que no salió" }));
    await waitFor(() => expect(reads).toBe(2));
    expect(sentChoice(dialog)).toHaveAccessibleName("¿Salió el envío? No salió");
    const check = await dialog.findByRole("button", { name: "Consultar" });
    // Off with its reason (DL, 2026-11-11): consulting first, on the choice and not in a sentence under it.
    expect(dialog.getByRole("group", { name: "¿Salió el envío?" })).toHaveAccessibleDescription(/Consultá el estado antes de volver a confirmar la revisión\.$/);
    expect(sentChoice(dialog)).toBeDisabled();
    // The wait is the reason of the disabled check; when it ends the check is drawn again without its reason.
    if (failure === "rateLimit") { expect(check).toHaveAttribute("aria-disabled", "true"); expect(check).toHaveAccessibleDescription("Esperá 1 segundo para volver a intentar."); await waitFor(() => expect(dialog.getByRole("button", { name: "Consultar" })).toBeEnabled(), { timeout: 2000 }); }
    await userEvent.click(dialog.getByRole("button", { name: "Consultar" }));
    await dialog.findByRole("button", { name: "Confirmar que no salió" });
    expect(reads).toBe(3);
    expect(posts).toEqual([{ recipientUserId, expectedRevision: 0, wasSent: false }]);
  });

  it("withdraws readable values, private workflow reasons and PDF metadata when review recovery GET is forbidden", async () => {
    setup(["formrecords.read", "formrules.manage"]);
    const runId = crypto.randomUUID();
    const privateReason = "Private recovery reason";
    const privateDocument = "Private recovery.pdf";
    const payload: ResponseWorkflow = { ...uncertainWorkflow(runId), recordState: "Approved", actions: [{ ...uncertainWorkflow(runId).actions[0], reason: privateReason }], documents: [{ id: crypto.randomUUID(), runId, name: privateDocument, culture: "es", size: 123, createdAtUtc: "2026-10-17T12:00:00Z" }] };
    let denied = false;
    let reads = 0;
    let writes = 0;
    server.use(http.get("/api/forms/records/:id/workflow", () => { reads++; return denied ? HttpResponse.json({ code: "Authorization.Forbidden" }, { status: 403 }) : HttpResponse.json(payload); }),
      http.post("/api/forms/records/:id/actions/:runId/review", () => { denied = true; writes++; return HttpResponse.error(); }));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const responseView = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));
    await responseView.findByText("Texto completo para revisar");
    await openResponseTab("PDF");
    // The copy shows in its card and, without its language since it is the menu's (NI1-A), in the activity.
    await responseView.findAllByText(privateDocument);
    const activity = await openResponseActivity();
    await userEvent.click(await activity.findByRole("button", { name: "Resolver envío" }));
    const dialog = within(await screen.findByRole("dialog"));
    await chooseSent(dialog, "Salió");
    await userEvent.click(dialog.getByRole("button", { name: "Confirmar que salió" }));
    await screen.findByRole("heading", { name: /permiso/i });
    expect(reads).toBe(2);
    expect(writes).toBe(1);
    expect(screen.queryByText("Texto completo para revisar")).not.toBeInTheDocument();
    expect(screen.queryByText(privateReason)).not.toBeInTheDocument();
    expect(screen.queryAllByText(privateDocument)).toHaveLength(0);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(notify).not.toHaveBeenCalled();
    await waitFor(() => expect(queryClient.getQueryCache().getAll().some(query => { const data = JSON.stringify(query.state.data) ?? ""; return data.includes(privateReason) || data.includes(privateDocument); })).toBe(false));
  });

  it("checks a pending review after closing and reopening its dialog without requiring another decision", async () => {
    setup(["formrecords.read", "formrules.manage"]);
    const runId = crypto.randomUUID();
    let reads = 0;
    let writes = 0;
    server.use(http.get("/api/forms/records/:id/workflow", () => { reads++; return reads === 2 ? HttpResponse.error() : HttpResponse.json(uncertainWorkflow(runId)); }),
      http.post("/api/forms/records/:id/actions/:runId/review", () => { writes++; return HttpResponse.error(); }));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
    const open = await activity.findByRole("button", { name: "Resolver envío" });
    await userEvent.click(open);
    let dialog = within(await screen.findByRole("dialog"));
    await chooseSent(dialog, "Salió");
    await userEvent.click(dialog.getByRole("button", { name: "Confirmar que salió" }));
    await dialog.findByRole("button", { name: "Consultar" });
    await userEvent.click(dialog.getByRole("button", { name: "Cancelar" }));
    await userEvent.click(open);
    dialog = within(await screen.findByRole("dialog"));
    await userEvent.click(dialog.getByRole("button", { name: "Consultar" }));
    await dialog.findByRole("button", { name: "Confirmar revisión" });
    expect(reads).toBe(3);
    expect(writes).toBe(1);
    expect(sentChoice(dialog)).toBeEnabled();
  });

  it("shows terminal role deliveries including an unavailable member without offering a partial retry", async () => {
    setup(["formrecords.read", "formrules.manage"]);
    const runId = crypto.randomUUID();
    const accepted = recipientFixture({ state: "Accepted", canReview: false, canRetry: false });
    const failed = recipientFixture({ user: { userId: crypto.randomUUID(), displayName: "Pedro" }, state: "Failed", canReview: false, canRetry: false, reasonCode: "WhatsApp.Chat.NoPhone", reason: "Pedro no tiene WhatsApp." });
    const payload = roleWorkflow(runId, [accepted, failed], "Completed");
    server.use(http.get("/api/forms/records/:id/workflow", () => HttpResponse.json(payload)));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
    const history = activity;
    await history.findByText("Pedro no tiene WhatsApp.");
    expect(history.getByText("Juan")).toBeInTheDocument();
    expect(history.getByText("Pedro")).toBeInTheDocument();
    expect(history.getByText("Enviado")).toBeInTheDocument();
    expect(history.getByText("No se pudo enviar")).toBeInTheDocument();
    expect(history.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    expect(history.queryByRole("button", { name: "Resolver envío" })).not.toBeInTheDocument();
  });
  it("shows a completed role with its only member failed when no channel is installed", async () => {
    setup(["formrecords.read", "formrules.manage"]);
    const failed = { ...recipientFixture({ state: "Failed", canReview: false, canRetry: false, reasonCode: "Forms.Action.ChannelUnavailable", reason: "No hay un canal disponible para avisarle." }), channelId: null };
    const payload = roleWorkflow(crypto.randomUUID(), [failed], "Completed");
    server.use(http.get("/api/forms/records/:id/workflow", () => HttpResponse.json(payload)));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
    const history = activity;
    await history.findByText("No hay un canal disponible para avisarle.");
    expect(history.getByText("Juan")).toBeInTheDocument();
    // The person tells the finished notice (VF2-A): no row of its own says «Hecho».
    expect(history.getByRole("heading", { name: "Se avisó" })).toBeInTheDocument();
    expect(history.getByText("No se pudo enviar")).toBeInTheDocument();
    expect(history.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    expect(history.queryByRole("button", { name: "Resolver envío" })).not.toBeInTheDocument();
  });
  it.each([true, false])("reviews only the uncertain role recipient wasSent=%s and preserves accepted members", async wasSent => {
    setup(["formrecords.read", "formrules.manage"]);
    const runId = crypto.randomUUID();
    const targetUserId = crypto.randomUUID();
    const accepted = recipientFixture({ state: "Accepted", canReview: false, canRetry: false });
    const pending = recipientFixture({ user: { userId: targetUserId, displayName: "Pedro" } });
    let payload = roleWorkflow(runId, [accepted, pending]);
    const posts: unknown[] = [];
    server.use(http.get("/api/forms/records/:id/workflow", () => HttpResponse.json(payload)),
      http.post("/api/forms/records/:id/actions/:runId/review", async ({ request }) => {
        posts.push(await request.json());
        payload = roleWorkflow(runId, [accepted, { ...pending, state: wasSent ? "Accepted" : "Failed", canReview: false, canRetry: false, review: { wasSent, reviewedAtUtc: "2026-10-17T13:00:00Z", reviewedBy: { userId: currentUser.id, displayName: "Luz" } } }], "Completed");
        return HttpResponse.json(payload, { status: 202 });
      }));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
    await userEvent.click(await activity.findByRole("button", { name: "Resolver envío" }));
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Destinatario", { selector: "dt" }).nextElementSibling).toHaveTextContent(/^Pedro$/);
    await chooseSent(dialog, wasSent ? "Salió" : "No salió");
    await userEvent.click(dialog.getByRole("button", { name: wasSent ? "Confirmar que salió" : "Confirmar que no salió" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(posts).toEqual([{ recipientUserId: targetUserId, expectedRevision: 3, wasSent }]);
    await screen.findByRole("heading", { name: wasSent ? "Se indicó que salió" : "Se indicó que no salió" });
    await waitFor(() => expect(document.activeElement?.matches("[data-activity-row]") && document.activeElement.textContent?.includes("Pedro")).toBe(true));
    expect(screen.getAllByRole("heading", { name: /^Se indicó que/ })).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
  });
  it("keeps the targeted recipient review open when recovery changed only another role member", async () => {
    setup(["formrecords.read", "formrules.manage"]);
    const runId = crypto.randomUUID();
    const target = recipientFixture({ user: { userId: crypto.randomUUID(), displayName: "Pedro" } });
    let payload = roleWorkflow(runId, [recipientFixture({ canReview: false, canRetry: false }), target]);
    let reads = 0;
    const posts: unknown[] = [];
    server.use(http.get("/api/forms/records/:id/workflow", () => { reads++; return HttpResponse.json(payload); }),
      http.post("/api/forms/records/:id/actions/:runId/review", async ({ request }) => { posts.push(await request.json()); payload = roleWorkflow(runId, [recipientFixture({ state: "Accepted", canReview: false, canRetry: false }), target]); return HttpResponse.error(); }));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
    await userEvent.click(await activity.findByRole("button", { name: "Resolver envío" }));
    const dialog = within(await screen.findByRole("dialog"));
    await chooseSent(dialog, "No salió");
    await userEvent.click(dialog.getByRole("button", { name: "Confirmar que no salió" }));
    await waitFor(() => expect(reads).toBe(2));
    expect(sentChoice(dialog)).toHaveAccessibleName("¿Salió el envío? No salió");
    expect(posts).toEqual([{ recipientUserId: target.user.userId, expectedRevision: 3, wasSent: false }]);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("uses the confirmed detail name in breadcrumbs even when navigation has a different name", async () => {
    setup();
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    await screen.findByRole("heading", { name: "TEST-000002" });
    const crumbs = within(screen.getByRole("navigation", { name: "Migas de pan" }));
    expect(crumbs.getByText("Formulario publicado")).toHaveAttribute("aria-current", "page");
  });

  it("moves Next and Previous across response pages with the same order", async () => {
    setup();
    const rows = Array.from({ length: 21 }, (_, index) => ({ ...responseSheetFixture().records.items[0], id: "0199a0c0-0000-7000-8000-" + String(200 + index).padStart(12, "0"), number: "TEST-" + String(21 - index).padStart(6, "0") }));
    const requested = vi.fn();
    const fieldId = responseSheetFixture().columns[0].fieldId;
    server.use(http.post("/api/forms/definitions/:id/records/search", async ({ request }) => {
      const body = await request.json() as { page: number };
      requested(body);
      const page = body.page ?? 1;
      const sheet = responseSheetFixture();
      sheet.records = { items: rows.slice((page - 1) * 20, page * 20), page, pageSize: 20, totalCount: 21, totalPages: 2, hasPrevious: page > 1, hasNext: page < 2 };
      return HttpResponse.json(sheet);
    }), http.get("/api/forms/records/:id", ({ params }) => {
      const row = rows.find(item => item.id === params.id)!;
      return HttpResponse.json({ ...responseDetailFixture(), id: row.id, number: row.number });
    }));
    const { router } = renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + rows[19].id + "?sort=field&sortFieldId=" + fieldId + "");
    const responseView = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));
    await screen.findByRole("heading", { name: "TEST-000002" });
    await waitFor(() => expect(screen.getByText("20 de 21")).toBeInTheDocument());
    await userEvent.click(responseView.getByRole("button", { name: "Siguiente" }));
    await screen.findByRole("heading", { name: "TEST-000001" });
    await waitFor(() => expect(screen.getByText("21 de 21")).toBeInTheDocument());
    expect(router.state.location.search).toContain("page=2");
    expect(requested).toHaveBeenCalledWith(expect.objectContaining({ page: 2, sort: "field", sortFieldId: fieldId }));
    expect(responseView.getByRole("button", { name: "Siguiente" })).toBeDisabled();
    await userEvent.click(responseView.getByRole("button", { name: "Anterior" }));
    await screen.findByRole("heading", { name: "TEST-000002" });
    await waitFor(() => expect(screen.getByText("20 de 21")).toBeInTheDocument());
    expect(router.state.location.search).not.toContain("page=2");
    expect(requested).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, sort: "field", sortFieldId: fieldId }));
  });
  it("clears private response filters when leaving the workspace", async () => {
    setup();
    const requested = vi.fn();
    server.use(http.post("/api/forms/definitions/:id/records/search", async ({ request }) => { requested(await request.json()); return HttpResponse.json(responseSheetFixture()); }));
    const { router } = renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas");
    await screen.findByRole("table");
    await userEvent.type(screen.getByRole("searchbox", { name: "Buscar en textos largos" }), "private visit");
    await waitFor(() => expect(requested).toHaveBeenLastCalledWith(expect.objectContaining({ search: "private visit" })));
    await act(async () => { await router.navigate("/perfil"); });
    await screen.findByRole("heading", { name: "Mi perfil" });
    await waitFor(() => expect(queryClient.getQueryCache().getAll().some(query => JSON.stringify(query.queryKey).includes("private visit"))).toBe(false));
    requested.mockClear();
    await act(async () => { await router.navigate("/formularios/" + responseFormId + "/respuestas"); });
    await screen.findByRole("table");
    expect(screen.getByRole("searchbox", { name: "Buscar en textos largos" })).toHaveValue("");
    expect(requested).toHaveBeenLastCalledWith(expect.not.objectContaining({ search: "private visit" }));
  });
  it("orders a question in both directions using only its identity in the URL, a number from the largest first (OT1-C)", async () => {
    setup();
    const requested = vi.fn();
    server.use(http.post("/api/forms/definitions/:id/records/search", async ({ request }) => { requested(await request.json()); return HttpResponse.json(responseSheetFixture()); }));
    const { router } = renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas");
    await screen.findByRole("table");
    const header = within(screen.getByRole("table")).getByRole("columnheader", { name: /Importe/ });
    await userEvent.click(within(header).getByRole("button"));
    await waitFor(() => expect(requested).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "-field", sortFieldId: responseSheetFixture().columns[0].fieldId })));
    expect(header).toHaveAttribute("aria-sort", "descending");
    expect(router.state.location.search).not.toContain("Importe");
    await userEvent.click(within(header).getByRole("button"));
    await waitFor(() => expect(requested).toHaveBeenLastCalledWith(expect.objectContaining({ sort: "field", sortFieldId: responseSheetFixture().columns[0].fieldId })));
    expect(header).toHaveAttribute("aria-sort", "ascending");
  });
  it("keeps response detail readable without offering conversation access when whatsapp.read is absent", async () => {
    setup(["formrecords.read"]);
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const responseView = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));
    await screen.findByRole("heading", { name: "TEST-000002" });
    expect(responseView.getByText("Texto completo para revisar")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Abrir conversación" })).not.toBeInTheDocument();
  });

  it("shows zero, false, unanswered and a missing question without requiring template permission", async () => {
    setup();
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas`);
    expect(
      await screen.findByRole("link", { name: "TEST-000002" }),
    ).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getAllByText("0")).toHaveLength(2);
    expect(within(table).getAllByText("No")).toHaveLength(2);
    expect(within(table).getByText("Sin respuesta")).toBeInTheDocument();
    expect(within(table).getByText("—")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Diseñar formularios" }),
    ).not.toBeInTheDocument();
  });
  it("sends private search in POST and retains rows when that search fails", async () => {
    setup();
    let captured: unknown;
    server.use(
      http.post(
        "/api/forms/definitions/:id/records/search",
        async ({ request }) => {
          const body = (await request.json()) as { search?: string };
          captured = body;
          return body.search
            ? HttpResponse.json(
                { detail: "Temporary failure", code: "Test.Failure" },
                { status: 500 },
              )
            : HttpResponse.json(responseSheetFixture());
        },
      ),
    );
    const { router } = renderRouteWithProviders(
      `/formularios/${responseFormId}/respuestas`,
    );
    await screen.findByRole("link", { name: "TEST-000002" });
    await userEvent.type(
      screen.getByRole("searchbox", { name: "Buscar en textos largos" }),
      "private notes",
    );
    await waitFor(() =>
      expect(captured).toMatchObject({ search: "private notes" }),
    );
    expect(router.state.location.search).not.toContain("private");
    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "error",
          action: undefined,
        }),
      ),
    );

    expect(
      await screen.findByRole("link", { name: "TEST-000002" }),
    ).toBeInTheDocument();
  });
  it("stores only selected question IDs in the URL and keeps fixed columns", async () => {
    setup();
    const { router } = renderRouteWithProviders(
      `/formularios/${responseFormId}/respuestas`,
    );
    await screen.findByRole("table");
    // «Columnas» is the only piece to choose several (DS1-A): the fixed columns are marked and off, and marking applies at once.
    const trigger = screen.getByRole("button", { name: "Columnas" });
    await act(async () => { trigger.focus(); });
    await userEvent.keyboard("{Enter}");
    const list = within(await screen.findByRole("listbox", { name: "Columnas" }));
    expect(list.getByRole("option", { name: "N°" })).toHaveAttribute("aria-disabled", "true");
    expect(list.getByRole("option", { name: "N°" })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(list.getByRole("option", { name: "Observaciones" }));
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("button", { name: "Columnas · 1 oculta" })).toBeInTheDocument();
    expect(
      within(screen.getByRole("table")).queryByRole("columnheader", {
        name: /Observaciones/,
      }),
    ).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("table")).getByRole("columnheader", {
        name: /N°/,
      }),
    ).toBeInTheDocument();
    expect(router.state.location.search).toContain("columns=");
    expect(router.state.location.search).not.toContain("Observaciones");
  });
  it("opens the static overview and preserves the shell", async () => {
    setup();
    const requested = vi.fn();
    server.use(http.get("/api/forms/overview", () => { requested(); return HttpResponse.json({ forms: { items: [], page: 1, pageSize: 20, totalCount: 0, totalPages: 0, hasPrevious: false, hasNext: false }, filterCounts: { active: 0, deactivated: 0, deactivatedPending: null } }); }));
    renderRouteWithProviders("/perfil");
    await screen.findByRole("heading", { name: "Mi perfil" });
    const shell = screen.getByRole("navigation", { name: "Navegación principal" });
    expect(requested).not.toHaveBeenCalled();
    await userEvent.click(await screen.findByRole("button", { name: "Gestión de formularios" }));
    await userEvent.click(screen.getByRole("link", { name: "Formularios" }));
    await screen.findByRole("heading", { name: "Formularios", level: 1 });
    await waitFor(() => expect(requested).toHaveBeenCalledOnce());
    expect(screen.getByRole("navigation", { name: "Navegación principal" })).toBe(shell);
  });
  it("reports one detail failure when detail and its sheet both fail", async () => {
    setup();
    server.use(http.get("/api/forms/records/:id", () => HttpResponse.json({ detail: "Failed", code: "Test.Failure" }, { status: 500 })), http.post("/api/forms/definitions/:id/records/search", () => HttpResponse.json({ detail: "Failed", code: "Test.Failure" }, { status: 500 })));
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas/${responseRecordId}`);
    const responseView = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));
    await responseView.findByRole("heading", { name: "No pudimos cargar las respuestas." });
    await waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
    expect(vi.mocked(notify).mock.calls[0][0].action).toBeUndefined();
  });
  it("does not load the overview while another screen is open", async () => {
    setup();
    const requested = vi.fn(); server.use(http.get("/api/forms/overview", () => { requested(); return HttpResponse.json({ code: "Test.Failure" }, { status: 500 }); }));
    renderRouteWithProviders("/perfil");
    await screen.findByRole("heading", { name: "Mi perfil" });
    expect(notify).not.toHaveBeenCalled();
    expect(requested).not.toHaveBeenCalled();
  });
  it.each(["", "?pageSize=20&sort=-number"])("opens the historical detail and returns to its captured sheet (%s)", async initialSearch => {
    setup();
    const path = `/formularios/${responseFormId}/respuestas`;
    const { router } = renderRouteWithProviders(path + initialSearch);
    const firstRow = await screen.findByRole("link", { name: "TEST-000002" });
    await waitFor(() => {
      const linkedLocation = new URL(firstRow.getAttribute("href") ?? "", window.location.href);
      expect(linkedLocation.searchParams.get("pageSize")).toBe("20");
      expect(linkedLocation.search).toBe(router.state.location.search);
    });
    const capturedSearch = router.state.location.search;
    if (initialSearch) expect(capturedSearch).toBe(initialSearch);
    await userEvent.click(firstRow);
    await screen.findByRole("heading", { name: "TEST-000002" });
    const responseView = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));
    expect(responseView.getByText("Texto completo para revisar")).toBeInTheDocument();
    expect(screen.getByText("1 de 2")).toBeInTheDocument();
    expect(
      responseView.getByRole("link", { name: "Abrir conversación" }),
    ).toHaveAttribute("href", expect.stringContaining("conversacion="));
    await userEvent.click(
      await responseView.findByRole("button", { name: "Siguiente" }),
    );
    await screen.findByRole("heading", { name: "TEST-000001" });
    const back = within(screen.getByRole("region", { name: "Detalle de la respuesta" })).getByRole("button", { name: "Cerrar" });
    await userEvent.click(back);
    await waitFor(() => expect(router.state.location.pathname).toBe(path));
    await screen.findByRole("table");
    const lastRow = screen.getByRole("link", { name: "TEST-000001" });
    await waitFor(() => expect(lastRow).toHaveFocus());
    expect(router.state.location.search).toBe(capturedSearch);
    expect(lastRow.closest("tr")).toHaveAttribute("aria-selected", "true");
    expect(screen.getAllByRole("row", { selected: true })).toEqual([lastRow.closest("tr")]);
  });
  it("keeps the previous detail and focused Next button while the next answer loads", async () => {
    setup();
    let release: (() => void) | undefined;
    const requested = vi.fn();
    server.use(http.get("/api/forms/records/:id", async ({ params }) => {
      if (String(params.id) !== responseRecordId) { requested(); await new Promise<void>(resolve => { release = resolve; }); }
      return HttpResponse.json(responseDetailFixture(String(params.id)));
    }));
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas/${responseRecordId}`);
    const responseView = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));
    await screen.findByRole("heading", { name: "TEST-000002" });
    const button = responseView.getByRole("button", { name: "Siguiente" });
    await userEvent.click(button);
    await waitFor(() => expect(requested).toHaveBeenCalled());
    expect(screen.getByRole("heading", { name: "TEST-000002" })).toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(screen.getByRole("region", { name: "Detalle de la respuesta" })).toHaveAttribute("aria-busy", "true");
    await act(async () => release?.());
    await screen.findByRole("heading", { name: "TEST-000001" });
    expect(button).toBeDisabled();
    expect(screen.getByRole("region", { name: "Detalle de la respuesta" })).toHaveFocus();
  });
  // Each change applies at once (board PL1-A): no draft, count nor Apply; the panel stays open and the chip appears.
  it("shows every filter section and applies the received date at once", async () => {
    setup();
    const captured = vi.fn();
    server.use(http.post("/api/forms/definitions/:id/records/search", async ({ request }) => { captured(await request.json()); return HttpResponse.json(responseSheetFixture()); }));
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas`);
    await screen.findByRole("table");
    const dialog = await openFilters();
    const sections = within(dialog).getAllByRole("button").filter(button => button.closest("ul")).map(button => button.textContent);
    expect(sections).toEqual(expect.arrayContaining(["Recibida", "Importe", "Observaciones", "Cargó", "Versión del formulario"]));
    expect(sections[0]).toBe("Recibida");
    fireEvent.change(within(dialog).getByLabelText("Recibida desde"), { target: { value: "2026-10-16" } });
    await waitFor(() => expect(captured).toHaveBeenCalledWith(expect.objectContaining({ receivedFromUtc: expect.stringContaining("2026-10-1"), pageSize: 20 })));
    expect(screen.getByRole("dialog", { name: "Filtros" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filtros 1" })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /^(Aplicar filtros|Cancelar|Ver \d+ respuestas?)$/ })).not.toBeInTheDocument();
  });
  it("applies only a settled valid decimal, with its normalized value", async () => {
    setup();
    const applied: { conditions?: { operator: string; values: string[] }[] }[] = [];
    server.use(http.post("/api/forms/definitions/:id/records/search", async ({ request }) => {
      applied.push(await request.json() as typeof applied[number]);
      return HttpResponse.json(responseSheetFixture());
    }));
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas`);
    await screen.findByRole("table");
    const dialog = await openFilters("Importe");
    const before = applied.length;
    const input = within(dialog).getByRole("textbox", { name: "Desde" });
    await userEvent.type(input, "-");
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 500)); });
    expect(within(dialog).getByText("Ingresá un número con coma o punto decimal.")).toBeVisible();
    await userEvent.clear(input);
    await userEvent.type(input, "12,");
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 500)); });
    expect(applied).toHaveLength(before);
    await userEvent.type(input, "5");
    await waitFor(() => expect(applied.at(-1)).toMatchObject({ conditions: [expect.objectContaining({ operator: "gte", values: ["12.5"] })] }));
    expect(applied).toHaveLength(before + 1);
    expect(input).toHaveValue("12,5");
    expect(notify).not.toHaveBeenCalled();
  });
  it.each([400, 429])("does not offer an immediate retry after a facet HTTP %s", async status => {
    setup();
    const requested = vi.fn();
    server.use(http.post("/api/forms/definitions/:id/records/filter-counts/search", () => {
      requested();
      return HttpResponse.json({ detail: "Review the filter", code: "Test.Filter", retryAfter: 60 }, { status });
    }));
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas`);
    await screen.findByRole("table");
    const dialog = await openFilters("Cargó");
    await openFacet(dialog, "Cargó");
    await waitFor(() => expect(notify).toHaveBeenCalledTimes(1));
    expect(vi.mocked(notify).mock.calls[0][0].action).toBeUndefined();
    // The open list says it could not load (boards PL2-A and DS1-A).
    expect(await screen.findByText("No se pudieron traer las opciones.")).toBeInTheDocument();
    if (status === 429) {
      // The wait of the facet is the reason of its disabled Reintentar, not a text in the list.
      const wait = /^Esperá [0-9]+ segundos para volver a intentar\.$/;
      expect(screen.getByRole("button", { name: "Reintentar" })).toHaveAttribute("aria-disabled", "true");
      expect(screen.getByRole("button", { name: "Reintentar" })).toHaveAccessibleDescription(wait);
      for (const text of screen.getAllByText(wait)) expect(text).not.toBeVisible();
    } else expect(screen.queryByRole("button", { name: "Reintentar" })).not.toBeInTheDocument();
    expect(requested).toHaveBeenCalled();
  });
  it("names an account without a display name in the person filter", async () => {
    setup();
    const sheet = responseSheetFixture();
    server.use(
      http.post("/api/forms/definitions/:id/records/filter-counts/search", () =>
        HttpResponse.json({
          items: [
            { id: sheet.records.items[0].actor.userId, label: "", count: 2 },
          ],
          page: 1,
          pageSize: 20,
          totalCount: 1,
          totalPages: 1,
          hasPrevious: false,
          hasNext: false,
        }),
      ),
    );
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas`);
    await screen.findByRole("table");
    const dialog = await openFilters("Cargó");
    await openFacet(dialog, "Cargó");
    expect(await screen.findByRole("option", { name: "Persona sin información" })).toBeInTheDocument();
  });
  it("offers yes and no directly, without a search, for a boolean question", async () => {
    setup();
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas`);
    await screen.findByRole("table");
    const dialog = await openFilters("Confirmado");
    await openFacet(dialog, "Confirmado");
    expect(await screen.findByRole("option", { name: "No" })).not.toHaveAttribute("aria-disabled");
    expect(screen.queryByRole("combobox", { name: "Buscar en Confirmado" })).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Sí" })).toBeInTheDocument();
  });
  it("withdraws all values and counts after a denied filter count", async () => {
    setup();
    server.use(
      http.post("/api/forms/definitions/:id/records/filter-counts/search", () =>
        HttpResponse.json({ code: "Forms.Record.Forbidden" }, { status: 403 }),
      ),
    );
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas`);
    await screen.findByRole("table");
    await pressFacetTrigger(await openFilters("Cargó"), "Cargó");
    await screen.findByRole("heading", { name: /permiso/i });
    expect(screen.queryByText("TEST-000002")).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
  it("hides export without its permission and exports the visible IDs with filters when allowed", async () => {
    setup(["formrecords.read"]);
    const rendered = renderRouteWithProviders(
      `/formularios/${responseFormId}/respuestas`,
    );
    await screen.findByRole("table");
    expect(
      screen.queryByRole("button", { name: "Exportar a Excel" }),
    ).not.toBeInTheDocument();
    rendered.unmount();
    queryClient.clear();
    setup();
    Object.defineProperty(URL, "createObjectURL", {
      configurable: true,
      value: vi.fn(() => "blob:export"),
    });
    Object.defineProperty(URL, "revokeObjectURL", {
      configurable: true,
      value: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    let sent: unknown;
    server.use(
      http.post(
        "/api/forms/definitions/:id/records/export",
        async ({ request }) => {
          sent = await request.json();
          return new HttpResponse(new Uint8Array([80, 75]), {
            headers: {
              "content-type":
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
              "content-disposition": "attachment; filename*=UTF-8''TEST.xlsx",
            },
          });
        },
      ),
    );
    renderRouteWithProviders(
      `/formularios/${responseFormId}/respuestas?columns=none`,
    );
    await screen.findByRole("table");
    await userEvent.click(
      screen.getByRole("button", { name: "Exportar a Excel" }),
    );
    const dialog = await screen.findByRole("dialog");
    await pickOption(within(dialog).getByRole("button", { name: /^Columnas / }), /Solo las visibles/);
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Exportar a Excel" }),
    );
    await waitFor(() =>
      expect(sent).toMatchObject({
        columns: [],
        filter: { page: 1, pageSize: 20 },
      }),
    );
    await waitFor(() =>
      expect(notify).toHaveBeenCalledWith(
        expect.objectContaining({ kind: "success" }),
      ),
    );
  });
  it("disables export while the visible total belongs to the previous filters", async () => {
    setup();
    let release: (() => void) | undefined;
    const requested = vi.fn();
    server.use(http.post("/api/forms/definitions/:id/records/search", async ({ request }) => {
      const body = await request.json() as { search?: string };
      if (body.search) { requested(); await new Promise<void>(resolve => { release = resolve; }); }
      return HttpResponse.json(responseSheetFixture());
    }));
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas`);
    await screen.findByRole("table");
    await userEvent.type(screen.getByRole("searchbox", { name: "Buscar en textos largos" }), "new");
    await waitFor(() => expect(requested).toHaveBeenCalled());
    expect(screen.getByRole("button", { name: "Exportar a Excel" })).toBeDisabled();
    await act(async () => release?.());
    await waitFor(() => expect(screen.getByRole("button", { name: "Exportar a Excel" })).toBeEnabled());
  });
  it("retains the export wait after closing and reopening the dialog", async () => {
    setup();
    server.use(http.post("/api/forms/definitions/:id/records/export", () => HttpResponse.json({ code: "Test.Wait", retryAfter: 60 }, { status: 429 })));
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas`);
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "Exportar a Excel" }));
    let dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Exportar a Excel" }));
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Exportar a Excel" })).toHaveAttribute("aria-disabled", "true"));
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await userEvent.click(screen.getByRole("button", { name: "Exportar a Excel" }));
    dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByRole("button", { name: "Exportar a Excel" })).toHaveAttribute("aria-disabled", "true");
    expect(within(dialog).getByRole("button", { name: "Exportar a Excel" })).toHaveAccessibleDescription(/^Esperá [0-9]+ segundos para volver a intentar\.$/);
  });
  it("closes a denied export and preserves the readable sheet", async () => {
    setup();
    server.use(http.post("/api/forms/definitions/:id/records/export", () => HttpResponse.json({ code: "Forms.Record.Forbidden" }, { status: 403 })));
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas`);
    await screen.findByRole("table");
    await userEvent.click(screen.getByRole("button", { name: "Exportar a Excel" }));
    const dialog = await screen.findByRole("dialog");
    await userEvent.click(within(dialog).getByRole("button", { name: "Exportar a Excel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "TEST-000002" })).toBeInTheDocument();
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ message: "Ya no tenés permiso para exportar respuestas." }));
  });
  it("does not request responses without read permission", async () => {
    setup([]);
    const requested = vi.fn();
    server.use(
      http.post("/api/forms/definitions/:id/records/search", () => {
        requested();
        return HttpResponse.json(responseSheetFixture());
      }),
    );
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas`);
    await screen.findByRole("heading", { name: /permiso/i });
    expect(requested).not.toHaveBeenCalled();
  });
  it("treats a missing response as unavailable without an operational notification", async () => {
    setup();
    server.use(
      http.get("/api/forms/records/:id", () =>
        HttpResponse.json({ code: "Forms.Record.NotFound" }, { status: 404 }),
      ),
    );
    renderRouteWithProviders(
      `/formularios/${responseFormId}/respuestas/${responseRecordId}`,
    );
    await screen.findByRole("heading", {
      name: "No encontramos esa respuesta o no está disponible",
    });
    expect(notify).not.toHaveBeenCalled();
  });

it("keeps one workflow read notification in the detail without repeating its cause in history", async () => {
  setup(["formrecords.read", "formrules.manage"]);
  server.use(http.get("/api/forms/records/:id/workflow", () => HttpResponse.json({ code: "Test.Workflow", detail: "No pudimos leer este seguimiento." }, { status: 400 })));
  renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
  await waitFor(() => expect(notify).toHaveBeenCalledOnce());
  expect(vi.mocked(notify).mock.calls[0][0]).toMatchObject({ kind: "error", message: "No pudimos leer este seguimiento." });
  const history = activity;
  expect(history.queryByText("No pudimos leer este seguimiento.")).not.toBeInTheDocument();
  expect(history.getByRole("button", { name: "Reintentar" })).toBeInTheDocument();
});

  it.each(["Approved", "Rejected"] as const)("keeps the same detail decision panel and focuses its confirmed %s result", async decision => {
    const { fixture } = setupDetailDecision();
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const responseView = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));
    const panel = await screen.findByRole("region", { name: "Detalle de la respuesta" });
    const summaryElement = (await responseView.findByText("Supervisión")).closest("[tabindex='-1']")!;
    const controls = within(summaryElement as HTMLElement);
    const actions = within(panel);
    await actions.findByRole("button", { name: "Aprobar" });
    if (decision === "Rejected") {
      await userEvent.click(actions.getByRole("button", { name: "Rechazar" }));
      const reject = within(await screen.findByRole("dialog", { name: "Rechazar TEST-000002" }));
      await userEvent.type(reject.getByRole("textbox", { name: /Motivo/ }), "Revisá la firma");
      await userEvent.click(reject.getByRole("button", { name: "Rechazar" }));
    } else await approveAndConfirm(actions);
    await waitFor(() => expect(fixture.workflowReads).toBe(2));
    expect(panel).toBeInTheDocument();
    expect(within(summaryElement.closest("li")!).getByRole("heading", { name: decision === "Approved" ? "Aprobada" : "Rechazada", level: 3 })).toBeInTheDocument();
    const summary = controls.getByText("Supervisión").closest("[tabindex='-1']");
    await waitFor(() => expect(summary).toHaveFocus());
    expect(summary).toHaveAccessibleName(decision === "Approved" ? "Aprobada" : "Rechazada");
    expect(controls.getByText(/Luz/)).toBeInTheDocument();
    expect(controls.queryByRole("button", { name: "Aprobar" })).not.toBeInTheDocument();
    expect(fixture.writes).toEqual([{ expectedRevision: 1, decision, ...(decision === "Rejected" ? { reason: "Revisá la firma" } : {}) }]);
    expect(notify).toHaveBeenCalledOnce();
    expect(vi.mocked(notify).mock.calls[0][0]).toMatchObject({ kind: "success", message: decision === "Approved" ? "Respuesta aprobada." : "Respuesta rechazada." });
  });
  // DOC7-A: a decision changes what the dashboard adds up, as it changes the sheet.
  it("reads the dashboard in sight again after a decision on the response beside it", async () => {
    const { fixture } = setupDetailDecision();
    let dashboards = 0;
    server.use(http.post("/api/forms/definitions/:id/dashboard/search", async ({ request }) => {
      dashboards++;
      const { period } = await request.json() as { period: FormDashboard["period"] };
      return HttpResponse.json({ ...dashboardFixture(), period });
    }));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId + "?view=dashboard");
    await screen.findByRole("region", { name: "Números" }, { timeout: 10_000 });
    expect(dashboards).toBe(1);

    await approveAndConfirm(within(await screen.findByRole("region", { name: "Detalle de la respuesta" })));
    await waitFor(() => expect(fixture.writes).toHaveLength(1));
    await waitFor(() => expect(dashboards).toBe(2));
  }, 20_000);
  it("keeps a conflicting detail decision visible and focuses the authoritative result after one rejection attempt", async () => {
    const { fixture, complete } = setupDetailDecision();
    server.use(http.post("/api/forms/approvals/:id/decisions", async ({ request }) => { fixture.writes.push(await request.json()); complete("Rejected", "Rocío", "La visita ya fue evaluada."); return HttpResponse.json({ code: "Forms.Approval.RevisionConflict", detail: "Otra persona ya decidió." }, { status: 409 }); }));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const responseView = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));
    const panel = await screen.findByRole("region", { name: "Detalle de la respuesta" });
    await userEvent.click(await screen.findByRole("button", { name: "Rechazar" }));
    const reject = within(await screen.findByRole("dialog", { name: "Rechazar TEST-000002" }));
    await userEvent.type(reject.getByRole("textbox", { name: /Motivo/ }), "Mi motivo sin confirmar");
    await userEvent.click(reject.getByRole("button", { name: "Rechazar" }));
    await waitFor(() => expect(fixture.workflowReads).toBe(2));
    expect(panel).toBeInTheDocument();
    const result = within((await responseView.findByText("Supervisión")).closest("[tabindex='-1']")! as HTMLElement);
    expect(await result.findByText(/Rocío/)).toBeInTheDocument();
    expect(result.getByText("La visita ya fue evaluada.")).toBeInTheDocument();
    expect(result.getByText("La aprobación cambió. Se actualizó con la decisión vigente.")).toBeInTheDocument();
    await waitFor(() => expect(result.getByText("Supervisión").closest("[tabindex='-1']")).toHaveFocus());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fixture.writes).toEqual([{ expectedRevision: 1, decision: "Rejected", reason: "Mi motivo sin confirmar" }]);
    expect(notify).toHaveBeenCalledOnce();
    expect(vi.mocked(notify).mock.calls[0][0]).toMatchObject({ kind: "error", message: "Otra persona ya decidió." });
  });
  it("retains the detail rejection reason and its panel after a network failure without another POST", async () => {
    const { fixture } = setupDetailDecision();
    server.use(http.post("/api/forms/approvals/:id/decisions", async ({ request }) => { fixture.writes.push(await request.json()); return HttpResponse.error(); }));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const panel = await screen.findByRole("region", { name: "Detalle de la respuesta" });
    await userEvent.click(await screen.findByRole("button", { name: "Rechazar" }));
    const reject = within(await screen.findByRole("dialog", { name: "Rechazar TEST-000002" }));
    await userEvent.type(reject.getByRole("textbox", { name: /Motivo/ }), "Mi motivo conservado");
    await userEvent.click(reject.getByRole("button", { name: "Rechazar" }));
    await waitFor(() => expect(notify).toHaveBeenCalledOnce());
    expect(panel).toBeInTheDocument();
    expect(reject.getByRole("textbox", { name: /Motivo/ })).toHaveValue("Mi motivo conservado");
    expect(reject.getByRole("button", { name: "Rechazar" })).toBeEnabled();
    expect(fixture.task.state).toBe("Open");
    expect(fixture.writes).toEqual([{ expectedRevision: 1, decision: "Rejected", reason: "Mi motivo conservado" }]);
    expect(screen.queryByText("Respuesta rechazada.")).not.toBeInTheDocument();
  });

  it("keeps one decision owner in its approval moment and preserves the resolved status", async () => {
    const { fixture } = setupDetailDecision();
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const responseView = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));
    const title = await screen.findByRole("heading", { name: "TEST-000002", level: 2 });
    const header = within((await responseView.findByText("Supervisión")).closest("li")!);
    expect(await header.findByRole("heading", { name: "Por aprobar", level: 3 })).toBeInTheDocument();
    await header.findByRole("button", { name: "Aprobar" });
    expect(header.getAllByText("Por aprobar")).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Aprobar" })).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: "Rechazar" })).toHaveLength(1);
    const panel = await screen.findByRole("region", { name: "Detalle de la respuesta" });
    expect(within(title.closest("header")!).queryByRole("button", { name: "Aprobar" })).not.toBeInTheDocument();
    await approveAndConfirm(header);
    await header.findByRole("heading", { name: "Aprobada", level: 3 });
    expect(header.queryByRole("button", { name: "Aprobar" })).not.toBeInTheDocument();
    await waitFor(() => expect(within(panel).getByText("Supervisión").closest("[tabindex='-1']")).toHaveFocus());
    expect(fixture.writes).toEqual([{ expectedRevision: 1, decision: "Approved" }]);
  });
  it("keeps the confirmed moment and header status when the workflow refresh fails after approval", async () => {
    setupDetailDecision();
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const panel = await screen.findByRole("region", { name: "Detalle de la respuesta" });
    await within(panel).findByRole("button", { name: "Aprobar" });
    const moment = within(panel).getByText("Supervisión").closest("li")!;
    expect(moment).toHaveAttribute("data-moment-state", "pending");
    const previous = structuredClone(queryClient.getQueryCache().findAll({ predicate: query => query.queryKey[0] === "form-responses" && query.queryKey[2] === "workflow" })[0].state.data) as ResponseWorkflow;
    let release: (() => void) | undefined;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let reads = 0;
    server.use(http.get("/api/forms/records/:id/workflow", async () => {
      reads++;
      if (reads === 1) { await gate; return HttpResponse.json(previous); }
      return HttpResponse.json({ code: "General.Unexpected", traceId: "moment-refresh" }, { status: 500 });
    }));
    await act(async () => { void queryClient.invalidateQueries({ predicate: query => query.queryKey[0] === "form-responses" && query.queryKey[2] === "workflow" }); });
    await waitFor(() => expect(reads).toBe(1));
    await approveAndConfirm(within(panel));
    await within(moment).findByRole("heading", { name: "Aprobada", level: 3 });
    await waitFor(() => expect(reads).toBe(2));
    await act(async () => release?.());
    await waitFor(() => expect(moment).toHaveAttribute("data-moment-state", "completed"));
    const title = within(panel).getByRole("heading", { name: "TEST-000002" });
    expect(within(title.closest("header")!).getByText("Aprobada")).toHaveAttribute("data-variant", "success");
    expect(within(moment).queryByRole("button", { name: "Aprobar" })).not.toBeInTheDocument();
    expect(within(moment).getByText(/Luz/)).toBeInTheDocument();
    expect(within(panel).queryByRole("heading", { name: "Al aprobarla" })).not.toBeInTheDocument();
  });
  it("does not revive a private workflow or refresh after closing during decision observation", async () => {
    const { fixture } = setupDetailDecision();
    const { router } = renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    await screen.findByRole("button", { name: "Aprobar" });
    let release: (() => void) | undefined;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let observing = false;
    const original = queryClient.cancelQueries.bind(queryClient);
    const cancellation = vi.spyOn(queryClient, "cancelQueries").mockImplementation((filters, options) => {
      if (filters?.exact && filters.queryKey?.[2] === "workflow") { observing = true; return gate.then(() => original(filters, options)); }
      return original(filters, options);
    });
    try {
      await approveAndConfirm();
      await waitFor(() => expect(observing).toBe(true));
      await userEvent.click(screen.getByRole("button", { name: "Cerrar" }));
      await waitFor(() => expect(router.state.location.pathname).toBe("/formularios/" + responseFormId + "/respuestas"));
      await waitFor(() => expect(queryClient.getQueryCache().findAll({ predicate: query => query.queryKey[0] === "form-responses" && query.queryKey[2] === "workflow" })).toHaveLength(0));
      await act(async () => release?.());
      expect(queryClient.getQueryCache().findAll({ predicate: query => query.queryKey[0] === "form-responses" && query.queryKey[2] === "workflow" })).toHaveLength(0);
      expect(fixture.workflowReads).toBe(1);
    } finally { cancellation.mockRestore(); release?.(); }
  });
  it("keeps an own decision disabled in its approval moment with its reason in the existing panel", async () => {
    const { fixture } = setupDetailDecision();
    fixture.task = { ...fixture.task, canDecide: false, cannotDecideReason: "OwnResponse" };
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const responseView = within(await screen.findByRole("region", { name: "Detalle de la respuesta" }));
    const header = within((await responseView.findByText("Supervisión")).closest("li")!);
    expect(await header.findByRole("button", { name: "Aprobar" })).toHaveAttribute("aria-disabled", "true");
    expect(header.getByRole("button", { name: "Rechazar" })).toHaveAttribute("aria-disabled", "true");
    // The reason is the help of each disabled button, not a text under them.
    for (const name of ["Aprobar", "Rechazar"]) expect(header.getByRole("button", { name })).toHaveAccessibleDescription("No podés aprobar ni rechazar tu propia respuesta.");
    expect(fixture.writes).toEqual([]);
  });
  it("groups observed workflow moments with UTC ordered record events and one approval request", async () => {
    setup(["formrecords.read"]);
    const detail = responseDetailFixture();
    // Out of order on purpose; the notice to whoever loaded it, after the save, as it happens (O56).
    detail.history = [
      { kind: "Saved", atUtc: "2026-10-16T12:00:30Z", actor: null },
      { kind: "Sent", atUtc: "2026-10-16T11:59:00Z", actor: detail.actor },
      { kind: "Submitted", atUtc: "2026-10-16T12:00:00Z", actor: detail.actor },
    ];
    const makeAction = (kind: ResponseAction["kind"], atUtc: string): ResponseAction => ({ id: crypto.randomUUID(), ruleId: approvalTaskId, kind, event: kind === "GeneratePdf" ? "Approved" : "Received", order: 0, revision: 0, state: "Completed", reasonCode: null, reason: null, canConsult: false, canRetry: false, recipients: [], createdAtUtc: atUtc, updatedAtUtc: atUtc, completedAtUtc: atUtc });
    const payload: ResponseWorkflow = { ...responseWorkflowFixture(), recordState: "Approved", task: { id: approvalTaskId, roleId: approvalTaskId, roleName: "Supervisión", requestedAtUtc:"2026-10-16T12:03:00Z", revision: 2, state: "Approved", decidedAtUtc: "2026-10-16T12:04:00Z", decidedBy: { userId: currentUser.id, displayName: "Luz" }, reason: null }, actions: [makeAction("GeneratePdf", "2026-10-16T12:05:00Z"), makeAction("NotifyAuthor", "2026-10-16T12:01:00Z"), makeAction("RequestApproval", "2026-10-16T12:03:00Z")] };
    server.use(http.get("/api/forms/records/:id", () => HttpResponse.json(detail)), http.get("/api/forms/records/:id/workflow", () => HttpResponse.json(payload)));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
    const history = activity;
    await history.findByText("Armar el PDF");
    // The moments are bands (board TL3-A): the response and what was done on receipt share «Al recibirla», in the order
    // they happened.
    const moments = history.getAllByRole("list")[0];
    expect(Array.from(moments.children).map(row => document.getElementById(row.getAttribute("aria-labelledby")!)?.textContent)).toEqual(["Al recibirla", "Aprobación", "Al aprobarla"]);
    const received = within(history.getByRole("listitem", { name: "Al recibirla" }));
    expect(received.getAllByRole("time").map(time => time.getAttribute("datetime"))).toEqual(["2026-10-16T11:59:00Z", "2026-10-16T12:00:00Z", "2026-10-16T12:00:30Z", "2026-10-16T12:01:00Z"]);
    expect(history.getAllByRole("time").map(time => time.getAttribute("datetime"))).toEqual(["2026-10-16T11:59:00Z", "2026-10-16T12:00:00Z", "2026-10-16T12:00:30Z", "2026-10-16T12:01:00Z", "2026-10-16T12:03:00Z", "2026-10-16T12:04:00Z", "2026-10-16T12:05:00Z"]);
    expect(history.getAllByText("Se pidió aprobación")).toHaveLength(1);
    expect(history.getAllByText("Rol Supervisión")).toHaveLength(1);
    expect(history.getAllByText("Armar el PDF")).toHaveLength(1);
  });
  it("shows provider receipts separately from human resolution without inventing delivery", async () => {
    setup(["formrecords.read"]);
    const deliveredAtUtc = "2026-10-17T12:05:00Z";
    const readAtUtc = "2026-10-17T12:08:00Z";
    const payload = roleWorkflow(approvalTaskId, [recipientFixture({ state: "Accepted", canReview: false, canRetry: false, deliveredAtUtc, readAtUtc }), recipientFixture({ user: { userId: approvalTaskId, displayName: "Ana" }, state: "Accepted", canReview: false, canRetry: false, review: { wasSent: true, reviewedAtUtc: "2026-10-17T12:03:00Z", reviewedBy: { userId: currentUser.id, displayName: "Luz" } } })], "Completed");
    server.use(http.get("/api/forms/records/:id/workflow", () => HttpResponse.json(payload)));
    renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas/" + responseRecordId);
    const activity = await openResponseActivity();
    // The receipts of WhatsApp are the state of each person's row (VF2-A): the last one, «Leído», once.
    const [provider, human] = (await activity.findAllByRole("heading", { name: "Se avisó" })).map(heading => within(activityRow(heading)));
    expect(provider.getByText("Juan")).toBeInTheDocument();
    expect(provider.getByText("Leído")).toBeInTheDocument();
    expect(provider.queryByText("Entregado")).not.toBeInTheDocument();
    expect(human.getByText("Ana")).toBeInTheDocument();
    expect(human.getByText("Enviado")).toBeInTheDocument();
    expect(human.queryByText("Leído")).not.toBeInTheDocument();
    // The human review is a row of its own, with its (i): it does not confirm the delivery.
    const review = within(activityRow(activity.getByRole("heading", { name: "Se indicó que salió" })));
    expect(review.getByText("Luz")).toBeInTheDocument();
    expect(review.getByText("Revisión humana: no confirma la entrega de WhatsApp.")).toBeInTheDocument();
  });

});


it("filters multi choices through anyOf while keeping their column unsortable", async () => {
  setup();
  const sheet = responseSheetFixture();
  const single = sheet.columns.find(column => column.type === "choice")!;
  const options = [
    { id: "01990000-0000-7000-8000-000000000911", label: "Frío" },
    { id: "01990000-0000-7000-8000-000000000912", label: "Ruido" },
  ];
  single.type = "multiChoice"; single.label = "Fallas"; single.options = options;
  for (const row of sheet.records.items) {
    const cell = row.cells.find(cell => cell.fieldId === single.fieldId)!;
    cell.type = "multiChoice"; cell.state = "Answered";
    cell.value = [...options].reverse().map(option => ({ choiceId: option.id, label: option.label }));
  }
  const requests: unknown[] = [];
  server.use(http.post("/api/forms/definitions/:id/records/search", async ({ request }) => { requests.push(await request.json()); return HttpResponse.json(sheet); }),
    http.post("/api/forms/definitions/:id/records/filter-counts/search", () => HttpResponse.json({
      items: options.map(option => ({ ...option, count: 2 })), page: 1, pageSize: 20, totalCount: 2, totalPages: 1, hasPrevious: false, hasNext: false,
    })));
  renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas");
  const header = await screen.findByRole("columnheader", { name: "Fallas" });
  expect(within(header).queryByRole("button")).not.toBeInTheDocument();
  expect(screen.getAllByText("Ruido, Frío", { exact: true })).toHaveLength(sheet.records.items.length);
  // The first question to choose from is not a filter of its own over the sheet anymore: it is in «Filtros» (board PL1-A).
  expect(screen.queryByRole("button", { name: "Fallas" })).not.toBeInTheDocument();
  const dialog = await openFilters("Fallas");
  await openFacet(dialog, "Fallas");
  await userEvent.click(await screen.findByRole("option", { name: "Frío" }));
  await waitFor(() => expect(requests).toContainEqual(expect.objectContaining({ conditions: [{ fieldId: single.fieldId, operator: "anyOf", values: [options[0]!.id] }] })));
  await userEvent.keyboard("{Escape}");
  expect(screen.getByRole("button", { name: "Filtros 1" })).toBeInTheDocument();
  expect(await screen.findByText("Fallas: alguna de Frío", { exact: true })).toBeInTheDocument();
  expect(requests.every(body => (body as { sortFieldId?: string }).sortFieldId !== single.fieldId)).toBe(true);
});

// A catalog question's column has no options (board PL2-A): the chip and the closed combo name the option with the name the
// sheet remembers from when it was chosen, also after closing and opening «Filtros» again.
it("names a catalog option in its chip and in its closed combo", async () => {
  setup();
  const sheet = responseSheetFixture();
  const article = sheet.columns.find(column => column.type === "choice")!;
  article.label = "Artículo"; article.options = [];
  const bleach = "01990000-0000-7000-8000-000000000932";
  server.use(http.post("/api/forms/definitions/:id/records/search", () => HttpResponse.json(sheet)),
    http.post("/api/forms/definitions/:id/records/filter-counts/search", () => HttpResponse.json({
      items: [{ id: bleach, label: "Lavandina 2 L", count: 3 }], page: 1, pageSize: 20, totalCount: 1, totalPages: 1, hasPrevious: false, hasNext: false,
    })));
  renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas");
  await screen.findByRole("table");
  const dialog = await openFilters("Artículo");
  await openFacet(dialog, "Artículo");
  await userEvent.click(await screen.findByRole("option", { name: "Lavandina 2 L" }));
  expect(await screen.findByText("Artículo: Lavandina 2 L", { exact: true })).toBeInTheDocument();
  await userEvent.keyboard("{Escape}");
  const reopened = await openFilters("Artículo con filtro");
  expect(within(reopened).getByRole("button", { name: "Artículo Lavandina 2 L" })).toBeInTheDocument();
});

// The subcolumn of a question of one option orders like any column (OT1-C), in FormResponsesPage.sort.test.tsx.
it("shows sealed data subcolumns without requiring catalog permission", async () => {
  setup(["formrecords.read", "formrecords.export"]);
  const sheet = responseSheetFixture(); const question = sheet.columns.find(column => column.type === "choice")!;
  const extra = { fieldId: "01990000-0000-7000-8000-000000000081", key: "tax", label: "CUIT histórico", type: "text" as const, role: "data" as const };
  question.fields = [extra]; const choice = sheet.records.items[0]!.cells.find(cell => cell.type === "choice")!;
  choice.value = { choiceId: "01990000-0000-7000-8000-000000000082", label: "Proveedor histórico", catalogId: "01990000-0000-7000-8000-000000000083", fields: [{ fieldId: extra.fieldId, label: extra.label, type: extra.type, role: extra.role, value: "30-71234567-8" }] };
  server.use(http.post("/api/forms/definitions/:id/records/search", () => HttpResponse.json(sheet)));
  renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas");
  expect(await screen.findByRole("columnheader", { name: "Modalidad · CUIT histórico" })).toBeInTheDocument();
  expect(screen.getByText("30-71234567-8")).toBeInTheDocument();
});

it("aligns the numbers of the sheet to the right, a catalog's subcolumn included", async () => {
  setup(["formrecords.read"]);
  const sheet = responseSheetFixture(); const question = sheet.columns.find(column => column.type === "choice")!;
  const days = { fieldId: "01990000-0000-7000-8000-000000000084", key: "days", label: "Plazo", type: "integer" as const, role: "data" as const };
  question.fields = [days]; const [first] = sheet.records.items;
  first!.cells.find(cell => cell.type === "decimal")!.value = "1500.5";
  first!.cells.find(cell => cell.type === "choice")!.value = { choiceId: "01990000-0000-7000-8000-000000000085", label: "Proveedor Norte", catalogId: "01990000-0000-7000-8000-000000000086", fields: [{ fieldId: days.fieldId, label: days.label, type: days.type, role: days.role, value: "30" }] };
  server.use(http.post("/api/forms/definitions/:id/records/search", () => HttpResponse.json(sheet)));
  renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas");
  const header = await screen.findByRole("columnheader", { name: "Modalidad · Plazo" });
  const table = screen.getByRole("table");
  for (const numeric of [header, within(table).getByRole("columnheader", { name: "Importe" }), within(table).getByRole("cell", { name: "1.500,5" }), within(table).getByRole("cell", { name: "30" })])
    expect(numeric).toHaveClass("text-right");
  for (const text of [within(table).getByRole("columnheader", { name: "Observaciones" }), within(table).getByRole("columnheader", { name: "Modalidad" }), within(table).getByRole("cell", { name: "Proveedor Norte" })])
    expect(text).not.toHaveClass("text-right");
});

it("shows who loaded and the channel, and filters by the app channel without putting it in the URL", async () => {
  setup();
  const bodies: { enteredInApp?: boolean | null }[] = [];
  server.use(http.post("/api/forms/definitions/:id/records/search", async ({ request }) => {
    const body = (await request.json()) as { enteredInApp?: boolean | null };
    bodies.push(body);
    const sheet = responseSheetFixture();
    sheet.records.items = sheet.records.items.map((row, index) => ({ ...row, channel: index === 0 ? "app" : "phone" }));
    if (body.enteredInApp) sheet.records.items = sheet.records.items.filter(row => row.channel === "app");
    return HttpResponse.json(sheet);
  }));
  const { router } = renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas");
  const table = await screen.findByRole("table");
  await within(table).findByRole("link", { name: "TEST-000002" });
  expect(within(table).getByRole("columnheader", { name: "Cargó" })).toBeVisible();
  expect(within(table).getByRole("columnheader", { name: "Canal" })).toBeVisible();
  expect(within(within(table).getByRole("link", { name: "TEST-000002" }).closest("tr")!).getByText("App")).toBeVisible();
  expect(within(within(table).getByRole("link", { name: "TEST-000001" }).closest("tr")!).getByText("WhatsApp")).toBeVisible();
  // «Canal» is the only piece to choose with the button of the bar (DS1-A): «Todos los canales» first, then App and WhatsApp.
  const channel = screen.getByRole("button", { name: "Canal Todos los canales" });
  await act(async () => { channel.focus(); });
  await userEvent.keyboard("{Enter}");
  const channels = within(await screen.findByRole("listbox", { name: "Canal" }));
  expect(channels.getAllByRole("option").map(option => option.textContent)).toEqual(["Todos los canales", "App", "WhatsApp"]);
  await userEvent.click(channels.getByRole("option", { name: "App" }));
  await waitFor(() => expect(bodies.at(-1)?.enteredInApp).toBe(true));
  await waitFor(() => expect(within(table).queryByRole("link", { name: "TEST-000001" })).not.toBeInTheDocument());
  expect(screen.getByRole("button", { name: "Canal App" })).toBeInTheDocument();
  expect(router.state.location.search).not.toContain("App");
  await userEvent.click(screen.getByRole("button", { name: "Quitar filtro: Canal: App" }));
  await waitFor(() => expect(bodies.at(-1)?.enteredInApp).toBeUndefined());
  expect(screen.getByRole("button", { name: "Canal Todos los canales" })).toBeInTheDocument();
});

// Whoever only completes forms sees the same sheet with only what they loaded (CW6-C): the server narrows it, and the sheet
// leaves out «Cargó» and the Excel while keeping «Agregar respuesta».
it("shows whoever only completes forms the sheet of their own without Cargó nor the Excel", async () => {
  setup(["formrecords.create"]);
  renderRouteWithProviders("/formularios/" + responseFormId + "/respuestas");
  const table = await screen.findByRole("table");
  await within(table).findByRole("link", { name: "TEST-000002" });
  expect(within(table).queryByRole("columnheader", { name: "Cargó" })).not.toBeInTheDocument();
  expect(within(table).getByRole("columnheader", { name: "Canal" })).toBeVisible();
  expect(screen.getAllByRole("button", { name: "Agregar respuesta" }).length).toBeGreaterThan(0);
  expect(screen.queryByRole("button", { name: "Exportar a Excel" })).not.toBeInTheDocument();
});

describe("response sheet waits and empty states", () => {
  // Searching keeps the previous rows dimmed and out of reach under a running line (board LC2-A).
  it("dims the previous rows while a search reads", async () => {
    setup();
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    server.use(http.post("/api/forms/definitions/:id/records/search", async ({ request }) => {
      const body = (await request.json()) as { search?: string };
      if (body.search) await gate;
      return HttpResponse.json(responseSheetFixture());
    }));
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas`);
    expect((await screen.findByRole("link", { name: "TEST-000002" })).closest("[inert]")).toBeNull();
    await userEvent.type(screen.getByRole("searchbox", { name: "Buscar en textos largos" }), "completo");
    await waitFor(() => expect(screen.getByRole("link", { name: "TEST-000002" }).closest("[inert]")).not.toBeNull());
    await act(async () => release());
    await waitFor(() => expect(screen.getByRole("link", { name: "TEST-000002" }).closest("[inert]")).toBeNull());
  });

  // An empty sheet does not explain how responses arrive (decision of 2026-10-31): its title and, to whoever loads, the way to add one.
  it("names an empty sheet with its title and offers Agregar respuesta to whoever loads", async () => {
    setup(["formrecords.read", "formrecords.create"]);
    const empty = responseSheetFixture();
    empty.records = { ...empty.records, items: [], totalCount: 0, totalPages: 0, hasNext: false, hasPrevious: false };
    server.use(http.post("/api/forms/definitions/:id/records/search", () => HttpResponse.json(empty)));
    const { router } = renderRouteWithProviders(`/formularios/${responseFormId}/respuestas`);
    expect(await screen.findByRole("heading", { name: "Todavía no hay respuestas" })).toBeVisible();
    expect(screen.queryByText(/Mandá este formulario/)).not.toBeInTheDocument();
    const add = screen.getAllByRole("button", { name: "Agregar respuesta" });
    expect(add).toHaveLength(2);
    await userEvent.click(add[1]);
    await waitFor(() => expect(router.state.location.pathname).toBe(`/formularios/${responseFormId}/respuestas/nueva`));
  });

  it("names an empty sheet with its title only to whoever cannot load", async () => {
    setup(["formrecords.read"]);
    const empty = responseSheetFixture();
    empty.records = { ...empty.records, items: [], totalCount: 0, totalPages: 0, hasNext: false, hasPrevious: false };
    server.use(http.post("/api/forms/definitions/:id/records/search", () => HttpResponse.json(empty)));
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas`);
    expect(await screen.findByRole("heading", { name: "Todavía no hay respuestas" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Agregar respuesta" })).not.toBeInTheDocument();
  });

  it("names a filtered empty sheet with its title and Limpiar todo, without an instruction", async () => {
    setup();
    server.use(http.post("/api/forms/definitions/:id/records/search", async ({ request }) => {
      const body = (await request.json()) as { search?: string };
      const sheet = responseSheetFixture();
      return HttpResponse.json(body.search ? { ...sheet, records: { ...sheet.records, items: [], totalCount: 0, totalPages: 0, hasNext: false, hasPrevious: false } } : sheet);
    }));
    renderRouteWithProviders(`/formularios/${responseFormId}/respuestas`);
    await screen.findByRole("link", { name: "TEST-000002" });
    await userEvent.type(screen.getByRole("searchbox", { name: "Buscar en textos largos" }), "inexistente");
    expect(await screen.findByRole("heading", { name: "Ninguna respuesta coincide" })).toBeVisible();
    expect(screen.queryByText(/Cambiá o limpiá/)).not.toBeInTheDocument();
    // «Limpiar todo» of the empty state clears the private filter, which would otherwise stay for this form.
    const clear = screen.getAllByRole("button", { name: "Limpiar todo" });
    expect(clear).toHaveLength(2);
    await userEvent.click(clear[1]);
    expect(await screen.findByRole("link", { name: "TEST-000002" })).toBeInTheDocument();
  });
});
