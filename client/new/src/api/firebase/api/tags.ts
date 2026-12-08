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
import type { Tag, TemplateTag } from "../../types";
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
        return templateId && definitionId
          ? [{ templateId, definitionId }]
          : [];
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

    async addToMyProfile(title) {
      const user = await requireUser(client);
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
      await setDoc(doc(client.firestore, "publicUser", user.uid, TAGS, id), {
        // eslint-disable-next-line lingui/no-unlocalized-strings -- Firestore enum value, not UI text
        taggedItemType: "profile",
        taggedItemId: user.uid,
        definitionId: id,
      });
      return { id, title: clean };
    },

    async removeFromMyProfile(tagId) {
      const user = await requireUser(client);
      await deleteDoc(
        doc(client.firestore, "publicUser", user.uid, TAGS, tagId),
      );
    },
  };
}
