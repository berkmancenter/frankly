import { doc, getDoc, setDoc, type DocumentData } from "firebase/firestore";
import type { Api } from "../../api";
import type { FirebaseClient } from "../client";
import type { ProfileUpdate } from "../../types";
import { asRecord, mapPublicUser, requireUser, stringValue } from "./shared";

export function createUsersApi(client: FirebaseClient): Api["users"] {
  return {
    async get(userId) {
      await requireUser(client);
      const snapshot = await getDoc(
        doc(client.firestore, "publicUser", userId),
      );
      if (!snapshot.exists()) {
        return mapPublicUser(userId, undefined);
      }
      return mapPublicUser(userId, snapshot.data());
    },

    async email(userId, communityId) {
      const user = await requireUser(client);
      if (user.uid === userId) return user.email ?? undefined;
      const response = asRecord(
        await client.functions.call("GetUserAdminDetails", {
          userIds: [userId],
          ...(communityId ? { communityId } : {}),
        }),
      );
      const details = Array.isArray(response.userAdminDetails)
        ? response.userAdminDetails
        : [];
      const match =
        details.map(asRecord).find((detail) => detail.userId === userId) ??
        asRecord(details[0]);
      return stringValue(match.email);
    },

    async updateMe(patch: ProfileUpdate) {
      const user = await requireUser(client);
      const reference = doc(client.firestore, "publicUser", user.uid);
      const changes: DocumentData = {
        ...(patch.displayName !== undefined
          ? { displayName: patch.displayName }
          : {}),
        ...(patch.about !== undefined ? { about: patch.about } : {}),
        ...(patch.imageUrl !== undefined ? { imageUrl: patch.imageUrl } : {}),
        ...(patch.socialLinks !== undefined
          ? {
              socialMediaItems: patch.socialLinks.map(({ platform, url }) => ({
                socialMediaKey: platform,
                url,
              })),
            }
          : {}),
      };
      // `merge` creates the document when the user never had one.
      await setDoc(reference, changes, { merge: true });
      return mapPublicUser(user.uid, (await getDoc(reference)).data());
    },
  };
}
