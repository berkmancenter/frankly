// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { AgendaProblem } from "@/utils/agenda";
import { draftOf } from "@/utils/agenda";
import { renderWithProviders } from "@/__tests__/support/renderWithProviders";
import {
  AgendaStepFields,
  TimeFields,
  TypePicker,
} from "@/features/content/agenda/AgendaStepFields";

function TimeFieldsHarness({ initial }: { initial: number }) {
  const [seconds, setSeconds] = useState(initial);
  return <TimeFields seconds={seconds} onChange={setSeconds} />;
}

describe("TimeFields", () => {
  it("shows minutes and seconds and combines edits back into total seconds", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TimeFieldsHarness initial={125} />);

    expect(screen.getByLabelText("Minutes")).toHaveValue(2);
    expect(screen.getByLabelText("Seconds")).toHaveValue(5);

    await user.clear(screen.getByLabelText("Seconds"));
    await user.type(screen.getByLabelText("Seconds"), "30");

    expect(screen.getByLabelText("Seconds")).toHaveValue(30);
    expect(screen.getByLabelText("Minutes")).toHaveValue(2);
  });

  it("caps seconds at 59, carrying nothing into minutes", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TimeFieldsHarness initial={0} />);

    await user.clear(screen.getByLabelText("Seconds"));
    await user.type(screen.getByLabelText("Seconds"), "99");

    expect(screen.getByLabelText("Seconds")).toHaveValue(59);
    expect(screen.getByLabelText("Minutes")).toHaveValue(0);
  });

  it("changing minutes keeps the current seconds", async () => {
    const user = userEvent.setup();
    renderWithProviders(<TimeFieldsHarness initial={65} />);

    await user.clear(screen.getByLabelText("Minutes"));
    await user.type(screen.getByLabelText("Minutes"), "3");

    expect(screen.getByLabelText("Minutes")).toHaveValue(3);
    expect(screen.getByLabelText("Seconds")).toHaveValue(5);
  });
});

describe("TypePicker", () => {
  it("lists every agenda item type and switches on selection", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    renderWithProviders(<TypePicker value="text" onChange={onChange} />);

    await user.click(screen.getByLabelText("Type of agenda item"));
    await user.click(screen.getByRole("option", { name: "Poll" }));

    expect(onChange).toHaveBeenCalledWith("poll");
  });
});

function Harness({ initial, problem }: { initial: ReturnType<typeof draftOf>; problem?: AgendaProblem }) {
  const [draft, setDraft] = useState(initial);
  return <AgendaStepFields draft={draft} onChange={setDraft} problem={problem} />;
}

const textDraft = () => draftOf({ id: "1", type: "text" });
const videoDraft = () => draftOf({ id: "1", type: "video" });
const imageDraft = () => draftOf({ id: "1", type: "image" });
const pollDraft = () => draftOf({ id: "1", type: "poll" });
const wordCloudDraft = () => draftOf({ id: "1", type: "wordCloud" });
const suggestionsDraft = () => draftOf({ id: "1", type: "userSuggestions" });

describe("AgendaStepFields", () => {
  it("shows a title and content field for a text step", () => {
    renderWithProviders(<Harness initial={textDraft()} />);
    expect(screen.getByLabelText("Title")).toBeInTheDocument();
    expect(screen.getByLabelText("Content")).toBeInTheDocument();
  });

  it("flags the title as erroneous when the problem is 'title'", () => {
    renderWithProviders(<Harness initial={textDraft()} problem="title" />);
    expect(screen.getByLabelText("Title")).toBeInvalid();
  });

  it("shows a video source toggle and URL field for a video step", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Harness initial={videoDraft()} />);

    expect(screen.getByLabelText("Video URL")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "YOUTUBE" }));
    expect(screen.getByLabelText("YouTube URL")).toBeInTheDocument();
  });

  it("shows the MP4-only hint when the problem is videoNotMp4", () => {
    renderWithProviders(<Harness initial={videoDraft()} problem="videoNotMp4" />);
    expect(screen.getByText("Link must be MP4")).toBeInTheDocument();
  });

  it("shows an image URL field, a preview once set, and an upload button for an image step", async () => {
    const user = userEvent.setup();
    const { container } = renderWithProviders(<Harness initial={imageDraft()} />);

    expect(screen.getByText("(Image URL is not set.)")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Image URL"), "https://img.test/a.png");
    expect(container.querySelector("img")).toHaveAttribute("src", "https://img.test/a.png");

    await user.click(screen.getByRole("button", { name: "Upload New Image" }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("lets a poll's options be added, edited, and removed", async () => {
    const user = userEvent.setup();
    renderWithProviders(<Harness initial={pollDraft()} />);

    await user.click(screen.getByRole("button", { name: "Add option" }));
    const option = screen.getByLabelText("Option 1");
    await user.type(option, "Yes");
    expect(option).toHaveValue("Yes");

    await user.click(screen.getByRole("button", { name: "Delete option" }));
    expect(screen.queryByLabelText("Option 1")).not.toBeInTheDocument();
  });

  it("flags duplicate poll answers", () => {
    const draft = { ...pollDraft(), answers: ["A", "A"] };
    renderWithProviders(<Harness initial={draft} problem="duplicateAnswers" />);
    expect(screen.getByText("Please remove duplicate answers.")).toBeInTheDocument();
  });

  it("shows a prompt field for a word cloud step", () => {
    renderWithProviders(<Harness initial={wordCloudDraft()} />);
    expect(screen.getByLabelText("Word Cloud Prompt")).toBeInTheDocument();
  });

  it("shows a headline field for a user-suggestions step", () => {
    renderWithProviders(<Harness initial={suggestionsDraft()} />);
    expect(screen.getByLabelText("Headline")).toBeInTheDocument();
  });
});
