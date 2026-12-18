import { afterEach, describe, expect, it, vi } from "vitest";
import { enableExternalIntegrations } from "@/utils/appInfo";

afterEach(() => vi.unstubAllEnvs());

describe("enableExternalIntegrations", () => {
  it.each([
    [undefined, false],
    ["false", false],
    ["TRUE", false],
    ["true", true],
  ])("enables integrations only for an explicit true flag (%s)", (value, enabled) => {
    vi.stubEnv("VITE_ENABLE_EXTERNAL_INTEGRATIONS", value);
    expect(enableExternalIntegrations()).toBe(enabled);
  });
});
