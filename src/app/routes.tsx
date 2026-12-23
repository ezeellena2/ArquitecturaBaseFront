import { Navigate, type RouteObject } from "react-router";
import { ProtectedRoute } from "@/auth/ProtectedRoute";
import { SessionRecovery } from "@/auth/SessionRecovery";
import { SignOutFromOtherTabs } from "@/auth/SignOutFromOtherTabs";
import { CallbackPage } from "@/features/auth/pages/CallbackPage";
import { LoginCodePage } from "@/features/auth/pages/LoginCodePage";
import { LoginPage } from "@/features/auth/pages/LoginPage";
import { AuthLayout } from "@/layouts/AuthLayout";
import { HomeLayout } from "@/layouts/HomeLayout";
import { AppLayout } from "@/layouts/AppLayout";
import { HelpdeskProblemReporter } from "@/features/helpdesk/components/HelpdeskProblemReporter";
import { FormOverviewShell } from "./FormOverviewShell";
import { FormMenuShell } from "./FormMenuShell";
import { ReportMenuShell } from "./ReportMenuShell";
import { UserDataSectionShell } from "./UserDataSectionShell";
import { Spinner } from "@/shared/ui/Spinner";
import { RouteErrorPage } from "./RouteErrorPage";

// Las rutas del SPA están en español, porque son parte de la interfaz.
// Cada página se carga cuando se visita: `lazy` parte el bundle por ruta.
// `Component` en lugar de `element` evita crear el elemento (y su JSX) donde no hace falta pasarle props: la
// sesión (`ProtectedRoute` sin permiso) y el layout no necesitan ninguna. `/usuarios` sí (el permiso), así
// que esa rama usa `element` con el `<ProtectedRoute permission="..." />` de la sección 7.3 del spec.
//
// Las pantallas de ingreso quedan afuera de la regla de `lazy`: son la puerta de entrada de cualquier
// visita sin sesión (sección 5.2), así que separarlas en su propio chunk solo suma una ida y vuelta antes de
// poder mostrar el formulario. Un router de datos como este, además, no pinta nada de toda la rama que
// matchea (acá, tampoco el `AuthLayout` de afuera) hasta que se resuelve el `lazy` de la hoja.
const branches: RouteObject[] = [
  {
    // `SessionRecovery` envuelve a `ProtectedRoute`, y solo esta rama: son las pantallas que necesitan sesión.
    // Al recargar cualquiera de ellas hay que intentar recuperarla antes de que `ProtectedRoute` concluya que
    // no hay. Las del ingreso, que cuelgan de `AuthLayout`, no tienen nada que recuperar.
    Component: SessionRecovery,
    ErrorBoundary: RouteErrorPage,
    HydrateFallback: Spinner,
    children: [
      {
        // «Reportar el problema» (SO60-A): Soporte registers what the error notices offer, without the shell importing it.
        element: <HomeLayout authenticatedShell={<UserDataSectionShell><FormOverviewShell><FormMenuShell><ReportMenuShell><HelpdeskProblemReporter /><AppLayout /></ReportMenuShell></FormMenuShell></FormOverviewShell></UserDataSectionShell>} />,
        children: [
          { path: "/", lazy: async () => ({ Component: (await import("@/app/AuthenticatedHome")).AuthenticatedHome }) },
          {
            Component: ProtectedRoute,
            ErrorBoundary: RouteErrorPage,
            children: [
              { element: <ProtectedRoute feature="forms" />, children: [
                {
                  element: <ProtectedRoute permission="formcatalogs.read" />,
                  children: [
                    { path: "/catalogos", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/CatalogsPage")).CatalogsPage }) },
                    { element: <ProtectedRoute permission="formcatalogs.manage" />, children: [
                      { path: "/catalogos/nuevo", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/CatalogEditorPage")).CatalogEditorPage }) },
                    ] },
                    { path: "/catalogos/:catalogId", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/CatalogEditorPage")).CatalogEditorPage }) },
                  ],
                },
                { element: <ProtectedRoute permission="formpersondata.manage" />, children: [{ path: "/datos-de-personas", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/PersonDataPage")).PersonDataPage }) }] },
                { element: <ProtectedRoute permission="formtemplates.manage" />, children: [{ path: "/formularios/faltantes", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/MissingFormsPage")).MissingFormsPage }) }] },
                // «Documentos recibidos» (DOC5-A): the open document goes in the route, as a response in D2, and the page stays mounted.
                { element: <ProtectedRoute permission="formdocuments.read" />, children: [{ path: "/formularios/documentos", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/ReceivedDocumentsPage")).ReceivedDocumentsPage }), children: [{ path: ":documentId", element: null }] },
                  // «Armar formulario con la IA» (DOC6): its request goes in the route, so leaving and coming back reads it. It also asks for
                  // «Revisar documentos» and «Diseñar formularios».
                  { element: <ProtectedRoute permission="formdocuments.review" />, children: [{ element: <ProtectedRoute permission="formtemplates.read" />, children: [{ element: <ProtectedRoute permission="formtemplates.manage" />, children: [
                    { path: "/formularios/documentos/armar/:requestId", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/DocumentFormProposalPage")).DocumentFormProposalPage }) },
                  ] }] }] }] },
                { element: <ProtectedRoute permission="formrules.manage" />, children: [{ path: "/formularios/:formId/pdf", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/FormPdfDesignPage")).FormPdfDesignPage }) }] },
                {
                  // FU2-A: «Formularios» is one list for whoever designs, loads, reads or decides; the page picks which (FormsHomePage).
                  element: <ProtectedRoute permission={["formtemplates.read", "formrecords.read", "formapprovals.decide", "formrecords.create"]} />,
                  children: [{ lazy: async () => ({ Component: (await import("@/features/business-forms/components/ResponseWorkspaceLayout")).ResponseWorkspaceLayout }), children: [{ path: "/formularios", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/FormsHomePage")).FormsHomePage }) }] }],
                },
                // The old address of «Formularios» leads to the list, with its filter (FU4).
                { path: "/formularios/respuestas", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/FormsHomePage")).FormOverviewAddress }) },
                {
                  // The sheet also opens with «Completar formularios», which reads only one's own responses (CW6-C).
                  element: <ProtectedRoute permission={["formrecords.read", "formapprovals.decide", "formrecords.create"]} />,
                  children: [{ lazy: async () => ({ Component: (await import("@/features/business-forms/components/ResponseWorkspaceLayout")).ResponseWorkspaceLayout }), children: [{ element: <ProtectedRoute permission={["formrecords.read", "formrecords.create"]} />, children: [{ path: "/formularios/:formId/respuestas/:recordId/completa", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/FormResponseFullPage")).FormResponseFullPage }) }] }, { element: <ProtectedRoute permission={["formrecords.read", "formapprovals.decide", "formrecords.create"]} />, children: [{ path: "/formularios/:formId/respuestas", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/FormResponseWorkspacePage")).FormResponseWorkspacePage }), children: [{ path: "nueva", element: null }, { path: ":recordId", element: null }] }] }, { element: <ProtectedRoute permission="formrecords.create" />, children: [{ path: "/formularios/:formId/cargar", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/FormEntryPage")).FormEntryPage }) }] }, /* VF1-A, decision 5: correcting is no longer a page, it happens in place; the old address reads the response in full. */ { path: "/formularios/:formId/respuestas/:recordId/corregir", element: <Navigate to="../completa" relative="path" replace /> }] }],
                },
                {
                  element: <ProtectedRoute permission="formtemplates.read" />,
                  children: [
                    { path: "/formularios/biblioteca", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/FormLibraryPage")).FormLibraryPage }) },
                    { element: <ProtectedRoute permission="formtemplates.manage" />, children: [
                      { path: "/formularios/nuevo", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/FormEditorPage")).FormEditorPage }) },
                    ] },
                    { path: "/formularios/:formId", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/FormEditorPage")).FormEditorPage }) },
                  ],
                },
              ] },
              {
                // Sin permiso: alcanza con tener sesión, que ya la exige el ProtectedRoute de arriba. Cada
                // quien edita el suyo, y el backend no mira más que el token.
                path: "/perfil",
                lazy: async () => ({ Component: (await import("@/features/profile/pages/ProfilePage")).ProfilePage }),
              },
              {
                // Any report of the installation (ADR 0055). Each one asks for its own permission in the server, so the route asks only for a session.
                path: "/reportes/:report",
                lazy: async () => ({ Component: (await import("@/features/reports/pages/ReportPage")).ReportPage }),
              },
              {
                // SO1 (ADR 0036): whoever can ask for help; the menu shows «Soporte» only with the module installed. «Nuevo pedido»
                // is its own page (`/soporte/nuevo`, SO30-B), and a request opens next to the list (`/soporte/<id>`, SO7-A).
                element: <ProtectedRoute feature="helpdesk" permission="helpdesk.request" />,
                children: [
                  { path: "/soporte/nuevo", lazy: async () => ({ Component: (await import("@/features/helpdesk/pages/NewRequestPage")).NewRequestPage }) },
                  { path: "/soporte", lazy: async () => ({ Component: (await import("@/features/helpdesk/pages/HelpdeskPage")).HelpdeskPage }),
                    children: [{ path: ":requestId", element: null }] },
                ],
              },
              {
                element: <ProtectedRoute feature="whatsapp" permission="whatsapp.read" />,
                children: [{ path: "/whatsapp/chat", lazy: async () => ({ Component: (await import("@/features/whatsapp/pages/WhatsAppChatPage")).WhatsAppChatPage }) }],
              },
              {
                element: <ProtectedRoute feature="whatsapp" permission="whatsapp.configureassistant" />,
                children: [{ path: "/whatsapp/asistente", lazy: async () => ({ Component: (await import("@/features/whatsapp/pages/AssistantAgentPage")).AssistantAgentPage }) }],
              },
              {
                element: <ProtectedRoute permission="users.read" />,
                children: [
                  {
                    path: "/usuarios",
                    lazy: async () => ({ Component: (await import("@/features/users/pages/UsersPage")).UsersPage }),
                  },
                ],
              },
              {
                element: <ProtectedRoute permission="roles.read" />,
                children: [
                  {
                    path: "/roles",
                    lazy: async () => ({ Component: (await import("@/features/roles/pages/RolesPage")).RolesPage }),
                  },
                ],
              },
              {
                // El alta y la edición de un rol piden `roles.manage`, no el `roles.read` del listado: con ese
                // solo se ve, y entrar a mano a una de estas rutas lleva a la pantalla de sin permiso.
                element: <ProtectedRoute permission="roles.manage" />,
                children: [
                  {
                    // Antes que `/:roleId` solo por legibilidad: react-router rankea las rutas y un segmento
                    // estático le gana a uno dinámico en cualquier orden, así que "nuevo" nunca se lee como un id.
                    path: "/roles/nuevo",
                    lazy: async () => ({
                      Component: (await import("@/features/roles/pages/RoleEditorPage")).RoleEditorPage,
                    }),
                  },
                  {
                    path: "/roles/:roleId",
                    lazy: async () => ({
                      Component: (await import("@/features/roles/pages/RoleEditorPage")).RoleEditorPage,
                    }),
                  },
                ],
              },
              {
                element: <ProtectedRoute permission="settings.manage" />,
                children: [
                  {
                    path: "/configuracion",
                    lazy: async () => ({
                      Component: (await import("@/features/settings/pages/SettingsPage")).SettingsPage,
                    }),
                  },
                  {
                    path: "/configuracion/apariencia",
                    lazy: async () => ({ Component: (await import("@/features/settings/pages/AppearancePage")).AppearancePage }),
                  },
                  {
                    path: "/configuracion/tareas-automaticas",
                    lazy: async () => ({ Component: (await import("@/features/settings/pages/CleanupSettingsPage")).CleanupSettingsPage }),
                  },
                  ...["idioma", "zona-horaria", "listados", "registro"].map(topic => ({
                    path: `/configuracion/${topic}`, element: <Navigate to="/configuracion" replace />,
                  })),
                ],
              },
              {
                element: <ProtectedRoute feature="whatsapp" permission="settings.manage" />,
                children: [{ path: "/configuracion/whatsapp", lazy: async () => ({ Component: (await import("@/features/whatsapp/pages/WhatsAppSettingsPage")).WhatsAppSettingsPage }) }],
              },
              {
                element: <ProtectedRoute feature="forms" permission="settings.manage" />,
                children: [{ path: "/configuracion/formularios", lazy: async () => ({ Component: (await import("@/features/business-forms/pages/FormSettingsPage")).FormSettingsPage }) }],
              },
              {
                element: <ProtectedRoute feature="helpdesk" permission="settings.manage" />,
                children: [{ path: "/configuracion/soporte", lazy: async () => ({ Component: (await import("@/features/helpdesk/pages/HelpdeskSettingsPage")).HelpdeskSettingsPage }) }],
              },
              {
                element: <ProtectedRoute feature="assistant" permission="ai.read" />,
                children: [{ path: "/configuracion/ia", lazy: async () => ({ Component: (await import("@/features/artificial-intelligence/pages/AiSettingsPage")).AiSettingsPage }) }],
              },
              {
                // Consumo (CO1-B): the zone of the AI asks for «ai.read» and the one of WhatsApp for «settings.manage», each with its module;
                // the page shows the zones each person can read and «No tenés permiso» without any.
                element: <ProtectedRoute permission={["ai.read", "settings.manage"]} />,
                children: [{ path: "/configuracion/consumo", lazy: async () => ({ Component: (await import("@/features/usage/pages/UsagePage")).UsagePage }) }],
              },
              {
                element: <ProtectedRoute feature="external-databases" permission="externaldatabases.read" />,
                children: [{ path: "/configuracion/bases-externas", lazy: async () => ({ Component: (await import("@/features/external-databases/pages/ExternalDatabasesPage")).ExternalDatabasesPage }) }],
              },
              {
                element: <ProtectedRoute feature="mcp" permission="mcp.read" />,
                children: [
                  { path: "/configuracion/mcp", lazy: async () => ({ Component: (await import("@/features/mcp/pages/McpConnectionsPage")).McpConnectionsPage }) },
                  { path: "/configuracion/mcp/:connectionId", lazy: async () => ({ Component: (await import("@/features/mcp/pages/McpConnectionPage")).McpConnectionPage }) },
                ],
              },
              {
                element: <ProtectedRoute feature="assistant" permission="ai.business.read" />,
                children: [{ path: "/configuracion/negocio", lazy: async () => ({ Component: (await import("@/features/artificial-intelligence/pages/BusinessInformationPage")).BusinessInformationPage }) }],
              },
              {
                element: <ProtectedRoute feature="arca" permission="arca.read" />,
                children: [{ path: "/configuracion/arca", lazy: async () => ({ Component: (await import("@/features/arca/pages/ArcaSettingsPage")).ArcaSettingsPage }) }],
              },
            ],
          },
          // The 404 (SP1-B, 2026-11-24): with a session it shows inside the shell; without one, `HomeLayout` leaves it alone.
          { path: "*", lazy: async () => ({ Component: (await import("@/features/errors/pages/NotFoundPage")).NotFoundPage }) },
        ],
      },
    ],
  },
  {
    Component: AuthLayout,
    ErrorBoundary: RouteErrorPage,
    children: [
      { path: "/login", Component: LoginPage },
      { path: "/registro", Component: LoginPage },
      { path: "/registro/codigo", Component: LoginCodePage },
      { path: "/login/codigo", Component: LoginCodePage },
      { path: "/auth/callback", Component: CallbackPage },
    ],
  },
];

// Una raíz sin path envuelve todas las ramas para escuchar en cualquier pantalla el cierre de sesión de otra pestaña,
// también en la 404. No lleva límite de error: el de cada rama se dibuja adentro, sin cerrar el canal.
export const routes: RouteObject[] = [{ Component: SignOutFromOtherTabs, children: branches }];
