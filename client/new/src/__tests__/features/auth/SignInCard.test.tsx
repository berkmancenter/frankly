// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { anonymousSession } from "@/__tests__/support/fakeAuth";
import { renderWithProviders } from "@/__tests__/support/renderWithProviders";
import { SignInCard } from "@/features/auth/SignInCard";

describe("SignInCard", () => {
  it("renders the sign-up form, centered on a card", () => {
    renderWithProviders(<SignInCard />, { auth: anonymousSession() });

    expect(screen.getByRole("heading", { name: "New to Frankly?" })).toBeInTheDocument();
    expect(screen.getByLabelText("Your Name")).toBeInTheDocument();
  });
});
