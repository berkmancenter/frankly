import { describe, expect, it } from "vitest";
import {
  effectiveMaxParticipants,
  formatCountdown,
  startState,
} from "@/utils/events/eventTiming";

const at = (iso: string) => new Date(iso);

describe("startState", () => {
  const now = at("2030-01-10T12:00:00");
  it("counts days, then tomorrow, then a same-day countdown", () => {
    expect(startState(at("2030-01-13T09:00:00"), now)).toEqual({
      kind: "days",
      days: 3,
    });
    expect(startState(at("2030-01-11T09:00:00"), now)).toEqual({
      kind: "tomorrow",
    });
    expect(startState(at("2030-01-10T15:00:00"), now)).toEqual({
      kind: "countdown",
      ms: 3 * 3_600_000,
    });
  });
  it("opens 15 minutes before the start and stays open through the day", () => {
    expect(startState(at("2030-01-10T12:15:00"), now)).toEqual({
      kind: "open",
    });
    expect(startState(at("2030-01-10T11:00:00"), now)).toEqual({
      kind: "open",
    });
  });
  it("has ended once the day has passed", () => {
    expect(startState(at("2030-01-09T20:00:00"), now)).toEqual({
      kind: "ended",
    });
  });
});

describe("formatCountdown", () => {
  it("shows hours and minutes, or minutes and seconds", () => {
    expect(formatCountdown(3_900_000)).toBe("1h 05m");
    expect(formatCountdown(750_000)).toBe("12m 30s");
    expect(formatCountdown(-5)).toBe("0m 00s");
  });
});

describe("effectiveMaxParticipants", () => {
  it("uses the host's cap, else a default for the event type", () => {
    expect(
      effectiveMaxParticipants({ eventType: "hosted", maxParticipants: 5 }),
    ).toBe(5);
    expect(effectiveMaxParticipants({ eventType: "hosted" })).toBe(8);
    expect(effectiveMaxParticipants({ eventType: "hostless" })).toBe(1000);
  });
});
