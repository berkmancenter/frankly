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
import type {
  Community,
  JoinRequest,
  MemberDetails,
  Membership,
} from "../../types";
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

/** The join request's own `status` vocabulary, translated to `Membership["requestStatus"]`. */
function mapRequestStatus(
  raw: string | undefined,
): Membership["requestStatus"] {
  if (raw === "approved" || raw === "denied") return raw;
  if (raw === "requested") return "pending";
  return undefined;
}

/**
 * A community that requires approval leaves no `memberships` doc until the request is
 * resolved (approved or denied), so a pending or denied request lives only in its own
 * `join-requests` doc — this is the one place both are read together.
 */
async function getCommunityMembership(
  client: FirebaseClient,
  userId: string,
  communityId: string,
): Promise<Membership> {
  const [membershipSnapshot, requestSnapshot] = await Promise.all([
    getDoc(
      doc(
        client.firestore,
        "memberships",
        userId,
        "community-membership",
        communityId,
      ),
    ),
    getDoc(
      doc(client.firestore, "community", communityId, "join-requests", userId),
    ),
  ]);
  const requestStatus = mapRequestStatus(
    stringValue(requestSnapshot.data()?.status),
  );
  return mapMembership(userId, communityId, {
    ...membershipSnapshot.data(),
    ...(requestStatus ? { requestStatus } : {}),
  });
}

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
  return getCommunityMembership(client, userId, communityId);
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

    async getMembership(communityId) {
      const user = await requireUser(client);
      return getCommunityMembership(client, user.uid, communityId);
    },

    async getUserMembership(userId, communityId) {
      await requireUser(client);
      const snapshot = await getDoc(
        doc(
          client.firestore,
          "memberships",
          userId,
          "community-membership",
          communityId,
        ),
      );
      return mapMembership(userId, communityId, snapshot.data());
    },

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
          const email = stringValue(detail.email);
          return {
            user: await getPublicUser(client, userId),
            membership,
            ...(email ? { email } : {}),
          };
        }),
      );
    },

    async update(community, patch) {
      await requireUser(client);
      const { displayId, settings, eventSettings, ...fields } = patch;
      // A field set to undefined (e.g. a removed logo) is cleared: send an explicit null so it
      // survives JSON serialization instead of being dropped from the payload.
      const json: Record<string, unknown> = {
        id: community.id,
        ...Object.fromEntries(
          Object.entries(fields).map(([key, value]) => [key, value ?? null]),
        ),
      };
      const keys = Object.keys(fields);
      if (displayId !== undefined) {
        // The new slug goes first and the old ones keep working.
        json.displayIds = [
          displayId,
          displayId.toLowerCase(),
          ...community.displayIds,
        ];
        keys.push("displayIds");
      }
      if (settings) {
        json.communitySettings = settings;
        keys.push("communitySettings");
      }
      if (eventSettings) {
        json.eventSettings = eventSettings;
        keys.push("eventSettings");
      }
      try {
        await client.functions.call("UpdateCommunity", {
          community: json,
          keys,
        });
      } catch (error) {
        if (isCallableRefusal(error)) {
          throw new ApiError("invalid", error.message);
        }
        throw error;
      }
    },

    async setRole(communityId, userId, status) {
      await requireUser(client);
      await client.functions.call("updateMembership", {
        communityId,
        userId,
        status,
        invisible: null,
      });
    },

    async listJoinRequests(communityId) {
      await requireUser(client);
      const requests = await getDocs(
        query(
          collection(
            client.firestore,
            "community",
            communityId,
            "join-requests",
          ),
          where("status", "==", "requested"),
        ),
      );
      return Promise.all(
        requests.docs.map(async (request): Promise<JoinRequest> => {
          const data = asRecord(request.data());
          const userId = stringValue(data.userId) ?? request.id;
          return {
            user: await getPublicUser(client, userId),
            communityId,
          };
        }),
      );
    },

    async resolveJoinRequest({ communityId, userId, approve, role }) {
      await requireUser(client);
      await client.functions.call("resolveJoinRequest", {
        communityId,
        userId,
        approve,
        ...(role ? { role } : {}),
      });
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
