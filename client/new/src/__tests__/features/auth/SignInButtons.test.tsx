// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { anonymousSession } from "@/__tests__/support/fakeAuth";
import { renderWithProviders } from "@/__tests__/support/renderWithProviders";
import { SignInButtons } from "@/features/auth/SignInButtons";

describe("SignInButtons", () => {
  it("opens the dialog in log-in mode from the Log In button", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignInButtons />, { auth: anonymousSession() });

    await user.click(screen.getByRole("button", { name: "Log In" }));

    expect(await screen.findByRole("heading", { name: "Log into Frankly" })).toBeInTheDocument();
  });

  it("opens the dialog in sign-up mode from the Sign Up button", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignInButtons />, { auth: anonymousSession() });

    await user.click(screen.getByRole("button", { name: "Sign Up" }));

    expect(await screen.findByRole("heading", { name: "New to Frankly?" })).toBeInTheDocument();
  });

  it("closes the dialog without signing in when canceled", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignInButtons />, { auth: anonymousSession() });

    await user.click(screen.getByRole("button", { name: "Log In" }));
    await screen.findByRole("dialog");
    await user.click(screen.getByRole("button", { name: "Close" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
