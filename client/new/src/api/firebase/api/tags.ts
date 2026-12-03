import {
  collection,
  collectionGroup,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import type { Api } from "../../api";
import type { FirebaseClient } from "../client";
import type { ResourceTag, Tag, TemplateTag } from "../../types";
import { requireUser, stringValue } from "./shared";

const TAG_DEFINITIONS = "community-tag-definitions";
const TAGS = "community-tags";

// Tag definitions are shared across all items, so a lookup of the same id is made only once.
async function getTagDefinitions(
  client: FirebaseClient,
  ids: string[],
): Promise<Map<string, Tag>> {
  const unique = [...new Set(ids)];
  const found = await Promise.all(
    unique.map(async (id) => {
      const snapshot = await getDoc(doc(client.firestore, TAG_DEFINITIONS, id));
      const title = stringValue(snapshot.data()?.title);
      return title ? ([id, { id, title }] as const) : undefined;
    }),
  );
  return new Map(found.filter((entry) => !!entry));
}

// Firestore's "starts with" upper bound: the last character bumped by one.
const startsWithLimit = (text: string) =>
  text.slice(0, -1) +
  String.fromCodePoint((text.codePointAt(text.length - 1) ?? 0) + 1);

const normalizeSearchKey = (input: string) =>
  input.replace(/[^\w\s]+/g, "").toLowerCase();

// Finds the shared definition titled `title`, or creates one.
async function lookupOrCreateDefinition(
  client: FirebaseClient,
  title: string,
): Promise<Tag> {
  const clean = title.trim();
  const existing = await getDocs(
    query(
      collection(client.firestore, TAG_DEFINITIONS),
      where("title", "==", clean),
      limit(1),
    ),
  );
  let id = existing.docs[0]?.id;
  if (!id) {
    const reference = doc(collection(client.firestore, TAG_DEFINITIONS));
    await setDoc(reference, {
      id: reference.id,
      title: clean,
      searchKey: normalizeSearchKey(clean),
    });
    id = reference.id;
  }
  return { id, title: clean };
}

const resourceTagRef = (
  client: FirebaseClient,
  communityId: string,
  resourceId: string,
  tagId: string,
) =>
  doc(
    client.firestore,
    "community",
    communityId,
    "community-resources",
    resourceId,
    TAGS,
    tagId,
  );

export function createTagsApi(client: FirebaseClient): Api["tags"] {
  return {
    async listForTemplates(communityId) {
      await requireUser(client);
      const snapshots = await getDocs(
        query(
          collectionGroup(client.firestore, TAGS),
          where("communityId", "==", communityId),
          where("taggedItemType", "==", "template"),
        ),
      );
      const assignments = snapshots.docs.flatMap((snapshot) => {
        const data = snapshot.data();
        const templateId = stringValue(data.taggedItemId);
        const definitionId = stringValue(data.definitionId);
        return templateId && definitionId ? [{ templateId, definitionId }] : [];
      });
      const definitions = await getTagDefinitions(
        client,
        assignments.map((assignment) => assignment.definitionId),
      );
      return assignments.flatMap(
        ({ templateId, definitionId }): TemplateTag[] => {
          const tag = definitions.get(definitionId);
          return tag ? [{ templateId, tag }] : [];
        },
      );
    },

    async listForResources(communityId) {
      await requireUser(client);
      const snapshots = await getDocs(
        query(
          collectionGroup(client.firestore, TAGS),
          where("communityId", "==", communityId),
          where("taggedItemType", "==", "resource"),
        ),
      );
      const assignments = snapshots.docs.flatMap((snapshot) => {
        const data = snapshot.data();
        const resourceId = stringValue(data.taggedItemId);
        const definitionId = stringValue(data.definitionId);
        return resourceId && definitionId ? [{ resourceId, definitionId }] : [];
      });
      const definitions = await getTagDefinitions(
        client,
        assignments.map((assignment) => assignment.definitionId),
      );
      return assignments.flatMap(
        ({ resourceId, definitionId }): ResourceTag[] => {
          const tag = definitions.get(definitionId);
          return tag ? [{ resourceId, tag }] : [];
        },
      );
    },

    async listForUser(userId) {
      await requireUser(client);
      const snapshots = await getDocs(
        collection(client.firestore, "publicUser", userId, TAGS),
      );
      const ids = snapshots.docs.flatMap(
        (snapshot) => stringValue(snapshot.data().definitionId) ?? [],
      );
      const definitions = await getTagDefinitions(client, ids);
      return ids.flatMap((id) => definitions.get(id) ?? []);
    },

    async suggest(input) {
      await requireUser(client);
      const key = normalizeSearchKey(input);
      if (!key) return [];
      const snapshots = await getDocs(
        query(
          collection(client.firestore, TAG_DEFINITIONS),
          where("searchKey", ">=", key),
          where("searchKey", "<", startsWithLimit(key)),
          limit(20),
        ),
      );
      return snapshots.docs.flatMap((snapshot) => {
        const title = stringValue(snapshot.data().title);
        return title ? [{ id: snapshot.id, title }] : [];
      });
    },

    async define(title) {
      await requireUser(client);
      return lookupOrCreateDefinition(client, title);
    },

    async addToResource(communityId, resourceId, tagId) {
      await requireUser(client);
      const reference = resourceTagRef(client, communityId, resourceId, tagId);
      if ((await getDoc(reference)).exists()) return;
      await setDoc(reference, {
        // eslint-disable-next-line lingui/no-unlocalized-strings -- Firestore enum value, not UI text
        taggedItemType: "resource",
        taggedItemId: resourceId,
        communityId,
        definitionId: tagId,
      });
    },

    async removeFromResource(communityId, resourceId, tagId) {
      await requireUser(client);
      await deleteDoc(resourceTagRef(client, communityId, resourceId, tagId));
    },

    async setForTemplate(communityId, templateId, tags) {
      await requireUser(client);
      const reference = collection(
        client.firestore,
        "community",
        communityId,
        "templates",
        templateId,
        TAGS,
      );
      const existing = await getDocs(reference);
      await Promise.all(
        existing.docs.map((snapshot) => deleteDoc(snapshot.ref)),
      );
      await Promise.all(
        tags.map(async (tag) => {
          let definitionId = tag.id;
          if (!definitionId) {
            const title = tag.title.trim();
            const matches = await getDocs(
              query(
                collection(client.firestore, TAG_DEFINITIONS),
                where("title", "==", title),
                limit(1),
              ),
            );
            const existingDefinition = matches.docs[0];
            if (existingDefinition) {
              definitionId = existingDefinition.id;
            } else {
              const definition = doc(
                collection(client.firestore, TAG_DEFINITIONS),
              );
              await setDoc(definition, {
                id: definition.id,
                title,
                searchKey: normalizeSearchKey(title),
              });
              definitionId = definition.id;
            }
          }
          await setDoc(doc(reference, definitionId), {
            communityId,
            // eslint-disable-next-line lingui/no-unlocalized-strings -- Firestore enum value, not UI text
            taggedItemType: "template",
            taggedItemId: templateId,
            definitionId,
          });
        }),
      );
    },

    async addToMyProfile(title) {
      const user = await requireUser(client);
      const tag = await lookupOrCreateDefinition(client, title);
      await setDoc(
        doc(client.firestore, "publicUser", user.uid, TAGS, tag.id),
        {
          // eslint-disable-next-line lingui/no-unlocalized-strings -- Firestore enum value, not UI text
          taggedItemType: "profile",
          taggedItemId: user.uid,
          definitionId: tag.id,
        },
      );
      return tag;
    },

    async removeFromMyProfile(tagId) {
      const user = await requireUser(client);
      await deleteDoc(
        doc(client.firestore, "publicUser", user.uid, TAGS, tagId),
      );
    },
  };
}
