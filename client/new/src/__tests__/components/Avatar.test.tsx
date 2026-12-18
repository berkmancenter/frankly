// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Avatar } from "@/components/Avatar";
import { renderWithProviders } from "@/__tests__/support/renderWithProviders";

describe("Avatar", () => {
  it("renders", () => {
    renderWithProviders(<Avatar name="Ada Lovelace" size={42} />);
    expect(screen.getByText(/A/)).toBeInTheDocument();
  });

  it("renders the correct first initial if has no image", () => {
    renderWithProviders(
      <Avatar name="Grace Hopper" size={42} imageUrl={null} />,
    );
    expect(screen.getByText(/G/)).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});
