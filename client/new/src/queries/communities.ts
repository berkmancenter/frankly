import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useApi } from "@/api/ApiProvider";
import type { Api, NewCommunityInput } from "@/api/api";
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

export function useCreateCommunity(communityId: string) {
  const api = useApi();
  const invalidate = useInvalidateMembership(communityId);
  return useMutation({
    mutationFn: (input: NewCommunityInput) => api.communities.create(input),
    onSuccess: invalidate,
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
