// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { AgendaItemType } from "@/api/types";
import { renderWithProviders } from "@/__tests__/support/renderWithProviders";
import { useAgendaTypeLabel } from "@/features/content/agenda/agendaTypes";

function Label({ type }: { type: AgendaItemType }) {
  const label = useAgendaTypeLabel();
  return <p>{label(type)}</p>;
}

describe("useAgendaTypeLabel", () => {
  it.each<[AgendaItemType, string]>([
    ["text", "Text"],
    ["video", "Video"],
    ["image", "Image"],
    ["poll", "Poll"],
    ["wordCloud", "Word Cloud"],
    ["userSuggestions", "Suggestions"],
  ])("labels %s as %s", (type, label) => {
    renderWithProviders(<Label type={type} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });
});
