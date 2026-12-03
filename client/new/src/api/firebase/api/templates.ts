import { t } from "@lingui/core/macro";
import {
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import type { Api } from "../../api";
import { ApiError } from "../../api";
import type { FirebaseClient } from "../client";
import type { Template } from "../../types";
import {
  asRecord,
  deleteStep,
  editAgenda,
  mapAgendaItems,
  mapEventSettings,
  mapPrePostCard,
  optionalIsoDate,
  optionalNumber,
  reorderSteps,
  requiredString,
  requireUser,
  stringValue,
  storedCard,
  upsertStep,
} from "./shared";

export function templateDocument(
  client: FirebaseClient,
  communityId: string,
  templateId: string,
) {
  return doc(
    client.firestore,
    "community",
    communityId,
    "templates",
    templateId,
  );
}

function mapTemplate(
  id: string,
  communityId: string,
  value: unknown,
): Template {
  const data = asRecord(value);
  return {
    id,
    communityId,
    title: requiredString(data.title, "template title"),
    ...(stringValue(data.description)
      ? { description: stringValue(data.description) }
      : {}),
    ...(stringValue(data.category)
      ? { category: stringValue(data.category) }
      : {}),
    ...(stringValue(data.image) ? { image: stringValue(data.image) } : {}),
    status: data.status === "removed" ? "removed" : "active",
    creatorId: stringValue(data.creatorId) ?? "",
    ...(stringValue(data.prerequisiteTemplateId)
      ? { prerequisiteTemplateId: stringValue(data.prerequisiteTemplateId) }
      : {}),
    orderingPriority: optionalNumber(data.orderingPriority, 0),
    agendaItems: mapAgendaItems(data.agendaItems),
    ...(mapPrePostCard(data.preEventCardData)
      ? { preEventCard: mapPrePostCard(data.preEventCardData) }
      : {}),
    ...(mapPrePostCard(data.postEventCardData)
      ? { postEventCard: mapPrePostCard(data.postEventCardData) }
      : {}),
    ...(mapEventSettings(data.eventSettings)
      ? { eventSettings: mapEventSettings(data.eventSettings) }
      : {}),
    ...(optionalIsoDate(data.createdDate)
      ? { createdDate: optionalIsoDate(data.createdDate) }
      : {}),
  };
}

export function createTemplatesApi(client: FirebaseClient): Api["templates"] {
  return {
    async get(communityId, templateId) {
      await requireUser(client);
      const snapshot = await getDoc(
        templateDocument(client, communityId, templateId),
      );
      if (!snapshot.exists())
        throw new ApiError("notFound", t`This template was not found.`);
      return mapTemplate(snapshot.id, communityId, snapshot.data());
    },

    async create(communityId, input) {
      const user = await requireUser(client);
      const reference = doc(
        collection(client.firestore, "community", communityId, "templates"),
      );
      const data = {
        id: reference.id,
        collectionPath: reference.parent.path,
        orderingPriority: 0,
        creatorId: user.uid,
        prerequisiteTemplateId: null,
        createdDate: serverTimestamp(),
        title: input.title.trim(),
        url: null,
        image:
          input.image ??
          `https://picsum.photos/seed/${reference.id}/300`,
        description: input.description?.trim() ?? "",
        category: null,
        eventSettings: null,
        isOfficial: false,
        status: "active",
        agendaItems: [],
        preEventCardData: null,
        postEventCardData: null,
      };
      await setDoc(reference, data);
      return mapTemplate(reference.id, communityId, {
        ...data,
        createdDate: new Date().toISOString(),
      });
    },

    async update(template, patch) {
      await requireUser(client);
      const reference = templateDocument(
        client,
        template.communityId,
        template.id,
      );
      await updateDoc(reference, {
        title: patch.title.trim(),
        description: patch.description?.trim() ?? "",
        image: patch.image ?? deleteField(),
      });
      const snapshot = await getDoc(reference);
      return mapTemplate(template.id, template.communityId, snapshot.data());
    },

    async updatePrePost(template, which, card) {
      await requireUser(client);
      await updateDoc(templateDocument(client, template.communityId, template.id), {
        // Firestore field names, not UI text.

        [which === "pre" ? "preEventCardData" : "postEventCardData"]: card
          ? storedCard(card, which === "pre" ? "preEvent" : "postEvent")
          : deleteField(),
      });
    },

    async upsertAgendaItem(template, item) {
      await requireUser(client);
      await editAgenda(
        client,
        templateDocument(client, template.communityId, template.id),
        upsertStep(item),
      );
    },

    async deleteAgendaItem(template, itemId) {
      await requireUser(client);
      await editAgenda(
        client,
        templateDocument(client, template.communityId, template.id),
        deleteStep(itemId),
      );
    },

    async reorderAgenda(template, ids) {
      await requireUser(client);
      await editAgenda(
        client,
        templateDocument(client, template.communityId, template.id),
        reorderSteps(ids),
      );
    },

    async clearAgenda(template) {
      await requireUser(client);
      await updateDoc(
        templateDocument(client, template.communityId, template.id),
        { agendaItems: [] },
      );
    },

    async list(communityId) {
      await requireUser(client);
      const snapshots = await getDocs(
        collection(client.firestore, "community", communityId, "templates"),
      );
      return snapshots.docs
        .map((snapshot) => mapTemplate(snapshot.id, communityId, snapshot.data()))
        .filter((template) => template.status !== "removed")
        .sort((left, right) => left.orderingPriority - right.orderingPriority);
    },
  };
}
