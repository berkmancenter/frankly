// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderWithProviders } from "@/__tests__/support/renderWithProviders";
import { PlaceholderIcon, PlaceholderKind } from "@/components/PlaceholderIcon";

describe("PlaceholderIcon", () => {
  it("shows a calendar for events", () => {
    renderWithProviders(<PlaceholderIcon kind={PlaceholderKind.Event} />);
    expect(screen.getByTestId("EventOutlinedIcon")).toHaveAttribute("data-placeholder", "event");
  });

  it("shows a dashboard for templates", () => {
    renderWithProviders(<PlaceholderIcon kind={PlaceholderKind.Template} />);
    expect(screen.getByTestId("DashboardOutlinedIcon")).toHaveAttribute("data-placeholder", "template");
  });

  it("is decorative and sized by its size prop", () => {
    renderWithProviders(<PlaceholderIcon kind={PlaceholderKind.Event} size={48} />);
    const icon = screen.getByTestId("EventOutlinedIcon");
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(icon).toHaveStyle({ fontSize: "48px" });
  });
});
