import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useApi } from "@/api/ApiProvider";
import type { Api, CommunityUpdate, NewCommunityInput } from "@/api/api";
import type { Community, MembershipStatus } from "@/api/types";
import { qk } from "./keys";

export const communityByDisplayIdQuery = (api: Api, displayId: string) =>
  queryOptions({
    queryKey: qk.communityByDisplayId(displayId),
    queryFn: () => api.communities.getByDisplayId(displayId),
    staleTime: 30_000,
  });

export const myCommunitiesQuery = (api: Api) =>
  queryOptions({
    queryKey: qk.myCommunities(),
    queryFn: () => api.communities.listMine(),
    staleTime: 30_000,
  });

export function useCommunity(displayId: string) {
  const api = useApi();
  return useQuery(communityByDisplayIdQuery(api, displayId));
}

export function useMyCommunities() {
  const api = useApi();
  return useQuery(myCommunitiesQuery(api));
}

/** Membership state changed: refresh `me`, the "my communities" list and anything permission-gated. */
function useInvalidateMembership(communityId: string) {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: qk.me() }),
      qc.invalidateQueries({ queryKey: qk.myCommunities() }),
      qc.invalidateQueries({ queryKey: qk.membership(communityId) }),
      // Invalidate the community's members list so mounted components refetch it
      qc.invalidateQueries({ queryKey: qk.members(communityId) }),
    ]);
}

export function useCreateCommunity() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: NewCommunityInput) => api.communities.create(input),
    // The community has no id until the server assigns one, so the caller cannot pass it in.
    // The creator becomes its owner, which changes `me` and the "my communities" list.
    onSuccess: ({ communityId }) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.me() }),
        qc.invalidateQueries({ queryKey: qk.myCommunities() }),
        qc.invalidateQueries({ queryKey: qk.membership(communityId) }),
      ]),
  });
}

export function useFollowCommunity(communityId: string) {
  const api = useApi();
  const invalidate = useInvalidateMembership(communityId);
  return useMutation({
    mutationFn: () => api.communities.follow(communityId),
    onSuccess: invalidate,
  });
}

export function useUnfollowCommunity(communityId: string) {
  const api = useApi();
  const invalidate = useInvalidateMembership(communityId);
  return useMutation({
    mutationFn: () => api.communities.unfollow(communityId),
    onSuccess: invalidate,
  });
}

export function useMembers(communityId: string) {
  const api = useApi();
  return useQuery({
    queryKey: qk.members(communityId),
    queryFn: () => api.communities.listMembers(communityId),
  });
}

/** One user's membership in a community, readable by any viewer (the member directory is not). */
export function useUserMembership(communityId: string | undefined, userId: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: qk.userMembership(communityId ?? '', userId ?? ''),
    queryFn: () => api.communities.getUserMembership(userId!, communityId!),
    enabled: !!communityId && !!userId,
  });
}

export function usePrePostEnabled(communityId: string, enabled = true) {
  const api = useApi();
  return useQuery({
    queryKey: qk.prePostEnabled(communityId),
    queryFn: () => api.communities.prePostEnabled(communityId),
    staleTime: 5 * 60_000,
    enabled,
  });
}

export function useDonationsEnabled(communityId: string) {
  const api = useApi();
  return useQuery({
    queryKey: qk.donationsEnabled(communityId),
    queryFn: () => api.communities.donationsEnabled(communityId),
    staleTime: 5 * 60_000,
  });
}

/** Saves an admin's changes to the community and refreshes everything that shows it. */
export function useUpdateCommunity() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      community,
      patch,
    }: {
      community: Community;
      patch: CommunityUpdate;
    }) => api.communities.update(community, patch),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.communities() }),
  });
}

export function useJoinRequests(communityId: string) {
  const api = useApi();
  return useQuery({
    queryKey: qk.joinRequests(communityId),
    queryFn: () => api.communities.listJoinRequests(communityId),
  });
}

export function useSetMemberRole(communityId: string) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      userId,
      status,
    }: {
      userId: string;
      status: MembershipStatus;
    }) => api.communities.setRole(communityId, userId, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.members(communityId) }),
  });
}

export function useResolveJoinRequest(communityId: string) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      userId: string;
      approve: boolean;
      role?: MembershipStatus;
    }) => api.communities.resolveJoinRequest({ communityId, ...input }),
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.joinRequests(communityId) }),
        qc.invalidateQueries({ queryKey: qk.members(communityId) }),
      ]),
  });
}
