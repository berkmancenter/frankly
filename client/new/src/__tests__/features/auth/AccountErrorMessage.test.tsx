// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/__tests__/support/renderWithProviders";
import { AccountErrorMessage, ForgotPasswordMessage } from "@/features/auth/AccountErrorMessage";

function setup(errorCode: string) {
  const user = userEvent.setup();
  const onSwitchView = vi.fn();
  const onForgotPassword = vi.fn();
  const onEnterEmail = vi.fn();
  const result = renderWithProviders(
    <AccountErrorMessage
      errorCode={errorCode}
      onSwitchView={onSwitchView}
      onForgotPassword={onForgotPassword}
      onEnterEmail={onEnterEmail}
    />,
  );
  return { user, onSwitchView, onForgotPassword, onEnterEmail, ...result };
}

describe("AccountErrorMessage", () => {
  it("renders as an alert", () => {
    setup("invalid-email");
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("offers to log in instead when the email is already registered", async () => {
    const { user, onSwitchView } = setup("email-already-in-use");
    expect(screen.getByText(/This email is already in use/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "logging in" }));
    expect(onSwitchView).toHaveBeenCalledWith(false);
  });

  it("offers to sign up instead when there is no such account", async () => {
    const { user, onSwitchView } = setup("user-not-found");
    expect(screen.getByText(/couldn.t find an account/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "signing up" }));
    expect(onSwitchView).toHaveBeenCalledWith(true);
  });

  it("explains an email/password mismatch with ways to recover", async () => {
    const { user, onEnterEmail, onForgotPassword } = setup("invalid-credential");
    expect(screen.getByText(/don.?t match a Frankly account/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "You can check what you entered and try again." }));
    expect(onEnterEmail).toHaveBeenCalledTimes(1);

    expect(screen.getByRole("link", { name: "Contact us" })).toHaveAttribute(
      "href",
      "mailto:support@frankly.org",
    );

    await user.click(screen.getByRole("button", { name: "Enter your email" }));
    expect(onEnterEmail).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole("button", { name: "reset your password" }));
    expect(onForgotPassword).toHaveBeenCalledTimes(1);
  });

  it("treats wrong-password the same as invalid-credential", () => {
    setup("wrong-password");
    expect(screen.getByText(/don.?t match a Frankly account/)).toBeInTheDocument();
  });

  it("shows a plain message for invalid-email, too-many-requests and email-missing-pw", () => {
    const first = setup("invalid-email");
    expect(screen.getByText("Invalid email")).toBeInTheDocument();
    first.unmount();

    const second = setup("too-many-requests");
    expect(screen.getByText(/Too many failed requests/)).toBeInTheDocument();
    second.unmount();

    setup("email-missing-pw");
    expect(screen.getByText("Please enter a valid email address.")).toBeInTheDocument();
  });

  it("falls back to a generic message with support contact for an unknown code", () => {
    setup("some-unrecognized-code");
    expect(screen.getByText(/something went wrong/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "contact us for support" })).toHaveAttribute(
      "href",
      "mailto:support@frankly.org",
    );
  });
});

describe("ForgotPasswordMessage", () => {
  it("offers to enter an email before resetting, by default", async () => {
    const user = userEvent.setup();
    const onEnterEmail = vi.fn();
    const onForgotPassword = vi.fn();
    renderWithProviders(
      <ForgotPasswordMessage onEnterEmail={onEnterEmail} onForgotPassword={onForgotPassword} />,
    );

    await user.click(screen.getByRole("button", { name: "Enter your email" }));
    expect(onEnterEmail).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole("button", { name: "reset your password" }));
    expect(onForgotPassword).toHaveBeenCalledTimes(1);
  });

  it("skips the enter-email action when told to, or when there is no handler", async () => {
    const user = userEvent.setup();
    const onForgotPassword = vi.fn();
    renderWithProviders(
      <ForgotPasswordMessage showEmailLink={false} onForgotPassword={onForgotPassword} />,
    );

    expect(screen.queryByRole("button", { name: "Enter your email" })).not.toBeInTheDocument();
    expect(screen.getByText(/Enter your email/)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "reset your password" }));
    expect(onForgotPassword).toHaveBeenCalledTimes(1);
  });
});
