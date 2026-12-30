import { doc, getDoc, setDoc } from "firebase/firestore";
import type { Api } from "../../api";
import type { FirebaseClient } from "../client";
import type { NotificationSettings } from "../../types";
import { asRecord, requireUser } from "./shared";

// An email setting is on unless it is explicitly `none`
const emailEnabled = (value: unknown) => value !== "none";
// Firestore field names, not UI text.
// eslint-disable-next-line lingui/no-unlocalized-strings
const emailType = (enabled: boolean) => (enabled ? "immediate" : "none");

function mapNotificationSettings(value: unknown): NotificationSettings {
  const data = asRecord(value);
  return {
    notifyAnnouncements: emailEnabled(data.notifyAnnouncements),
    notifyEvents: emailEnabled(data.notifyEvents),
  };
}

export function createNotificationsApi(
  client: FirebaseClient,
): Api["notifications"] {
  return {
    async get(communityId) {
      const user = await requireUser(client);
      const snapshot = await getDoc(
        doc(
          client.firestore,
          "privateUserData",
          user.uid,
          "communityUserSettings",
          communityId,
        ),
      );
      return mapNotificationSettings(snapshot.data());
    },

    async update(communityId, patch) {
      const user = await requireUser(client);
      const reference = doc(
        client.firestore,
        "privateUserData",
        user.uid,
        "communityUserSettings",
        communityId,
      );
      await setDoc(
        reference,
        {
          userId: user.uid,
          communityId,
          ...(patch.notifyAnnouncements !== undefined
            ? { notifyAnnouncements: emailType(patch.notifyAnnouncements) }
            : {}),
          ...(patch.notifyEvents !== undefined
            ? { notifyEvents: emailType(patch.notifyEvents) }
            : {}),
        },
        { merge: true },
      );
      return mapNotificationSettings((await getDoc(reference)).data());
    },
  };
}
