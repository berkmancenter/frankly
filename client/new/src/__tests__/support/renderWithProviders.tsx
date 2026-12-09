import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { ThemeProvider } from "@mui/material/styles";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, type RenderResult } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { MemoryRouter, Route, Routes } from "react-router";
import { vi } from "vitest";
import type { Api } from "@/api/api";
import { BackendProvider } from "@/api/ApiProvider";
import type { Community, MembershipStatus } from "@/api/types";
import { ToastProvider } from "@/components/Toast";
import { CommunityScope } from "@/scopes/CommunityScope";
import { appTheme } from "@/theme/theme";
import { community as communityFixture, me as meFixture, membership } from "@/__tests__/support/fixtures";
import { createFakeApi } from "@/__tests__/support/fakeApi";
import { createFakeAuth, type FakeAuth } from "@/__tests__/support/fakeAuth";
import type { AuthSession } from "@/api/auth";

i18n.load("en", {});
i18n.activate("en");

export interface RenderOptions {
  /** Data the component reads or writes; unstubbed methods reject. */
  api?: Parameters<typeof createFakeApi>[0];
  /** Session of the (fake) auth service: a registered user unless overridden. Pass a `FakeAuth` to share one. */
  auth?: Partial<AuthSession> | FakeAuth;
  /** Initial URL (default "/"). */
  route?: string;
  /** Route pattern the component is mounted at, so `useParams` works (default: everywhere). */
  path?: string;
  /** Render as a phone-width viewport (`useIsMobile` is true). */
  mobile?: boolean;
  /**
   * Wraps the route element inside another provider (e.g. `CommunityScope`). Part of the
   * wrapper, not the initial `ui`, so it is still there after `rerender(newUi)`.
   */
  wrap?: (children: ReactNode) => ReactElement;
}

export interface RenderResultWithApi extends RenderResult {
  api: Api;
  auth: FakeAuth;
  queryClient: QueryClient;
}

function setMobile(mobile: boolean) {
  // `useIsMobile` is `(max-width: …)`; every other query stays false.
  vi.mocked(window.matchMedia).mockImplementation((query: string) => ({
    matches: mobile && query.includes("max-width"),
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

/**
 * Renders under the same providers as `App`: theme, toasts, i18n (English, no catalog),
 * TanStack Query (no retries), the injected fake backend, and a memory router.
 */
export function renderWithProviders(
  ui: ReactElement,
  { api: apiOverrides, auth: authOption, route = "/", path, mobile = false, wrap }: RenderOptions = {},
): RenderResultWithApi {
  setMobile(mobile);
  const api = createFakeApi(apiOverrides);
  const auth = authOption && "setSession" in authOption ? authOption : createFakeAuth(authOption);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
  });

  // Kept outside `ui` and used as RTL's `wrapper`, so `rerender(newUi)` re-wraps in the same
  // providers (and `wrap`, e.g. `CommunityScope`) instead of tearing them down.
  function Wrapper({ children }: { children: ReactNode }) {
    const element = wrap ? wrap(children) : children;
    const content: ReactNode = path ? (
      <Routes>
        <Route path={path} element={element} />
      </Routes>
    ) : (
      element
    );
    return (
      <QueryClientProvider client={queryClient}>
        <BackendProvider backend={{ api, auth }}>
          <ThemeProvider theme={appTheme}>
            <ToastProvider>
              <I18nProvider i18n={i18n}>
                <MemoryRouter initialEntries={[route]}>{content}</MemoryRouter>
              </I18nProvider>
            </ToastProvider>
          </ThemeProvider>
        </BackendProvider>
      </QueryClientProvider>
    );
  }

  const result = render(ui, { wrapper: Wrapper });
  return { ...result, api, auth, queryClient };
}

export interface CommunityRenderOptions extends RenderOptions {
  community?: Community;
  /** The signed-in user's status in the community (default "member"). */
  status?: MembershipStatus;
}

/**
 * For components that call `useCommunityScope()`: wraps `ui` in the real `<CommunityScope>`,
 * fed by a stubbed community, membership and (empty) templates. The scope shows a spinner until
 * its queries resolve, so `await screen.findBy…` the first thing you expect.
 *
 * `CommunityScope` is applied via `wrap`, so `rerender(newUi)` stays inside it instead of
 * remounting a fresh scope (and re-showing the loading spinner) on every rerender.
 */
export function renderInCommunity(
  ui: ReactElement,
  { community = communityFixture(), status = "member", api, ...rest }: CommunityRenderOptions = {},
): RenderResultWithApi {
  return renderWithProviders(
    <CommunityScope displayId={community.displayId}>{ui}</CommunityScope>,
    {
      ...rest,
      api: {
        ...api,
        me: {
          get: async () => meFixture({ memberships: [membership({ communityId: community.id, status })] }),
          ...api?.me,
        },
        communities: {
          getByDisplayId: async () => community,
          ...api?.communities,
        },
        templates: {
          list: async () => [],
          ...api?.templates,
        },
      } as RenderOptions["api"],
    },
  );
}
