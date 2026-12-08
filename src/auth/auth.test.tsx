import { HttpResponse, http } from "msw";
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import type { User } from "oidc-client-ts";
import type { AuthContextProps } from "react-oidc-context";
import { AppProviders } from "@/app/providers";
import { api } from "@/shared/api/httpClient";
import { queryClient } from "@/shared/api/queryClient";
import { authConfig } from "./authConfig";
import { currentUserQueryKey, useCurrentUser } from "./useCurrentUser";
import { whatsAppChatQueryKey } from "@/features/profile/api/whatsappChat";
import { renderWithProviders } from "@/test/utils/renderWithProviders";
import { currentUser } from "@/test/mocks/handlers";
import { server } from "@/test/mocks/server";

const removeUserMock = vi.fn(() => Promise.resolve());
const signinSilentMock = vi.fn<() => Promise<User | null>>(() => Promise.resolve(null));
let currentSub: string | undefined;

// Se reemplaza el módulo entero, no solo useAuth: el AuthProvider real arma un UserManager y ejecuta el flujo
// OIDC, y este test no tiene por qué depender de lo que ese objeto haga con la red. El puente con el cliente HTTP
// sí se ejerce, porque vive en nuestro AppAuthProvider.
vi.mock("react-oidc-context", async () => {
  const actual = await vi.importActual<typeof import("react-oidc-context")>("react-oidc-context");

  type SignedInAuth = Pick<AuthContextProps, "isAuthenticated" | "isLoading" | "user" | "removeUser" | "signinSilent">;

  return {
    ...actual,
    AuthProvider: ({ children }: { children?: ReactNode }) => <>{children}</>,
    useAuth: () => {
      const auth: SignedInAuth = {
        isAuthenticated: true,
        isLoading: false,
        user: {
          access_token: "token-123",
          ...(currentSub ? { profile: { sub: currentSub } } : {}),
        } as User,
        removeUser: removeUserMock,
        signinSilent: signinSilentMock,
      };
      return auth as AuthContextProps;
    },
  };
});

function Profile() {
  const { data } = useCurrentUser();

  return <p>{data?.email ?? "sin sesión"}</p>;
}

afterEach(() => {
  currentSub = undefined;
  removeUserMock.mockClear();
  signinSilentMock.mockReset();
  signinSilentMock.mockResolvedValue(null);
  queryClient.clear();
});

describe("auth", () => {
  it("keeps the tokens out of browser storage", async () => {
    expect(authConfig.userStore).toBeDefined();
    expect(authConfig.stateStore).toBeDefined();
    expect(authConfig.scope).toBe("openid profile email roles offline_access api");
    expect(authConfig.client_id).toBe("web");

    await authConfig.userStore?.set("token-sonda", "valor");
    await authConfig.stateStore?.set("state-sonda", "valor");

    // Los tokens no tocan ningún storage del navegador; el code_verifier vive en sessionStorage.
    expect(globalThis.localStorage.getItem("oidc.token-sonda")).toBeNull();
    expect(globalThis.sessionStorage.getItem("oidc.token-sonda")).toBeNull();
    expect(globalThis.localStorage.getItem("oidc.state-sonda")).toBeNull();
    expect(globalThis.sessionStorage.getItem("oidc.state-sonda")).toBe("valor");
  });

  it("loads the profile of the signed in user", async () => {
    renderWithProviders(<Profile />);

    expect(await screen.findByText("ana@example.com")).toBeInTheDocument();
  });

  it("sends the token and the language already in the first request", async () => {
    let authorization: string | null = null;
    let language: string | null = null;
    server.use(
      http.get("/api/me", ({ request }) => {
        authorization = request.headers.get("authorization");
        language = request.headers.get("accept-language");

        return HttpResponse.json(currentUser);
      }),
    );

    renderWithProviders(<Profile />);
    await screen.findByText("ana@example.com");

    expect(authorization).toBe("Bearer token-123");
    expect(language).toBe("es");
  });

  it("clears the query cache and removes the user when the session expires on an unrecoverable 401", async () => {
    queryClient.setQueryData(["users", "private"], { secret: "ana@example.com" });
    server.use(
      http.get("/api/private-probe", () => HttpResponse.json({ code: "Http.Unauthorized" }, { status: 401 })),
    );

    const view = renderWithProviders(<AppProviders><span>probe</span></AppProviders>);
    await expect(api.get("/api/private-probe")).rejects.toThrow();

    expect(removeUserMock).toHaveBeenCalledTimes(1);
    expect(queryClient.getQueryData(["users", "private"])).toBeUndefined();
    view.unmount();
  });

  it("scopes currentUserQueryKey and whatsAppChatQueryKey by user identity", () => {
    const keyFn = currentUserQueryKey as unknown as (sub?: string | null) => readonly string[];
    const chatKeyFn = whatsAppChatQueryKey as unknown as (userId?: string | null) => readonly string[];

    expect(typeof currentUserQueryKey).toBe("function");
    expect(typeof whatsAppChatQueryKey).toBe("function");
    expect(keyFn("user-a")).toEqual(["current-user", "user-a"]);
    expect(keyFn("user-b")).toEqual(["current-user", "user-b"]);
    expect(keyFn(undefined)).toEqual(["current-user", "anonymous"]);
    expect(chatKeyFn("user-a")).toEqual(["profile", "whatsapp-chat", "user-a"]);
  });
});
