// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { BackendProvider } from "@/api/ApiProvider";
import { createFakeApi } from "@/__tests__/support/fakeApi";
import { authUser, createFakeAuth, type FakeAuth } from "@/__tests__/support/fakeAuth";
import { useAuthSession, useIsRegistered } from "@/features/auth/useAuthSession";

function wrapperFor(auth: FakeAuth) {
  const api = createFakeApi();
  return function Wrapper({ children }: { children: ReactNode }) {
    return <BackendProvider backend={{ api, auth }}>{children}</BackendProvider>;
  };
}

describe("useAuthSession", () => {
  it("returns the service's current session", () => {
    const auth = createFakeAuth();
    const { result } = renderHook(() => useAuthSession(), { wrapper: wrapperFor(auth) });

    expect(result.current).toEqual(auth.getSession());
  });

  it("re-renders when the session changes", () => {
    const auth = createFakeAuth();
    const { result } = renderHook(() => useAuthSession(), { wrapper: wrapperFor(auth) });

    act(() => {
      auth.setSession({ user: authUser({ isAnonymous: true, displayName: null, email: null }) });
    });

    expect(result.current.user?.isAnonymous).toBe(true);
  });
});

describe("useIsRegistered", () => {
  it("is false for the anonymous placeholder user", () => {
    const auth = createFakeAuth({ user: authUser({ isAnonymous: true }) });
    const { result } = renderHook(() => useIsRegistered(), { wrapper: wrapperFor(auth) });

    expect(result.current).toBe(false);
  });

  it("is true for a registered user, and flips when the session changes", () => {
    const auth = createFakeAuth({ user: authUser({ isAnonymous: true }) });
    const { result } = renderHook(() => useIsRegistered(), { wrapper: wrapperFor(auth) });

    act(() => {
      auth.setSession({ user: authUser({ isAnonymous: false }) });
    });

    expect(result.current).toBe(true);
  });
});
