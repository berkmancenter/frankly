import { t } from "@lingui/core/macro";
import {
  collection,
  deleteDoc,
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
import type { CommunityResource } from "../../types";
import {
  asRecord,
  optionalIsoDate,
  requiredString,
  requireUser,
  stringValue,
} from "./shared";

function mapResource(
  id: string,
  communityId: string,
  value: unknown,
): CommunityResource {
  const data = asRecord(value);
  return {
    id,
    communityId,
    title: requiredString(data.title, "resource title"),
    url: requiredString(data.url, "resource URL"),
    ...(stringValue(data.image) ? { image: stringValue(data.image) } : {}),
    ...(optionalIsoDate(data.createdDate)
      ? { createdDate: optionalIsoDate(data.createdDate) }
      : {}),
  };
}

export function createResourcesApi(client: FirebaseClient): Api["resources"] {
  return {
    async preview(url) {
      const key = import.meta.env.VITE_LINK_PREVIEW_API_KEY;
      if (!key) {
        // i18n: shown to the site admin configuring link previews, not a typical end user
        throw new ApiError(
          "invalid",
          t`Link preview is not configured. Set VITE_LINK_PREVIEW_API_KEY.`,
        );
      }
      const parsedUrl = new URL(url);
      if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
        throw new ApiError(
          "invalid",
          t`Only HTTP and HTTPS links can be previewed.`,
        );
      }
      const response = await fetch(
        `https://api.linkpreview.net/?key=${encodeURIComponent(key)}&q=${encodeURIComponent(url)}`,
      );
      if (!response.ok) {
        throw new Error(t`Link preview request failed (${response.status})`);
      }
      const preview = asRecord(await response.json());
      return {
        title: requiredString(preview.title, "link preview title"),
        ...(stringValue(preview.image)
          ? { image: stringValue(preview.image) }
          : {}),
      };
    },

    async list(communityId) {
      await requireUser(client);
      const snapshots = await getDocs(
        collection(
          client.firestore,
          "community",
          communityId,
          "community-resources",
        ),
      );
      return snapshots.docs.map((snapshot) =>
        mapResource(snapshot.id, communityId, snapshot.data()),
      );
    },

    async create(communityId, input) {
      const user = await requireUser(client);
      const resourceRef = doc(
        collection(
          client.firestore,
          "community",
          communityId,
          "community-resources",
        ),
      );
      const createdDate = new Date().toISOString();
      await setDoc(resourceRef, {
        id: resourceRef.id,
        communityId,
        creatorId: user.uid,
        title: input.title,
        url: input.url,
        image: input.image ?? null,
        createdDate: serverTimestamp(),
      });
      return mapResource(resourceRef.id, communityId, {
        id: resourceRef.id,
        communityId,
        title: input.title,
        url: input.url,
        image: input.image,
        createdDate,
      });
    },

    async update(communityId, resourceId, patch) {
      await requireUser(client);
      const resourceRef = doc(
        client.firestore,
        "community",
        communityId,
        "community-resources",
        resourceId,
      );
      const changes: Record<string, unknown> = {};
      // eslint-disable-next-line lingui/no-unlocalized-strings -- link-preview field names
      for (const key of ["title", "url", "image"] as const) {
        if (key in patch) changes[key] = patch[key] ?? deleteField();
      }
      if (Object.keys(changes).length > 0)
        await updateDoc(resourceRef, changes);
      const snapshot = await getDoc(resourceRef);
      if (!snapshot.exists())
        throw new ApiError("notFound", t`Resource not found`);
      return mapResource(resourceId, communityId, snapshot.data());
    },

    async remove(communityId, resourceId) {
      await requireUser(client);
      await deleteDoc(
        doc(
          client.firestore,
          "community",
          communityId,
          "community-resources",
          resourceId,
        ),
      );
    },
  };
}
