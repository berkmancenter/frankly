// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useLocation } from "react-router";
import { describe, expect, it } from "vitest";
import { template } from "@/__tests__/support/fixtures";
import { renderWithProviders } from "@/__tests__/support/renderWithProviders";
import { TemplateCard } from "@/components/TemplateCard";

function Location() {
  const { pathname } = useLocation();
  return <div data-testid="location">{pathname}</div>;
}

describe("TemplateCard", () => {
  it("links to the given path and navigates there on click", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <>
        <TemplateCard
          template={template()}
          to="/space/civic-lab/discuss/t1"
          iconColor="#000000"
        />
        <Location />
      </>,
    );

    const link = screen.getByRole("link");
    expect(link).toHaveAttribute("href", "/space/civic-lab/discuss/t1");
    await user.click(link);
    expect(screen.getByTestId("location")).toHaveTextContent("/space/civic-lab/discuss/t1");
  });

  it("shows the template's title", () => {
    renderWithProviders(
      <TemplateCard
        template={template({ title: "Weekly check-in" })}
        to="/t"
        iconColor="#000000"
      />,
    );

    expect(screen.getByText("Weekly check-in")).toBeInTheDocument();
  });

  it("shows the template's picture when it has one", () => {
    const { container } = renderWithProviders(
      <TemplateCard
        template={template({ image: "https://img.test/t.png" })}
        to="/t"
        iconColor="#000000"
      />,
    );

    expect(container.querySelector("img")).toHaveAttribute("src", "https://img.test/t.png");
  });

  it("shows no image when the template has none", () => {
    const { container } = renderWithProviders(
      <TemplateCard
        template={template({ image: undefined })}
        to="/t"
        iconColor="#000000"
      />,
    );

    expect(container.querySelector("img")).not.toBeInTheDocument();
  });
});
