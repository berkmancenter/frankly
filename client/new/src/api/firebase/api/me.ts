import { collection, getDocs } from "firebase/firestore";
import type { Api } from "../../api";
import type { FirebaseClient } from "../client";
import type { PublicUser } from "../../types";
import { getPublicUser, mapMembership, requireUser } from "./shared";

export function createMeApi(client: FirebaseClient): Api["me"] {
  return {
    async get() {
      const user = await requireUser(client);
      const membershipSnapshot = await getDocs(
        collection(
          client.firestore,
          "memberships",
          user.uid,
          "community-membership",
        ),
      );
      const userFallback: PublicUser = {
        id: user.uid,
        // This is a fallback value, exempt it:
        // eslint-disable-next-line lingui/no-unlocalized-strings
        displayName: user.displayName ?? `User-${user.uid.slice(0, 4)}`,
        ...(user.photoURL ? { imageUrl: user.photoURL } : {}),
      };
      const [publicUser, memberships] = await Promise.all([
        getPublicUser(client, user.uid, userFallback),
        membershipSnapshot.docs.map((membership) =>
          mapMembership(user.uid, membership.id, membership.data()),
        ),
      ]);
      return { user: publicUser, memberships };
    },
  };
}
