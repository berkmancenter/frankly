// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/__tests__/support/renderWithProviders";
import type { BackendFailure } from "@/api/backendFailure";
import { BackendUnavailable } from "@/components/BackendUnavailable";

const emulators = vi.hoisted(() => ({ on: false }));
vi.mock("@/api/firebase/client", () => ({
  useFirebaseEmulators: () => emulators.on,
}));

const failure = (over: Partial<BackendFailure> = {}): BackendFailure => ({
  kind: "network",
  code: "unknown",
  message: "",
  ...over,
});

beforeEach(() => {
  emulators.on = false;
});

describe("BackendUnavailable", () => {
  it("explains a config problem", () => {
    renderWithProviders(<BackendUnavailable failure={failure({ kind: "config" })} />);

    expect(screen.getByRole("heading", { name: "The app can't connect to its backend" })).toBeInTheDocument();
    expect(
      screen.getByText(/project or API key that doesn't exist, or a disabled service/),
    ).toBeInTheDocument();
  });

  it("explains a network problem", () => {
    renderWithProviders(<BackendUnavailable failure={failure({ kind: "network" })} />);

    expect(screen.getByRole("heading", { name: "We can't reach the server" })).toBeInTheDocument();
    expect(screen.getByText("Check your internet connection and try again.")).toBeInTheDocument();
  });

  it("explains a service problem", () => {
    renderWithProviders(<BackendUnavailable failure={failure({ kind: "service" })} />);

    expect(screen.getByRole("heading", { name: "The service is unavailable" })).toBeInTheDocument();
  });

  it("falls back to a generic explanation for an unknown problem", () => {
    renderWithProviders(<BackendUnavailable failure={failure({ kind: "unknown" })} />);

    expect(screen.getByRole("heading", { name: "Something went wrong" })).toBeInTheDocument();
    expect(screen.getByText("Could not load your session. Please try again.")).toBeInTheDocument();
  });

  it("shows the emulators hint only when running against them, and not for an unknown failure", () => {
    emulators.on = true;
    const { rerender } = renderWithProviders(<BackendUnavailable failure={failure({ kind: "network" })} />);
    expect(screen.getByText(/local Firebase emulators/)).toBeInTheDocument();

    rerender(<BackendUnavailable failure={failure({ kind: "unknown" })} />);
    expect(screen.queryByText(/local Firebase emulators/)).not.toBeInTheDocument();
  });

  it("omits the emulators hint when not running against them", () => {
    renderWithProviders(<BackendUnavailable failure={failure({ kind: "network" })} />);
    expect(screen.queryByText(/local Firebase emulators/)).not.toBeInTheDocument();
  });

  it("shows a technical details line combining the code and message", () => {
    renderWithProviders(
      <BackendUnavailable failure={failure({ code: "network-request-failed", message: "fetch failed" })} />,
    );

    expect(screen.getByText("network-request-failed: fetch failed")).toBeInTheDocument();
  });

  it("omits the code when it is unknown", () => {
    renderWithProviders(<BackendUnavailable failure={failure({ code: "unknown", message: "fetch failed" })} />);

    expect(screen.getByText("fetch failed")).toBeInTheDocument();
  });

  it("shows no details line when there is neither a code nor a message", () => {
    renderWithProviders(<BackendUnavailable failure={failure({ code: "unknown", message: "" })} />);

    expect(screen.queryByRole("code")).not.toBeInTheDocument();
  });

  it("retries by calling onRetry", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    renderWithProviders(<BackendUnavailable failure={failure()} onRetry={onRetry} />);

    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("is announced as an alert", () => {
    renderWithProviders(<BackendUnavailable failure={failure()} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});
