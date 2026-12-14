import { deleteApp, initializeApp } from "firebase/app";
import type { Auth } from "firebase/auth";
import { getDoc, getDocs, getFirestore } from "firebase/firestore";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CloudFunctions } from "@/api/firebase/cloudFunctions";
import { createFirebaseApi } from "@/api/firebase/api";
import type { ExternalIntegrationInput } from "@/api/types";

vi.mock("firebase/firestore", async (importOriginal) => ({
  ...await importOriginal<typeof import("firebase/firestore")>(),
  getDoc: vi.fn(),
  getDocs: vi.fn(),
}));

const app = initializeApp({ projectId: "test-integrations", apiKey: "test-key", appId: "test-app" }, "integrations-test");
const functions = new CloudFunctions({}, app);
const call = vi.spyOn(functions, "call");
const api = createFirebaseApi({ app, auth: {} as Auth, firestore: getFirestore(app), functions });
const input: ExternalIntegrationInput = {
  communityId: "c1",
  displayName: "Receiver",
  logoUrl: null,
  description: "",
  externalReferenceLabel: "",
  events: ["recording.ready", "transcript.ready"],
  enabledForNewEvents: false,
  isActive: true,
  webhookUrl: "https://example.test/hook",
};

beforeEach(() => vi.resetAllMocks());
afterAll(() => deleteApp(app));

describe("Firebase external integrations API", () => {
  it("reads public metadata from the community collection and sorts it", async () => {
    vi.mocked(getDocs).mockResolvedValue({
      docs: [
        { id: "z", data: () => ({ displayName: "Zulu" }) },
        { id: "a", data: () => ({
          displayName: "Alpha",
          isActive: false,
          enabledForNewEvents: true,
          logoUrl: "https://example.test/logo.png",
          events: ["recording.ready", "future.event"],
        }) },
      ],
    } as Awaited<ReturnType<typeof getDocs>>);
    const result = await api.externalIntegrations.list("c1");
    expect(getDocs).toHaveBeenCalledWith(expect.objectContaining({ path: "community/c1/external-integrations" }));
    expect(result.map((entry) => entry.id)).toEqual(["a", "z"]);
    expect(result[0]).toMatchObject({ isActive: false, enabledForNewEvents: true, events: ["recording.ready", "future.event"] });
    expect(result[1]).toMatchObject({ isActive: true, enabledForNewEvents: false, events: [], logoUrl: null });
    expect(getDoc).not.toHaveBeenCalled();
  });

  it("loads the webhook only from the admin-only endpoint collection", async () => {
    vi.mocked(getDoc).mockResolvedValue({
      exists: () => true,
      data: () => ({ webhookUrl: input.webhookUrl }),
    } as Awaited<ReturnType<typeof getDoc>>);
    await expect(api.externalIntegrations.getWebhookUrl("c1", "i1")).resolves.toBe(input.webhookUrl);
    expect(vi.mocked(getDoc).mock.calls[0]![0].path).toBe("community/c1/external-integration-endpoints/i1");
  });

  it("rejects a missing endpoint instead of silently clearing its URL", async () => {
    vi.mocked(getDoc).mockResolvedValue({ exists: () => false } as Awaited<ReturnType<typeof getDoc>>);
    await expect(api.externalIntegrations.getWebhookUrl("c1", "i1")).rejects.toThrow("Integration endpoint not found");
  });

  it("sends create and edit requests to the existing callable and returns secrets only when supplied", async () => {
    call.mockResolvedValueOnce({ integrationId: "i1", secret: "created-secret" })
      .mockResolvedValueOnce({ integrationId: "i1" });
    await expect(api.externalIntegrations.upsert(input)).resolves.toEqual({ integrationId: "i1", secret: "created-secret" });
    expect(call).toHaveBeenLastCalledWith("upsertExternalIntegration", input);
    const edit = { ...input, integrationId: "i1" };
    await expect(api.externalIntegrations.upsert(edit)).resolves.toEqual({ integrationId: "i1" });
    expect(call).toHaveBeenLastCalledWith("upsertExternalIntegration", edit);
  });

  it("uses the existing rotate and delete callables", async () => {
    call.mockResolvedValueOnce({ secret: "replacement-secret" }).mockResolvedValueOnce({});
    await expect(api.externalIntegrations.rotateSecret("c1", "i1")).resolves.toBe("replacement-secret");
    expect(call).toHaveBeenLastCalledWith("rotateExternalIntegrationSecret", { communityId: "c1", integrationId: "i1" });
    await api.externalIntegrations.delete("c1", "i1");
    expect(call).toHaveBeenLastCalledWith("deleteExternalIntegration", { communityId: "c1", integrationId: "i1" });
  });

  it("propagates backend errors and rejects malformed secret responses", async () => {
    call.mockRejectedValueOnce(new Error("Only community admins can manage integrations"));
    await expect(api.externalIntegrations.upsert(input)).rejects.toThrow("Only community admins");
    call.mockResolvedValueOnce({});
    await expect(api.externalIntegrations.rotateSecret("c1", "i1")).rejects.toThrow("secret");
    call.mockResolvedValueOnce({ integrationId: "i1" });
    await expect(api.externalIntegrations.upsert(input)).rejects.toThrow("secret");
  });
});
