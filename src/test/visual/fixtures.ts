import { createCatalogExtraFieldsFixtures } from "./catalogExtraFieldsFixtures";
import { createPersonDataVisualFixtures } from "./personDataFixtures";
import { createCatalogQuestionVisualFixtures } from "./catalogQuestionFixtures";
import { createFormResponseFullFixtures } from "./formResponseFullFixtures";
import { createFormOverviewVisualFixtures } from "./formOverviewFixtures";
import { createFormEntryVisualFixtures } from "./formEntryFixtures";
import { createPdfVisualFixtures } from "./pdfFixtures";
import { createApprovalVisualFixtures } from "./approvalFixtures";
import { createResponseVisualFixtures } from "./responseFixtures";
import { createCatalogFixtureStore } from "./catalogFixtures";
import budgetEsRaw from "../fixtures/forms-http/budget-http/es.json?raw";
import budgetEnRaw from "../fixtures/forms-http/budget-http/en.json?raw";
import rowsCheckRaw from "../fixtures/forms-http/rows/publication-check.json?raw";
import rowsMovedCheckRaw from "../fixtures/forms-http/rows/publication-check-moved.json?raw";
import { createChatFormFixtures } from "./chatFormFixtures";
import { createAssistantVisualFixtures } from "./assistantFixtures";
import { createArcaVisualFixtures } from "./arcaFixtures";
import { createAssistantAgentVisualFixtures } from "./assistantAgentFixtures";
import { createWhatsAppSettingsVisualFixtures } from "./whatsappSettingsFixtures";
import { createUsageVisualFixtures } from "./usageFixtures";
import { createReportVisualFixtures } from "./reportFixtures";
import { createExternalDatabasesVisualFixtures } from "./externalDatabasesFixtures";
import { createMcpVisualFixtures } from "./mcpFixtures";
import { createHelpdeskVisualFixtures } from "./helpdeskFixtures";
import { createChatAssistantVisualFixtures } from "./chatAssistantFixtures";
import { createChatDocumentVisualFixtures } from "./chatDocumentFixtures";
import { createChatSharedContentVisualFixtures } from "./chatSharedContentFixtures";
import { createChatLoadVisualFixtures } from "./chatLoadFixtures";
import { createFormFixtureStore } from "./formFixtures";
import { createMissingRequestVisualFixtures } from "./missingRequestFixtures";
import { createLibraryVisualFixtures } from "./libraryFixtures";
import { createDashboardVisualFixtures } from "./dashboardVisualFixtures";
import { createReceivedDocumentVisualFixtures } from "./receivedDocumentFixtures";
import { createDocumentFormProposalVisualFixtures } from "./documentFormProposalFixtures";
import { initialAppearance } from "@/shared/lib/appearance";
import type { CurrentUser } from "@/auth/useCurrentUser";
import type { UserDetail, UserFilterCounts, UserListItem } from "@/features/users/api/users";
import type { PermissionGroup } from "@/features/roles/api/roles";
import type { RoleListItem } from "@/shared/api/roles";
import type { SystemSettings } from "@/features/settings/api/settings";
import type { Chat, ChatMessage, Outgoing } from "@/features/whatsapp/api/chat";
import type { AiConnection, AiSaveRequest } from "@/features/artificial-intelligence/api/aiConnection";
import type { BusinessInformation, BusinessSaveRequest, BusinessChange } from "@/features/artificial-intelligence/api/businessInformation";
import { emptyBusinessDetails } from "@/features/artificial-intelligence/businessDetailsModel";
import { createFolderVisualFixtures } from "./folderFixtures";

// Datos ficticios estables, con los tipos de los contratos reales.
export function installVisualFixtures(language: "es" | "en", scenario: string | null) {
  const english = language === "en";
  const catalogExtraFieldsFixture = scenario?.startsWith("catalogs-extra-fields") ? createCatalogExtraFieldsFixtures(language, scenario) : undefined;
  if (catalogExtraFieldsFixture) Object.assign(globalThis, { catalogExtraFieldsFixture });
  const personDataFixture = scenario?.startsWith("person-data") ? createPersonDataVisualFixtures(language, scenario) : undefined;
  if (personDataFixture) Object.assign(globalThis, { personDataFixture });
  const catalogQuestionFixture = scenario?.startsWith("forms-catalog-fields") ? createCatalogQuestionVisualFixtures(language, scenario) : undefined;
  if (catalogQuestionFixture) Object.assign(globalThis, { catalogQuestionFixture });
  const formResponseFullFixture = scenario?.startsWith("responses-full") ? createFormResponseFullFixtures(language, scenario) : undefined;
  if (formResponseFullFixture) Object.assign(globalThis, { formResponseFullFixture });
  const formOverviewFixture = scenario?.startsWith("forms-overview") ? createFormOverviewVisualFixtures(language, scenario) : undefined;
  if (formOverviewFixture) Object.assign(globalThis, { formOverviewFixture });
  const formEntryFixture = scenario?.startsWith("entries") || scenario?.startsWith("responses-app") ? createFormEntryVisualFixtures(language, scenario!) : undefined;
  if (formEntryFixture) Object.assign(globalThis, { formEntryFixture });
  // DOC5-A: «Documentos recibidos», with its own permissions (who reviews, or only reads).
  const receivedDocumentFixture = scenario?.startsWith("documents") ? createReceivedDocumentVisualFixtures(language, scenario) : undefined;
  // DOC6: «Armar formulario con la IA», for whoever reviews documents and designs forms.
  const documentFormProposalFixture = scenario?.startsWith("document-form") ? createDocumentFormProposalVisualFixtures(language, scenario) : undefined;
  const pdfsFixture = scenario === "forms-pdf" || scenario === "responses-pdf" ? createPdfVisualFixtures() : undefined;
  if(pdfsFixture) Object.assign(globalThis,{pdfsFixture});
  const approvalsScenario = scenario?.startsWith("approvals-") || scenario === "responses-approval";
  const approvalsFixture = approvalsScenario ? createApprovalVisualFixtures(language) : undefined;
  if (approvalsFixture) Object.assign(globalThis,{ approvalsFixture });
  const responsesScenario = scenario?.startsWith("responses-") ?? false;
  const responseFixtures = responsesScenario && !formResponseFullFixture ? createResponseVisualFixtures(language, scenario!) : undefined;
  // DOC7-A: «Pagos de clientes», with the sheet that names its questions and the dashboard of the period asked.
  const dashboardFixture = scenario?.startsWith("responses-dashboard") ? createDashboardVisualFixtures(language) : undefined;
  if (responseFixtures) Object.assign(globalThis, { responseFixtures });
  const catalogQuestionsScenario = scenario?.startsWith("forms-catalog") ?? false;
  const catalogsScenario = (scenario?.startsWith("catalogs-") ?? false) || catalogQuestionsScenario;
  const catalogsFixture = catalogsScenario ? createCatalogFixtureStore(language, scenario!) : undefined;
  if (catalogsFixture) Object.assign(globalThis, { catalogsFixture });
  const chatFormsScenario = scenario?.startsWith("forms-chat-") ?? false;
  const chatFormsFixture = chatFormsScenario ? createChatFormFixtures(language, scenario!) : undefined;
  if (chatFormsFixture) Object.assign(globalThis,{chatFormsFixture});
  const formsScenario = !formOverviewFixture && !chatFormsScenario && (scenario?.startsWith("forms-") ?? false);
  const missingRequestFixture=scenario?.startsWith("forms-missing")?createMissingRequestVisualFixtures(language):undefined;
  const libraryFixture = scenario?.startsWith("forms-library") ? createLibraryVisualFixtures(language, scenario) : undefined;
  const formsFixture = catalogQuestionFixture?.forms ?? (formsScenario ? createFormFixtureStore(language, scenario!, language === "es" ? budgetEsRaw : budgetEnRaw,
    scenario === "forms-publication-rows-moved-http" ? rowsMovedCheckRaw : rowsCheckRaw) : undefined);
  if (formsFixture) Object.assign(globalThis, { formsFixture });
  const assistantScenario = scenario?.startsWith("assistant-") ?? false;
  // IA4: a forms page with «Armar con la IA» also answers Home, where the entry leads.
  const assistantEntryScenario = scenario?.endsWith("-assistant-entry") ?? false;
  const assistantFixture = assistantScenario || assistantEntryScenario ? createAssistantVisualFixtures(language, scenario!) : undefined;
  const roleGroupsScenario = scenario === "role-groups";
  // RO3-D (RO4 · 4): Soporte also manages and publishes forms, and both include «Ver formularios».
  const roleIncludedScenario = scenario === "role-included";
  const chatScenario = chatFormsScenario || scenario === "chat" || scenario === "chat-states" || scenario === "chat-history" || scenario === "chat-audio" || scenario === "chat-spreadsheet" || scenario === "chat-access" || scenario === "chat-legacy" || roleGroupsScenario;
  const aiScenario = scenario?.startsWith("ai-") ?? false;
  const arcaFixture = scenario?.startsWith("arca-") ? createArcaVisualFixtures(scenario) : undefined;
  // «Asistente» of the WhatsApp panel (AS1-A to AS5).
  const assistantAgentFixture = scenario?.startsWith("agent-") ? createAssistantAgentVisualFixtures(language, scenario) : undefined;
  // Configuración › WhatsApp (RC3-A), for whoever manages the settings.
  const whatsAppSettingsFixture = scenario?.startsWith("whatsapp-settings") ? createWhatsAppSettingsVisualFixtures(scenario) : undefined;
  // Configuración › Consumo (CO1-B): both zones, with the prices of the AI.
  const usageFixture = scenario === "usage" || scenario?.startsWith("usage-") ? createUsageVisualFixtures(language, scenario) : undefined;
  // Any report of the installation (ADR 0055): its screen and «Exportar».
  const reportFixture = scenario === "report" || scenario?.startsWith("report-") ? createReportVisualFixtures(language, scenario) : undefined;
  if (reportFixture) Object.assign(globalThis, { reportFixture });
  const externalDatabasesFixture = scenario?.startsWith("external-databases") ? createExternalDatabasesVisualFixtures(language, scenario) : undefined;
  const mcpFixture = scenario?.startsWith("mcp-") ? createMcpVisualFixtures(language, scenario) : undefined;
  // Soporte (SO1 to SO5): «Mis pedidos», «De todos» and the limits of the dialog, with the module installed.
  const helpdeskFixture = scenario === "helpdesk" || scenario?.startsWith("helpdesk-") ? createHelpdeskVisualFixtures(language, scenario) : undefined;
  // Casos del asistente in the chat (AS4): «Necesita una persona», the why of each answer, its lines and the text for the composer.
  const chatAssistantFixture = scenario === "chat-assistant-cases" ? createChatAssistantVisualFixtures(language) : undefined;
  if (chatAssistantFixture) Object.assign(globalThis, { chatAssistantFixture });
  // Task 8 of the documents in the chat (DOC2 and DOC4): a linked conversation with its documents and one without a linked account.
  const chatDocumentFixture = scenario === "chat-document" || scenario === "chat-document-rows" ? createChatDocumentVisualFixtures(language, scenario) : undefined;
  // W3 in the chat (UC2 to UC6): the location and the contact that bring the form back, the second response, and contacts without a form.
  const chatSharedContentFixture = scenario === "chat-shared-content" ? createChatSharedContentVisualFixtures(language) : undefined;
  const chatLoadFixture = scenario === "chat-load" ? createChatLoadVisualFixtures(language) : undefined;
  const businessScenario = (scenario?.startsWith("business-") ?? false) || roleGroupsScenario;
  // Mi perfil con el número verificado y Google (tablero PF1-A): el chat del número, sin vincular o vinculado. El
  // teléfono es inventado.
  const whatsappInstalled = scenario !== "profile-without-whatsapp" && scenario !== "forms-publication-without-channels";
  const administrationMenu = scenario === "administration-menu";
  const profileChat = scenario === "profile-without-whatsapp" || scenario?.startsWith("profile-chat") === true;
  const profile: CurrentUser = {
    id: "visual-test", displayName: "Ana Pérez", email: "ana@example.com", emailConfirmed: true,
    phoneNumber: profileChat ? "+5491155550123" : null, formattedPhoneNumber: profileChat ? "+54 9 11 5555-0123" : null,
    maskedPhoneNumber: profileChat ? "+54 9 11 •••• 0123" : null, phoneNumberConfirmed: profileChat,
    hasGoogleLogin: profileChat, culture: language, timeZoneId: "America/Argentina/Buenos_Aires",
    lastLoginAtUtc: "2026-09-18T12:00:00Z", roles: ["Admin"], revision: 1,
    // «responses-own»: whoever only completes forms reads the sheet of their own (board CW6-C).
    permissions: scenario === "responses-own" || scenario === "loads-folders" ? ["formrecords.create"] : scenario === "responses-catalog-fields" ? ["formrecords.read", "formrecords.export"] : scenario === "forms-chat-multiple" ? ["whatsapp.read", "formrecords.read"] : catalogQuestionFixture?.permissions ?? catalogExtraFieldsFixture?.permissions ?? personDataFixture?.permissions ?? formResponseFullFixture?.permissions ?? formOverviewFixture?.permissions ?? formEntryFixture?.permissions ?? receivedDocumentFixture?.permissions ?? documentFormProposalFixture?.permissions ?? [...(missingRequestFixture ? ["formcatalogs.read"] : []), ...(scenario?.startsWith("forms-lifecycle") ? ["formrecords.read"] : []), ...(scenario?.startsWith("forms-library-reading") ? ["formcatalogs.read", "formrecords.read"] : []), ...(scenario === "forms-lifecycle-suggestions" ? ["formsuggestions.manage"] : []), ...(scenario === "forms-pdf" ? ["formrules.manage"] : []), ...(approvalsScenario ? ["formapprovals.decide"] : []), ...(responsesScenario && scenario !== "responses-denied" ? ["formrecords.read", "whatsapp.read", ...(scenario?.startsWith("responses-app") ? ["formrecords.create"] : []), ...(scenario === "responses-workflow" || scenario === "responses-role-retry" ? ["formrules.manage"] : []), ...(scenario === "responses-read" ? [] : ["formrecords.export"])] : []), ...(catalogsScenario && scenario !== "catalogs-denied" && scenario !== "forms-catalog-no-read" ? (catalogQuestionsScenario || scenario === "catalogs-read" || scenario === "catalogs-filters-read") ? ["formcatalogs.read"] : ["formcatalogs.read", "formcatalogs.manage"] : []), ...(formsScenario && scenario !== "forms-denied" ? (scenario === "forms-read" || scenario === "forms-catalog-read") ? ["formtemplates.read"] : ["formtemplates.read", "formtemplates.manage", ...(scenario?.startsWith("forms-rules") ? ["formrules.manage"] : []), ...((scenario?.startsWith("forms-publication") || scenario?.startsWith("forms-languages-") || scenario?.startsWith("forms-lifecycle") || scenario?.startsWith("forms-conversation")) ? ["formtemplates.publish"] : [])] : []), ...(assistantScenario && scenario !== "assistant-denied" ? ["ai.assistant.use", "ai.read", "ai.business.read"] : []), ...(scenario?.startsWith("assistant-proposal") || scenario === "assistant-entries" ? ["formtemplates.read", "formtemplates.manage", "formcatalogs.read", "formcatalogs.manage"] : []), ...(assistantEntryScenario ? ["ai.assistant.use"] : []), ...(catalogsScenario ? [] : ["users.read", "users.manage", "roles.read", "roles.manage", "settings.manage"]), ...(chatScenario ? (scenario === "forms-chat-read" || scenario === "forms-chat-catalog-inactive-read") ? ["whatsapp.read"] : ["whatsapp.read", "whatsapp.send", "whatsapp.configureassistant"] : []), ...(scenario?.startsWith("forms-chat-actions") && scenario !== "forms-chat-actions-no-values" ? ["formrecords.read"] : []), ...(scenario?.startsWith("forms-chat-catalog") && scenario !== "forms-chat-catalog-no-values" ? ["formrecords.read"] : []), ...(aiScenario ? scenario === "ai-read" ? ["ai.read"] : ["ai.read", "ai.manage"] : []), ...(arcaFixture?.permissions ?? []),
      ...(businessScenario && scenario !== "business-denied" ? scenario === "business-read" ? ["ai.business.read"] : ["ai.business.read", "ai.business.manage"] : []),
      ...(assistantAgentFixture?.permissions ?? []),
      ...(usageFixture?.permissions ?? []),
      ...(administrationMenu ? ["ai.read", "ai.business.read", "arca.read", "externaldatabases.read", "mcp.read"] : []),
      ...(helpdeskFixture?.permissions ?? []),
      ...(chatAssistantFixture?.permissions ?? []),
      ...(chatDocumentFixture?.permissions ?? []),
      ...(chatSharedContentFixture?.permissions ?? []),
      ...(chatLoadFixture?.permissions ?? []),
      ...(scenario === "business-roles" || roleGroupsScenario ? ["ai.read", "ai.manage"] : []),
      // The folders of the menu (CM1): whoever reads the responses also administers the forms.
      ...(scenario === "responses-folders" || scenario === "report-menu-folder" ? ["formtemplates.read", "formtemplates.manage"] : [])],
  };
  const visualPermissions = externalDatabasesFixture?.permissions ?? mcpFixture?.permissions;
  const visualProfile = visualPermissions ? { ...profile, permissions: visualPermissions } : profile;
  const users: UserListItem[] = ["Ana Pérez", "Juan Gómez", "Laura Ríos", "Carla Paz"].map((name, index) => ({
    id: scenario === "dark-palette" ? `01990000-0000-7000-8000-${String(index + 1).padStart(12, "0")}` : `user-${index}`,
    displayName: name, email: ["ana", "juan", "laura", "carla"][index] + "@example.com",
    phoneNumber: null, formattedPhoneNumber: null, phoneNumberConfirmed: false, isActive: index !== 2,
    createdAtUtc: "2026-09-18T12:00:00Z", roles: index === 0 ? ["Admin"] : ["User"],
  }));
  const roles: RoleListItem[] = [
    { id: "admin", name: "Admin", description: english ? "Full administration." : "Administra todo el sistema.", isSystemRole: true, userCount: 1, permissions: profile.permissions, revision: 1 },
    { id: "user", name: "User", description: english ? "Default account permissions." : "Permisos de una cuenta nueva.", isSystemRole: true, userCount: 3, permissions: [], revision: 1 },
    { id: "support", name: "Soporte", description: english ? "Reviews accounts." : "Consulta las cuentas y su estado.", isSystemRole: false, userCount: 2, permissions: [...(assistantScenario && scenario !== "assistant-denied" ? ["ai.assistant.use", "ai.read", "ai.business.read"] : []), "users.read", "roles.read", ...(roleIncludedScenario ? ["formtemplates.read", "formtemplates.manage", "formtemplates.publish"] : [])], revision: 1 },
  ];
  const permissions: PermissionGroup[] = [
    { area: "users", name: english ? "Users" : "Usuarios", permissions: [
      { code: "users.read", name: english ? "View users" : "Ver usuarios", description: english ? "Account lists and details." : "El listado y el detalle de cada cuenta.", includes: [] },
      { code: "users.manage", name: english ? "Manage users" : "Administrar usuarios", description: english ? "Create, edit and deactivate accounts." : "Dar de alta, editar, desactivar y eliminar cuentas.", includes: ["users.read"] },
    ] },
    { area: "roles", name: english ? "Roles" : "Roles", permissions: [
      { code: "roles.read", name: english ? "View roles" : "Ver roles", description: english ? "Roles and assigned permissions." : "Los roles y los permisos que da cada uno.", includes: [] },
      { code: "roles.manage", name: english ? "Manage roles" : "Administrar roles", description: english ? "Create, edit and delete roles." : "Crear, editar y eliminar roles.", includes: ["roles.read"] },
    ] },
    { area: "settings", name: english ? "Settings" : "Configuración", permissions: [
      { code: "settings.manage", name: english ? "Manage settings" : "Administrar la configuración", description: english ? "Registration and general preferences." : "El modo de registro y los ajustes generales.", includes: [] },
    ] },
  ];
  // «users-filters» (AB-447): enough roles for a list of several with long names, whose listing answers each filter.
  const counts: UserFilterCounts = { roles: scenario === "users-filters" ? english ? ["Admin", "Administrative", "Branch manager", "Help desk", "Purchasing", "Warehouse and logistics", "User"]
    : ["Admin", "Administrativo", "Compras", "Depósito y logística", "Encargado de sucursal", "Mesa de ayuda", "User"] : ["Admin", "User"], createdWithin: [7, 30] };
  // ME2: the scenes of a brand show the shell with a generic logo, accent and font (the others keep the band empty, as before).
  const brandScenario = scenario?.startsWith("brand") ?? false;
  let settings: SystemSettings = { appearance: scenario === "dark-palette" ? { primaryColor: "#FFFF00", menuColor: "#FFFFFF", headerColor: "#000000", alternateRowColor: "#000000", menuAccentColor: "#000000", font: "public-sans", overrides: {} }
    : brandScenario ? { primaryColor: "#1F3A4D", menuColor: "#1A3140", headerColor: "#F4EFE4", alternateRowColor: "#FAF7F0", menuAccentColor: "#E8A33D", font: "hanken-grotesk", overrides: { panelSurface: "#FBF9F4", panelSelected: "#ECE8E0", secondarySurface: "#F6F2E9" } } : initialAppearance, defaultCulture: language, defaultTimeZoneId: "America/Argentina/Buenos_Aires", defaultPageSize: 20, registrationMode: "InviteOnly", revision: 1,
    branding: { appName: brandScenario ? "Marca Demo" : "Acceso", emailSenderName: "Acceso", logoVersion: scenario === "brand-logo" ? "v1" : null, iconVersion: scenario === "brand-logo" ? "v1" : null }, retention: { loginAuditMonths: 12, loginCodeDays: 30, invitationDays: 30 } };
  const nativeFetch = globalThis.fetch;
  const folderFixture = createFolderVisualFixtures(language, scenario, profile.permissions, formsFixture?.folderFormChoices);
  // ADR 0046 (PM1-B): the available providers; ai-compatible is a compatible service whose last check failed at the tool call.
  const aiCheck = (requestId: string, revision: number, failed = false) => ({ requestId, provider: scenario === "ai-compatible" ? "OpenAICompatible" as const : "OpenAI" as const,
    model: scenario === "ai-compatible" ? "fictional-local-model" : "fictional-model", endpoint: scenario === "ai-compatible" ? "https://llm.example.com/v1" : null, revision,
    state: failed ? "Failed" as const : "Passed" as const, connection: "Passed" as const, toolCall: failed ? "Failed" as const : "Passed" as const, toolResult: failed ? "NotRun" as const : "Passed" as const,
    failureCode: failed ? "Ai.Assistant.InvalidOutput" : null, inputTokens: 42, outputTokens: failed ? null : 7, startedAtUtc: "2026-12-12T15:04:00Z", finishedAtUtc: "2026-12-12T15:04:05Z" });
  let ai: AiConnection = { provider: scenario === "ai-compatible" ? "OpenAICompatible" : "OpenAI", model: scenario === "ai-empty" ? "" : scenario === "ai-compatible" ? "fictional-local-model" : "fictional-model",
    hasCredential: scenario !== "ai-empty", enabled: scenario !== "ai-empty", revision: 1, providers: ["OpenAI", "Anthropic", "Gemini", "DeepSeek", "AlibabaModelStudio", "OpenAICompatible", "OpenRouter"],
    modelStudioRegions: ["ap-southeast-1", "cn-beijing", "cn-hongkong"], endpoint: scenario === "ai-compatible" ? "https://llm.example.com/v1" : null,
    lastCheck: scenario === "ai-compatible" ? aiCheck("fictional-check", 1, true) : null, conversationRetentionDays: 30, conversationRetentionCeilingDays: 30,
    homeDailyQuota: 17, defaultHomeDailyQuota: 17, installationDailyQuota: 53, usesDefaultHomeDailyQuota: true };
  const aiReceipts = new Map<string, { requestId: string; connection: AiConnection }>();
  if (roleGroupsScenario) permissions.push({ area: "whatsapp", name: "WhatsApp", permissions: [
    { code: "whatsapp.read", name: english ? "View chats" : "Ver chats", description: english ? "Read business conversations." : "Leer las conversaciones del negocio.", includes: [] },
    { code: "whatsapp.send", name: english ? "Reply to chats" : "Responder chats", description: english ? "Send manual replies." : "Enviar respuestas manuales.", includes: ["whatsapp.read"] },
    { code: "whatsapp.configureassistant", name: english ? "Configure the assistant" : "Configurar el asistente", description: english ? "Enable assistant attention for a conversation." : "Habilitar la atención del asistente en una conversación.", includes: [] },
  ] });
  if (businessScenario) permissions.push({ area: "ai", name: english ? "Artificial intelligence" : "Inteligencia artificial", permissions: [
    { code: "ai.read", name: english ? "View connection" : "Ver conexión", description: english ? "Read AI connection settings." : "Consultar la configuración de IA sin ver su clave.", includes: [] },
    { code: "ai.manage", name: english ? "Manage connection" : "Administrar conexión", description: english ? "Configure and test the AI provider." : "Configurar la conexión y probar el proveedor de IA.", includes: ["ai.read"] },
    { code: "ai.business.read", name: english ? "View business information" : "Ver información del negocio", description: english ? "Read the business facts without changing them." : "Consultar los datos del negocio sin modificarlos.", includes: [] },
    { code: "ai.business.manage", name: english ? "Manage business information" : "Administrar información del negocio", description: english ? "Edit and save the business facts." : "Editar y guardar los datos del negocio.", includes: ["ai.business.read"] },
  ] });
  if (roleIncludedScenario) permissions.push({ area: "formtemplates", name: english ? "Forms" : "Formularios", permissions: [
    { code: "formtemplates.read", name: english ? "View forms" : "Ver formularios", description: english ? "Read forms and their drafts." : "Consultar los formularios y sus borradores.", includes: [] },
    { code: "formtemplates.manage", name: english ? "Manage forms" : "Administrar formularios", description: english ? "Create and edit form drafts." : "Crear y editar borradores de formularios.", includes: ["formtemplates.read"] },
    { code: "formtemplates.publish", name: english ? "Publish forms" : "Publicar formularios", description: english ? "Allows publishing when available." : "Habilita la publicación cuando esté disponible.", includes: ["formtemplates.read"] },
  ] });
  let business: BusinessInformation = { name: english ? "Your business" : "Tu negocio", description: english ? "Bicycle repairs." : "Reparación de bicicletas.",
    hours: "9–18", location: english ? "In-store service" : "Atención en el local", services: english ? "Maintenance and accessories." : "Mantenimiento y accesorios.",
    policies: english ? "Quotes confirmed after inspection." : "Presupuestos después de revisar el producto.", faq: "", revision: 1 };
  if (scenario === "business-empty") business = { name: "", description: "", hours: "", location: "", services: "", policies: "", faq: "", revision: 0 };
  if (scenario === "business-guided" || scenario === "business-conflict-hours") {
    const details = emptyBusinessDetails("America/Argentina/Buenos_Aires");
    details.location = { mode: "both", address: english ? "123 Example Avenue" : "Av. Ejemplo 123", reference: "", area: "", latitude: null, longitude: null };
    details.openingHours.days = details.openingHours.days.map(day => ({ ...day, status: day.weekday === 6 ? "closed" : "open", periods: day.weekday === 6 ? [] : [{ start: "09:00", end: day.weekday === 5 ? "13:00" : "18:00", nextDay: false }] }));
    business = { ...business, hours: "", location: "", details };
  }
  const businessReceipts = new Map<string, BusinessChange>();
  let businessConflict = false;
  const chatContact: Chat = { id: "chat-ana", profileName: "Ana Martínez", phoneNumber: "+54 9 351 555-1234", mode: "Manual", modeRevision: 1,
    lastInboundAtUtc: "2026-10-02T12:00:00Z", lastInboundSequence: 1, unreadCount: 1, preview: "¿Podemos coordinar el pedido para mañana?",
    linkedAccount: null, formEligibility: { status: "NoLinkedAccount", recipientCulture: null, recipientContextRevision: null } };
  let chatMessages: ChatMessage[] = [
    { audio: null, quickReplies: null, assistant: null, origin: "Conversation" as const, id: "chat-message-1", direction: "Inbound", kind: "Text", body: chatContact.preview, occurredAtUtc: "2026-10-02T12:00:00Z", inboundSequence: 1, operatorUserId: null, status: null, errorCode: null },
    { audio: null, quickReplies: null, assistant: null, origin: "Conversation" as const, id: "chat-message-2", direction: "Outbound", kind: "Text", body: "Hola Ana, sí. Decime qué horario te queda cómodo.", occurredAtUtc: "2026-10-02T12:02:00Z", inboundSequence: 0, operatorUserId: profile.id, status: "Delivered", errorCode: null },
  ];
  if (scenario === "chat-audio") {
    chatContact.preview = english ? "Audio" : "Audio";
    chatMessages = (["Pending", "Completed", "Failed", "Expired"] as const).map((state, index) => ({ ...chatMessages[0], id: "audio-" + index, kind: "Audio", inboundSequence: index + 1, audio: { state, canPlay: state !== "Expired" }, body: state === "Completed" ? english ? "I visited Pérez Brothers and collected 125,500." : "Recién salgo de Pérez Hnos. Me pagaron 125.500." : null, occurredAtUtc: "2026-10-02T12:0" + (index + 3) + ":00Z" }));
  }
  // Stage 2 of the assistant authoring: a spreadsheet with its caption, one without it and one whose content expired; the list
  // shows the generic preview the server writes.
  if (scenario === "chat-spreadsheet") {
    chatContact.preview = english ? "Spreadsheet" : "Planilla";
    chatMessages = [
      { ...chatMessages[0], id: "spreadsheet-expired", kind: "Spreadsheet", body: null, inboundSequence: 1, occurredAtUtc: "2026-10-02T12:03:00Z" },
      { ...chatMessages[0], id: "spreadsheet-1", kind: "Spreadsheet", inboundSequence: 2, occurredAtUtc: "2026-10-02T12:04:00Z",
        body: english ? "Make me a catalog of contractors with this spreadsheet" : "Armame un catálogo de contratistas con esta planilla",
        spreadsheetName: english ? "contractors.xlsx" : "contratistas.xlsx" },
      { ...chatMessages[0], id: "spreadsheet-2", kind: "Spreadsheet", body: null, inboundSequence: 3, occurredAtUtc: "2026-10-02T12:05:00Z",
        spreadsheetName: "zonas.csv" },
    ];
  }
  const earlierMessages: ChatMessage[] = [];
  const chatOutgoing: Outgoing[] = [];
  if (scenario === "chat-access" || scenario === "chat-legacy") {
    if (scenario === "chat-legacy") chatContact.mode = "Manual";
    chatContact.previewPurpose = "Access";
    chatContact.previewAccessEventKind = "AccessInstructions";
    chatContact.preview = "legacy-secret-do-not-render";
    for (const [index, accessEventKind] of (["Invitation", "AccessRequested", "AccessInstructions", "VerifyPhoneCode", "SignInCode"] as const).entries()) chatMessages.push({ ...chatMessages[1], id: `access-${index}`, purpose: "Access", accessEventKind, body: "123456 https://ejemplo.invalid/#t=secret",
      direction: accessEventKind === "AccessRequested" ? "Inbound" : "Outbound", operatorUserId: null,
      status: index === 0 ? "Read" : index === 4 ? "Failed" : null, occurredAtUtc: `2026-10-02T12:0${index + 3}:00Z`,
    });
  }
  if (scenario === "chat-states") {
    chatMessages.unshift({ ...chatMessages[0], id: "previous-day", body: english ? "Yesterday's question." : "La consulta de ayer.", occurredAtUtc: "2026-10-01T17:00:00Z", inboundSequence: 0 });
    for (const [index, status] of ["Read", "Failed", null].entries()) chatMessages.push({ ...chatMessages[1], id: `status-${index}`, direction: "Outbound", inboundSequence: 0, status, operatorUserId: index === 0 ? null : profile.id,
      body: english ? `Reply ${index + 1}` : `Respuesta ${index + 1}`, occurredAtUtc: `2026-10-02T12:0${index + 3}:00Z`,
    });
    chatMessages.push({ ...chatMessages[0], id: "long-text", body: "https://ejemplo.invalid/" + "a".repeat(180), occurredAtUtc: "2026-10-02T12:06:00Z" });
    for (const [index, state] of (["Reviewed", "Failed", "Uncertain"] as const).entries()) chatOutgoing.push({ quickReplies: null, assistant: null, origin: "Conversation" as const,
      id: `outgoing-${index}`, requestId: `request-${index}`, operatorUserId: profile.id, state,
      body: english ? `Earlier request ${index + 1}` : `Pedido anterior ${index + 1}`, requestedAtUtc: `2026-10-02T12:0${index + 7}:00Z`, waMessageId: null,
    });
  }
  if (scenario === "chat-history") {
    const item = (index: number, earlier: boolean): ChatMessage => ({
      ...chatMessages[0], id: `${earlier ? "older" : "recent"}-${index}`, body: `${english ? "Message" : "Mensaje"} ${earlier ? index : index + 10}`,
      occurredAtUtc: new Date(Date.UTC(2026, 9, earlier ? 1 : 2, 11, index)).toISOString(), inboundSequence: earlier ? index + 1 : index + 11,
    });
    earlierMessages.push(...Array.from({ length: 10 }, (_, index) => item(index, true)));
    chatMessages = Array.from({ length: 40 }, (_, index) => item(index, false));
    chatContact.lastInboundSequence = 50;
  }
  if (scenario === "tall") {
    for (let index = 1; index <= 25; index++) {
      permissions.push({ area: `area-${index}`, name: `Área ${index}`, permissions: [{ code: `area-${index}.read`, name: "Consultar", description: "Consultar los datos de esta sección.", includes: [] }] });
    }
  }
  const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
  const pageOf = (items: readonly unknown[]) => ({ items, page: 1, pageSize: 20, totalCount: items.length, totalPages: items.length ? 1 : 0, hasPrevious: false, hasNext: false });
  const fileImage=async()=>{const canvas=new OffscreenCanvas(640,480);const context=canvas.getContext("2d")!;context.fillStyle="#dfe8d9";context.fillRect(0,0,640,480);context.fillStyle="#285943";context.fillRect(140,100,360,280);return canvas.convertToBlob({type:"image/jpeg",quality:0.8});};
  globalThis.fetch = async (input, init) => {
    const request = new Request(input instanceof Request ? input : new URL(String(input), location.origin), init);
    const requestUrl = new URL(request.url);
    const path = requestUrl.pathname;
    if (reportFixture) { const result = await reportFixture.handle(request); if (result) return result; }
    // The folders (CM1 a CM6) answer the same in every scene: none outside «*-folders».
    const folderResponse = await folderFixture.handle(request);
    if (folderResponse) return folderResponse;
    if (arcaFixture) { const result = await arcaFixture.handle(request); if (result) return result; }
    if (assistantAgentFixture) { const result = await assistantAgentFixture.handle(request); if (result) return result; }
    if (whatsAppSettingsFixture) { const result = await whatsAppSettingsFixture.handle(request); if (result) return result; }
    if (usageFixture) { const result = await usageFixture.handle(request); if (result) return result; }
    if (externalDatabasesFixture) { const result = await externalDatabasesFixture.handle(request); if (result) return result; }
    if (mcpFixture) { const result = await mcpFixture.handle(request); if (result) return result; }
    if (helpdeskFixture) { const result = await helpdeskFixture.handle(request); if (result) return result; }
    if (receivedDocumentFixture) { const result = await receivedDocumentFixture.handle(request); if (result) return result; }
    if (documentFormProposalFixture) { const result = await documentFormProposalFixture.handle(request); if (result) return result; }
    if (chatAssistantFixture) { const result = await chatAssistantFixture.handle(request); if (result) return result; }
    if (chatDocumentFixture) { const result = await chatDocumentFixture.handle(request); if (result) return result; }
    if (chatSharedContentFixture) { const result = await chatSharedContentFixture.handle(request); if (result) return result; }
    if (chatLoadFixture) { const result = await chatLoadFixture.handle(request); if (result) return result; }
    if (catalogExtraFieldsFixture) { const result = await catalogExtraFieldsFixture.handle(request); if (result) return result; }
    if (personDataFixture) { const result = await personDataFixture.handle(request); if (result) return result; }
    if (catalogQuestionFixture) { const result = await catalogQuestionFixture.handle(request); if (result) return result; }
    if (formResponseFullFixture && path.startsWith("/api/forms/")) { const result = await formResponseFullFixture.handle(request); if (result) return result; }
    if (responsesScenario && /\/api\/forms\/records\/.+\/files\//.test(path)) return new Response(await fileImage(),{headers:{"content-type":"image/jpeg"}});
    if (formOverviewFixture && path.startsWith("/api/forms/")) { const result = await formOverviewFixture.handle(request); if (result) return result; }
    if (formEntryFixture && path.startsWith("/api/forms/")) { const result = await formEntryFixture.handle(request); if (result) return result; }
    if (pdfsFixture && path.startsWith("/api/forms/")) { const result = await pdfsFixture.handle(request); if(result) return result; }
    if (approvalsFixture && path.startsWith("/api/forms/")) { const result = await approvalsFixture.handle(request); if(result) return result; }
    const dashboardResponse = await dashboardFixture?.(request); if (dashboardResponse) return dashboardResponse;
    if (responseFixtures && path.startsWith("/api/forms/")) return responseFixtures.handle(request);
    if (scenario === "file-cards" && /^\/api\/forms\/records\//.test(path)) return new Response(await fileImage(),{headers:{"content-type":"image/jpeg"}});
    if (catalogsFixture && (path.startsWith("/api/forms/catalogs") || path === "/api/forms/catalog-filter-options" || path === "/api/forms/catalog-filter-samples" || path === "/api/forms/catalog-previews")) return catalogsFixture.handle(request);
    if (chatFormsFixture && path.startsWith("/api/whatsapp/chats")) return chatFormsFixture.handle(request);
    const missingResponse=await missingRequestFixture?.(request);if(missingResponse)return missingResponse;
    const libraryResponse = await libraryFixture?.(request); if (libraryResponse) return libraryResponse;
    if (formsFixture && path.startsWith("/api/forms/")) return formsFixture.handle(request);
    const assistantResponse = await assistantFixture?.(request);
    if (assistantResponse) return assistantResponse;
    if (businessScenario && path.startsWith("/api/ai/business-information")) {
      if (scenario === "business-denied") return json({ code: "Authorization.Forbidden" }, 403);
      if (path === "/api/ai/business-information/places/search") return json({ places: [
        { placeId: "ChIJ_fictionalClinic", label: english ? "Example Clinic, Example City" : "Sanatorio de ejemplo, Ciudad de ejemplo" },
        { placeId: "ChIJ_otherClinic", label: english ? "Other Clinic, Other City" : "Otro sanatorio, Otra ciudad" },
      ] });
      if (request.method === "PUT") {
        const data = await request.json() as BusinessSaveRequest;
        if (scenario === "business-conflict-hours" && !businessConflict && business.details) {
          const hours = business.details.openingHours;
          business = { ...business, services: english ? "Maintenance, accessories and spare parts." : "Mantenimiento, accesorios y repuestos.", revision: business.revision + 1,
            details: { ...business.details, openingHours: { ...hours, days: hours.days.map(day => day.weekday === 0 ? { ...day, periods: [{ start: "08:00", end: "17:00", nextDay: false }] } : day.weekday === 5 ? { ...day, status: "closed" as const, periods: [] } : day) } } };
          businessConflict = true;
          return json({ code: "Ai.BusinessInformation.RevisionConflict" }, 409);
        }
        if (scenario === "business-conflict" && !businessConflict) {
          business = { ...business, hours: "10–17", revision: business.revision + 1 }; businessConflict = true;
          return json({ code: "Ai.BusinessInformation.RevisionConflict" }, 409);
        }
        if (scenario === "business-missing") throw new TypeError("Simulated unconfirmed save");
        if (!businessReceipts.has(data.requestId)) {
          const { requestId, expectedRevision, ...facts } = data;
          if (expectedRevision !== business.revision) return json({ code: "Ai.BusinessInformation.RevisionConflict" }, 409);
          business = { ...facts, revision: business.revision + 1 };
          businessReceipts.set(requestId, { requestId, revision: business.revision });
        }
        if (scenario === "business-uncertain") throw new TypeError("Simulated lost response");
        return json(businessReceipts.get(data.requestId));
      }
      if (path.includes("/changes/")) {
        const receipt = businessReceipts.get(path.split("/").at(-1)!);
        return receipt ? json(receipt) : json({ code: "Ai.BusinessInformation.ChangeNotFound" }, 404);
      }
      return json(business);
    }
    if (aiScenario && path.startsWith("/api/ai/connection")) {
      if (request.method === "GET" && path === "/api/ai/connection/workload") {
        return json({
          workload: {
            hasSufficientData: scenario !== "ai-empty",
            limitedSample: false,
            sampleMonth: scenario === "ai-empty" ? null : "2026-11",
            sampleDays: scenario === "ai-empty" ? 0 : 30,
            totalConsultations: scenario === "ai-empty" ? 0 : 120,
            averageDailyConsultations: scenario === "ai-empty" ? null : 4,
            projectedMonthlyConsultations: scenario === "ai-empty" ? null : 120,
            averageInputTokensPerConsultation: scenario === "ai-empty" ? null : 10000,
            averageOutputTokensPerConsultation: scenario === "ai-empty" ? null : 200,
            averageCachedInputTokensPerConsultation: null,
            averageCacheWriteTokensPerConsultation: null,
            averageProviderCallsPerConsultation: scenario === "ai-empty" ? null : 2,
          },
          tariffs: [
            { id: "openai/fictional-model", pricing: { inputUsdPerMillion: 2, outputUsdPerMillion: 10 } },
            { id: "openai/fictional-next-model", pricing: { inputUsdPerMillion: 0.1, outputUsdPerMillion: 0.5 } },
          ],
        });
      }
      if (request.method === "POST" && path.endsWith("/models")) {
        const data = await request.json() as { provider: string };
        if (data.provider === "OpenRouter") return json({ provider: data.provider, revision: ai.revision,
          models: Array.from({ length: 475 }, (_, index) => ({ id: `vendor/model-${index}:free`, displayName: `Fictional model ${index}`,
            textGeneration: "Supported", tools: index % 2 ? "Supported" : "Unsupported",
            pricing: { inputUsdPerMillion: 0, outputUsdPerMillion: 0 } })) });
        return json({ provider: data.provider, revision: ai.revision, models: [
          { id: "fictional-model", displayName: "Fictional model" },
          { id: "fictional-next-model", displayName: "Fictional next model" },
        ] });
      }
      if (request.method === "PUT") {
        const data = await request.json() as AiSaveRequest;
        if (scenario === "ai-conflict") return json({ code: "Ai.Connection.RevisionConflict", detail: "fictional conflict" }, 409);
        if (!aiReceipts.has(data.requestId)) {
          ai = { ...ai, provider: data.provider, model: data.model, endpoint: data.endpoint, lastCheck: null, enabled: data.enabled, hasCredential: data.credentialChange === "Replace" || (data.credentialChange === "Keep" && ai.hasCredential), revision: ai.revision + 1,
            homeDailyQuota: data.homeDailyQuota ?? ai.defaultHomeDailyQuota, usesDefaultHomeDailyQuota: data.homeDailyQuota === null,
            conversationRetentionDays: data.conversationRetentionDays ?? ai.conversationRetentionDays };
          aiReceipts.set(data.requestId, { requestId: data.requestId, connection: ai });
        }
        if (scenario === "ai-uncertain") throw new TypeError("Simulated lost response");
        return json(aiReceipts.get(data.requestId));
      }
      if (request.method === "POST" && path.endsWith("/checks")) {
        const data = await request.json() as { requestId: string };
        ai = { ...ai, lastCheck: aiCheck(data.requestId, ai.revision, scenario === "ai-compatible") };
        return json(ai.lastCheck);
      }
      if (path.includes("/changes/")) {
        const receipt = aiReceipts.get(path.split("/").at(-1)!);
        return receipt ? json(receipt) : json({ code: "Ai.Connection.ChangeNotFound" }, 404);
      }
      return json(ai);
    }
    if (chatScenario && path.startsWith("/api/whatsapp/chats")) {
      if (scenario === "chat-audio" && path.endsWith("/audio-transcription") && request.method === "POST") return json({ state: "Pending", canPlay: true }, 202);
      if (request.method === "POST" && path.endsWith("/messages")) {
        const data = await request.json() as { requestId: string; body: string };
        const outgoing: Outgoing = { quickReplies: null, assistant: null, origin: "Conversation" as const, id: data.requestId, requestId: data.requestId, body: data.body, operatorUserId: profile.id,
          state: "Pending", waMessageId: null, requestedAtUtc: "2026-10-02T12:10:00Z" };
        chatOutgoing.push(outgoing);
        return json(outgoing, 202);
      }
      if (request.method === "POST" && path.endsWith("/review")) {
        // H2 (2026-11-13): the review goes by the id of the send and says who reviewed it, like the API.
        const outgoing = chatOutgoing.find(item => path.endsWith(`/outgoing-messages/${item.id}/review`));
        if (outgoing) Object.assign(outgoing, { state: "Reviewed", reviewedByUserId: profile.id, reviewedAtUtc: "2026-10-02T12:10:00Z" });
        return new Response(null, { status: 204 });
      }
      if (request.method === "PUT" && path.endsWith("/mode")) {
        const data = await request.json() as { mode: Chat["mode"] };
        chatContact.mode = data.mode;
        chatContact.modeRevision++;
        return json({ mode: chatContact.mode, modeRevision: chatContact.modeRevision, assistantSendInProgress: false });
      }
      if (request.method !== "GET") return new Response(null, { status: 204 });
      if (path === "/api/whatsapp/chats") return json({ items: [chatContact, { ...chatContact, id: "chat-luis", profileName: "Luis Pérez", preview: "Gracias por la información", unreadCount: 0 }], page: 1, pageSize: 20, hasNext: false });
      if (path.includes("/outgoing/")) {
        const outgoing = chatOutgoing.find(item => path.endsWith(`/${item.requestId}`));
        return outgoing ? json(outgoing) : json({ code: "Request.NotFound" }, 404);
      }
      const earlier = requestUrl.searchParams.has("beforeId");
      return json({ assistantSuggestion: null, assistantAvailability: { state: "notInstalled" }, contact: chatContact, messages: earlier ? earlierMessages : chatMessages, outgoing: chatOutgoing,
        beforeAtUtc: scenario === "chat-history" && !earlier ? chatMessages[0].occurredAtUtc : null,
        beforeId: scenario === "chat-history" && !earlier ? chatMessages[0].id : null });
    }
    if (!/^\/(api|account|connect|\.well-known)(\/|$)/.test(path)) return nativeFetch(input, init);
    if (request.method !== "GET") {
      if (scenario === "dialog-error" && path === "/api/users" && request.method === "POST") return json({ status: 500, traceId: "dialog-test" }, 500);
      if (path === "/api/settings" && request.method === "PATCH") {
        if (scenario === "conflict") {
          settings = { ...settings, defaultPageSize: 50, defaultTimeZoneId: "UTC", revision: 2 };
          return json({ status: 409, code: "Settings.System.RevisionConflict", detail: english ? "Another person changed this setting." : "Otra persona cambió este ajuste." }, 409);
        }
        settings = { ...settings, ...await request.json(), revision: settings.revision + 1 };
      }
      return request.method === "POST" ? json("visual-created", 201) : new Response(null, { status: 204 });
    }
    // A scene holds the profile from its first request (`visualProfileHold`, set by an init script) to measure the
    // shell while the session and its permissions load.
    if (path === "/api/me") {
      await (globalThis as { visualProfileHold?: Promise<void> }).visualProfileHold;
      return json(scenario === "whatsapp-settings-connection-forbidden"
        ? { ...profile, permissions: profile.permissions.filter(permission => permission !== "settings.manage") }
        : visualProfile);
    }
    if (path === "/api/me/whatsapp") return json(scenario === "profile-chat-linked" ? { state: "Linked", noticesUntilUtc: "2026-11-04T00:40:00Z" } : { state: "NotLinked", noticesUntilUtc: null });
    if (path === "/account/login-methods") return json({ registrationOpen: scenario !== "landing", google: true, whatsapp: whatsappInstalled,
      whatsappCountries: whatsappInstalled ? ["AR", "UY"] : [], whatsappNumber: whatsappInstalled ? "15551632662" : null });
    if (path === "/api/settings/presentation") return json({ ...settings, ...(brandScenario ? { brand: { appName: settings.branding.appName, logoVersion: settings.branding.logoVersion, iconVersion: settings.branding.iconVersion } } : {}), installedFeatures: [...(reportFixture ? ["reports"] : []), "forms", "arca",
      ...administrationMenu ? ["assistant", "helpdesk", "external-databases", "mcp"] : [],
      ...scenario === "forms-files" ? ["form-files"] : [],
      ...assistantFixture || aiScenario || businessScenario || scenario?.startsWith("forms-library-reading") || usageFixture ? ["assistant"] : [],
      ...businessScenario ? ["place-search"] : [], ...helpdeskFixture ? ["helpdesk"] : [],
      ...whatsappInstalled ? ["form-channels", "whatsapp"] : [], ...scenario?.startsWith("forms-conversation") || scenario === "agent-conversation" ? ["form-conversation"] : [], ...externalDatabasesFixture?.installed || mcpFixture ? ["external-databases"] : [],
      ...mcpFixture?.installed ? ["mcp"] : []] });
    if (path === "/api/settings/jobs" && request.method === "GET") {
      const defaults = [
        ["queued-deliveries-retention","0 * * * *"],
        ["identity-retention","0 0 * * *"],
        ["private-file-cleanup","15 * * * *"],
        ["whatsapp-message-retention","30 2 * * *"],
        ["ai-assistant-retention","10 * * * *"],
        ["arca-certificate-notice","5 * * * *"],
        ["helpdesk-jira-sync","*/2 * * * *"],
        ["helpdesk-closed-request-retention","45 2 * * *"],
        ["form-catalog-feeds","*/5 * * * *"],
        ["form-draft-retention","*/15 * * * *"],
        ["form-received-document-retention","20 * * * *"],
      ];
      return json({ revision: 1, jobs: defaults.map(([id, defaultCron]) => ({ id, defaultCron, mode: "Automatic", frequency: "Original",
        lastExecutionUtc: "2026-12-14T11:15:00Z", nextExecutionUtc: "2026-12-14T12:15:00Z" })) });
    }
    if (path === "/api/settings") return json(settings);
    if (scenario === "dark-palette" && path === "/api/forms/person-attributes") return json({ items: [] });
    if (scenario === "dark-palette" && path.startsWith("/api/forms/person-data/"))
      return json({ userId: path.split("/").at(-1), revision: null, values: {} });
    // RC4-A: Configuración › Formularios with today's values, as nobody saved them yet.
    if (path === "/api/forms/settings") return json({ maxFileSizeMiB: 25, dailyRereadsPerAsker: 5, similarDocumentsToSuggest: 3, proposedExpiryDays: 90, discardedRetentionDays: 90, revision: 0 });
    if (path === "/api/roles/paged") return json(pageOf(roles));
    if (path === "/api/roles/options") return json(roles.map(({ id, name, description, isSystemRole }) => ({ id, name, description, isSystemRole })));
    if (path === "/api/roles") return json(roles);
    if (path.startsWith("/api/roles/")) return json(roles.find(role => role.id === path.split("/").at(-1)) ?? null);
    if (path === "/api/permissions") return json(permissions);
    if (path === "/api/users/filter-counts") return json(counts);
    if (path === "/api/users") {
      if (scenario === "loading") return new Promise<Response>(() => {});
      if (scenario === "error") return json({ status: 500, detail: "No pudimos cargar los usuarios.", traceId: "visual-trace" }, 500);
      if (scenario === "users-filters") {
        const asked = new URL(request.url).searchParams, isActive = asked.get("isActive"), chosen = asked.getAll("role");
        return json(pageOf(users.filter(user => (isActive === null || String(user.isActive) === isActive) && (chosen.length === 0 || user.roles.some(role => chosen.includes(role))))));
      }
      return json(pageOf(scenario === "empty" ? [] : users));
    }
    if (path.startsWith("/api/users/")) {
      const row = users.find(user => user.id === path.split("/").at(-1));
      const detail: UserDetail | undefined = row ? { ...row, emailConfirmed: true, lastInvitation: null, revision: 1 } : undefined;
      return json(detail);
    }
    if (path === "/.well-known/openid-configuration") return json({ issuer: location.origin, authorization_endpoint: `${location.origin}/connect/authorize` });
    if (path === "/api/live-notices") {
      const encoder = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(encoder.encode("event: ready\nretry: 3000\ndata: {\"v\":1}\n\n"));
          Object.assign(globalThis, {
            emitVisualLiveNotice: (type: string, id: string | null = null) => {
              controller.enqueue(encoder.encode(`event: notice\ndata: ${JSON.stringify({ type, id })}\n\n`));
            },
          });
          request.signal.addEventListener("abort", () => {
            try { controller.close(); } catch { /* closed */ }
          }, { once: true });
        },
      });
      return new Response(stream, { status: 200, headers: { "Content-Type": "text/event-stream" } });
    }
    throw new Error(`Missing visual fixture for ${request.method} ${path}`);
  };
}

