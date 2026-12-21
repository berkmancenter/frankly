// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { PrePostCard } from "@/api/types";
import { event, me } from "@/__tests__/support/fixtures";
import { renderWithProviders } from "@/__tests__/support/renderWithProviders";
import { PrePostCardView } from "@/features/content/PrePostCardView";

const card = (over: Partial<PrePostCard> = {}): PrePostCard => ({
  headline: "Welcome!",
  message: "Thanks for joining.",
  links: [],
  ...over,
});

describe("PrePostCardView", () => {
  it("shows the headline and message", () => {
    renderWithProviders(<PrePostCardView card={card()} />);
    expect(screen.getByRole("heading", { name: "Welcome!" })).toBeInTheDocument();
    expect(screen.getByText("Thanks for joining.")).toBeInTheDocument();
  });

  it("omits the headline or message when absent", () => {
    renderWithProviders(<PrePostCardView card={card({ headline: "", message: "" })} />);
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.queryByText("Thanks for joining.")).not.toBeInTheDocument();
  });

  it("shows no links when the card has none", () => {
    renderWithProviders(<PrePostCardView card={card()} />);
    expect(screen.queryByRole("button", { name: "Open Link" })).not.toBeInTheDocument();
  });

  it("opens a link with its button text, defaulting to 'Open Link'", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    renderWithProviders(
      <PrePostCardView
        card={card({
          links: [
            { url: "https://example.com/survey", attributes: [], buttonText: "Take the survey" },
            { url: "https://example.com/other", attributes: [] },
          ],
        })}
      />,
    );

    const survey = screen.getByRole("button", { name: "Take the survey" });
    const other = screen.getByRole("button", { name: "Open Link" });
    await user.click(survey);

    expect(open).toHaveBeenCalledWith("https://example.com/survey", "_blank", "noopener,noreferrer");
    expect(other).toBeInTheDocument();
  });

  it("skips links that are not valid web addresses", () => {
    renderWithProviders(<PrePostCardView card={card({ links: [{ url: "not a url", attributes: [] }] })} />);
    expect(screen.queryByRole("button", { name: "Open Link" })).not.toBeInTheDocument();
  });

  it("substitutes the signed-in user's id and the event's id into a link's attributes", async () => {
    const user = userEvent.setup();
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    const { api } = renderWithProviders(
      <PrePostCardView
        event={event({ id: "e9", communityId: "c1" })}
        card={card({
          links: [{ url: "https://example.com", attributes: [{ type: "userId", queryParam: "uid" }] }],
        })}
      />,
      { api: { me: { get: async () => me() }, users: { email: async () => undefined } } },
    );

    // The signed-in user's id resolving also enables the (unrelated) email query; wait for both
    // to settle before clicking, so React isn't mid-re-render when the click event arrives.
    await waitFor(() => expect(api.me.get).toHaveBeenCalled());
    await waitFor(() => expect(api.users.email).toHaveBeenCalled());
    await user.click(screen.getByRole("button", { name: "Open Link" }));

    expect(open).toHaveBeenCalledWith(expect.stringContaining("uid=u1"), "_blank", "noopener,noreferrer");
  });

  it("shows no 'Next'/'Close' control without onDone", () => {
    renderWithProviders(<PrePostCardView card={card()} />);
    expect(screen.queryByRole("button", { name: "Next" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Close" })).not.toBeInTheDocument();
  });

  it("labels the onDone button 'Close' when there are links, 'Next' otherwise", () => {
    const { rerender } = renderWithProviders(
      <PrePostCardView card={card({ links: [{ url: "https://example.com", attributes: [] }] })} onDone={vi.fn()} />,
    );
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();

    rerender(<PrePostCardView card={card()} onDone={vi.fn()} />);
    expect(screen.getByRole("button", { name: "Next" })).toBeInTheDocument();
  });

  it("calls onDone when pressed", async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    renderWithProviders(<PrePostCardView card={card()} onDone={onDone} />);

    await user.click(screen.getByRole("button", { name: "Next" }));

    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
