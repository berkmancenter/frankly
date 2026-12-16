import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  updateDoc,
} from "firebase/firestore";
import type { Api } from "../../api";
import type { FirebaseClient } from "../client";
import type { Announcement } from "../../types";
import {
  asRecord,
  optionalIsoDate,
  requiredString,
  requireUser,
  stringValue,
} from "./shared";

function mapAnnouncement(
  id: string,
  communityId: string,
  value: unknown,
): Announcement {
  const data = asRecord(value);
  return {
    id,
    communityId,
    ...(stringValue(data.title) ? { title: stringValue(data.title) } : {}),
    message: requiredString(data.message, "announcement message"),
    creatorId: requiredString(data.creatorId, "announcement creator ID"),
    ...(optionalIsoDate(data.createdDate)
      ? { createdDate: optionalIsoDate(data.createdDate) }
      : {}),
  };
}

export function createAnnouncementsApi(
  client: FirebaseClient,
): Api["announcements"] {
  return {
    async list(communityId) {
      await requireUser(client);
      const snapshots = await getDocs(
        query(
          collection(client.firestore, "community", communityId, "announcements"),
          orderBy("createdDate", "desc"),
        ),
      );
      return snapshots.docs
        .filter((snapshot) => snapshot.data().announcementStatus !== "removed")
        .map((snapshot) =>
          mapAnnouncement(snapshot.id, communityId, snapshot.data()),
        );
    },

    async create(communityId, input) {
      const user = await requireUser(client);
      await client.functions.call("sendAnnouncement", {
        communityId,
        announcement: {
          announcementStatus: "active",
          creatorId: user.uid,
          createdDate: new Date().toISOString(),
          title: input.title ?? null,
          message: input.message,
        },
      });
    },

    async remove(communityId, announcementId) {
      await requireUser(client);
      await updateDoc(
        doc(client.firestore, "community", communityId, "announcements", announcementId),
        { announcementStatus: "removed" },
      );
    },
  };
}
