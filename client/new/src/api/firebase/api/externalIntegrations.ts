import { collection, doc, getDoc, getDocs } from "firebase/firestore";
import { t } from "@lingui/core/macro";
import type { Api } from "../../api";
import { ApiError } from "../../api";
import type { FirebaseClient } from "../client";
import {
  asRecord,
  optionalBoolean,
  requiredString,
  stringArray,
  stringValue,
} from "./shared";

export function createExternalIntegrationsApi(
  client: FirebaseClient,
): Api["externalIntegrations"] {
  return {
    async list(communityId) {
      const snapshot = await getDocs(
        collection(
          client.firestore,
          "community",
          communityId,
          "external-integrations",
        ),
      );
      return snapshot.docs
        .map((entry) => {
          const data = entry.data();
          return {
            id: entry.id,
            communityId,
            displayName: requiredString(data.displayName, "displayName"),
            logoUrl: stringValue(data.logoUrl) ?? null,
            description: stringValue(data.description) ?? null,
            externalReferenceLabel:
              stringValue(data.externalReferenceLabel) ?? null,
            isActive: optionalBoolean(data.isActive, true),
            enabledForNewEvents: optionalBoolean(
              data.enabledForNewEvents,
              false,
            ),
            events: stringArray(data.events),
          };
        })
        .sort((a, b) => a.displayName.localeCompare(b.displayName));
    },

    async getWebhookUrl(communityId, integrationId) {
      const endpoint = await getDoc(
        doc(
          client.firestore,
          "community",
          communityId,
          "external-integration-endpoints",
          integrationId,
        ),
      );
      if (!endpoint.exists())
        throw new ApiError("notFound", t`Integration endpoint not found`);
      return requiredString(endpoint.data().webhookUrl, "webhookUrl");
    },

    async upsert(input) {
      const response = asRecord(
        await client.functions.call("upsertExternalIntegration", input),
      );
      return {
        integrationId: requiredString(response.integrationId, "integrationId"),
        ...(!input.integrationId || response.secret != null
          ? { secret: requiredString(response.secret, "secret") }
          : {}),
      };
    },

    async rotateSecret(communityId, integrationId) {
      const response = asRecord(
        await client.functions.call("rotateExternalIntegrationSecret", {
          communityId,
          integrationId,
        }),
      );
      return requiredString(response.secret, "secret");
    },

    async delete(communityId, integrationId) {
      await client.functions.call("deleteExternalIntegration", {
        communityId,
        integrationId,
      });
    },
  };
}
