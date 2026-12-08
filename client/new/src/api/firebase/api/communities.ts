/* eslint-disable lingui/no-unlocalized-strings */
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
import { t } from "@lingui/core/macro";
import type { Api } from "../../api";
import { ApiError } from "../../api";
import type { FirebaseClient } from "../client";
import type { Community, MemberDetails, Membership } from "../../types";
import {
  asRecord,
  getPublicUser,
  isCallableRefusal,
  mapCommunity,
  mapMembership,
  memberStatuses,
  requiredString,
  requireUser,
  stringValue,
} from "./shared";

/**
 * Requests membership in a community that requires admin approval, in place of joining
 * directly: writes the join request doc (rather than promoting to member, which the
 * backend rejects for these communities) and reports it as a pending request.
 */
async function requestToJoinCommunity(
  client: FirebaseClient,
  userId: string,
  communityId: string,
): Promise<Membership> {
  const requestRef = doc(
    client.firestore,
    "community",
    communityId,
    "join-requests",
    userId,
  );
  const requestSnapshot = await getDoc(requestRef);
  const requestStatus = stringValue(requestSnapshot.data()?.status);
  if (!requestSnapshot.exists() || requestStatus === "denied") {
    await setDoc(
      requestRef,
      { userId, communityId, status: "requested" },
      { merge: true },
    );
  }
  const membershipSnapshot = await getDoc(
    doc(
      client.firestore,
      "memberships",
      userId,
      "community-membership",
      communityId,
    ),
  );
  const mappedRequestStatus: Membership["requestStatus"] =
    requestStatus === "approved" ? "approved" : "pending";
  return mapMembership(userId, communityId, {
    ...membershipSnapshot.data(),
    requestStatus: mappedRequestStatus,
  });
}

/** Joins (or rejoins) a community as a member. Shared with `events.join`, which follows on RSVP. */
export async function followCommunity(
  client: FirebaseClient,
  communityId: string,
): Promise<Membership> {
  const user = await requireUser(client);
  const communitySnapshot = await getDoc(
    doc(client.firestore, "community", communityId),
  );
  if (!communitySnapshot.exists()) {
    throw new ApiError("notFound", t`Community not found`);
  }
  const community = mapCommunity(communityId, communitySnapshot.data());
  if (community.settings.requireApprovalToJoin) {
    return requestToJoinCommunity(client, user.uid, communityId);
  }
  await client.functions.call("updateMembership", {
    communityId,
    userId: user.uid,
    status: "member",
    invisible: null,
  });
  const snapshot = await getDoc(
    doc(
      client.firestore,
      "memberships",
      user.uid,
      "community-membership",
      communityId,
    ),
  );
  if (!snapshot.exists()) {
    throw new ApiError("invalid", t`Membership update was not saved`);
  }
  return mapMembership(user.uid, communityId, snapshot.data());
}

export function createCommunitiesApi(
  client: FirebaseClient,
): Api["communities"] {
  return {
    async listMine() {
      const user = await requireUser(client);
      const memberships = await getDocs(
        collection(
          client.firestore,
          "memberships",
          user.uid,
          "community-membership",
        ),
      );
      const memberIds = memberships.docs
        .map((membership) =>
          mapMembership(user.uid, membership.id, membership.data()),
        )
        .filter((membership) => memberStatuses.has(membership.status))
        .map((membership) => membership.communityId);
      const communities = await Promise.all(
        memberIds.map(async (communityId) => {
          const snapshot = await getDoc(
            doc(client.firestore, "community", communityId),
          );
          return snapshot.exists()
            ? mapCommunity(snapshot.id, snapshot.data())
            : undefined;
        }),
      );
      return communities.filter(
        (community): community is Community => !!community,
      );
    },

    async getByDisplayId(displayId) {
      await requireUser(client);
      const matches = await getDocs(
        query(
          collection(client.firestore, "community"),
          where("displayIds", "array-contains", displayId),
          limit(1),
        ),
      );
      if (matches.docs[0]) {
        return mapCommunity(matches.docs[0].id, matches.docs[0].data());
      }
      const byId = await getDoc(doc(client.firestore, "community", displayId));
      if (!byId.exists())
        throw new ApiError("notFound", t`Community not found`);
      return mapCommunity(byId.id, byId.data());
    },

    follow: (communityId) => followCommunity(client, communityId),

    async unfollow(communityId) {
      const user = await requireUser(client);
      await client.functions.call("updateMembership", {
        communityId,
        userId: user.uid,
        status: "nonmember",
        invisible: null,
      });
      await deleteDoc(
        doc(
          client.firestore,
          "community",
          communityId,
          "join-requests",
          user.uid,
        ),
      );
    },

    async create({ name, displayId, isPublic }) {
      await requireUser(client);
      // The server assigns the real id; the client sends one only because the model requires it.
      const draftId = doc(collection(client.firestore, "community")).id;
      try {
        const response = await client.functions.call<
          { community: Record<string, unknown> },
          { communityId: string }
        >("createCommunity", {
          community: {
            id: draftId,
            name: name.trim(),
            displayIds: displayId ? [displayId] : [],
            isPublic,
            isOnboardingOverviewEnabled: true,
          },
        });
        return {
          communityId: response.communityId,
          displayId: displayId || response.communityId,
        };
      } catch (error) {
        if (isCallableRefusal(error)) {
          throw new ApiError("invalid", error.message);
        }
        throw error;
      }
    },

    async listMembers(communityId) {
      await requireUser(client);
      const membershipDocs = await getDocs(
        query(
          collectionGroup(client.firestore, "community-membership"),
          where("communityId", "==", communityId),
        ),
      );
      const userIds = membershipDocs.docs.map((membership) => {
        const value = asRecord(membership.data());
        const pathUserId = membership.ref.path.split("/")[1];
        return stringValue(value.userId) ?? pathUserId;
      });
      if (userIds.some((userId) => !userId)) {
        throw new ApiError("invalid", "A community membership has no user ID");
      }
      const response = asRecord(
        await client.functions.call("GetMembersData", {
          communityId,
          userIds,
        }),
      );
      if (!Array.isArray(response.membersDetailsList)) {
        throw new ApiError(
          "invalid",
          "GetMembersData returned an invalid response",
        );
      }
      const details = response.membersDetailsList;
      return Promise.all(
        details.map(async (value): Promise<MemberDetails> => {
          const detail = asRecord(value);
          const userId = requiredString(detail.id, "member user ID");
          const membership = mapMembership(
            userId,
            communityId,
            detail.membership,
          );
          return {
            user: await getPublicUser(client, userId),
            membership,
          };
        }),
      );
    },

    async prePostEnabled(communityId) {
      const response = asRecord(
        await client.functions.call("GetCommunityPrePostEnabled", {
          communityId,
        }),
      );
      return response.prePostEnabled === true;
    },

    async donationsEnabled(communityId) {
      const response = asRecord(
        await client.functions.call("GetCommunityDonationsEnabled", {
          communityId,
        }),
      );
      if (typeof response.donationsEnabled !== "boolean") {
        throw new ApiError(
          "invalid",
          "GetCommunityDonationsEnabled returned an invalid response",
        );
      }
      return response.donationsEnabled;
    },
  };
}
