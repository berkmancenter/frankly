import { queryOptions, useQuery } from '@tanstack/react-query';
import { useApi } from '@/api/ApiProvider';
import type { Api } from '@/api/api';
import type { Membership, PublicUser } from '@/api/types';
import { qk } from './keys';

export const meQuery = (api: Api) =>
  queryOptions({
    queryKey: qk.me(),
    queryFn: () => api.me.get(),
    staleTime: 60_000,
  });

export const userQuery = (api: Api, userId: string) =>
  queryOptions({
    queryKey: qk.user(userId),
    queryFn: () => api.users.get(userId),
    staleTime: 5 * 60_000,
  });

/** The signed-in user plus all of their memberships. */
export function useMe() {
  const api = useApi();
  return useQuery(meQuery(api));
}

export function useCurrentUser(): PublicUser | undefined {
  return useMe().data?.user;
}

export function useCurrentUserId(): string | undefined {
  return useMe().data?.user.id;
}

/**
 * The current user's membership in a community, including a pending or denied join request.
 * `undefined` only while it loads, or when no community id is given yet. A community that
 * requires approval leaves no `memberships` doc until the request is resolved, so that status
 * can't come from `useMe`'s bundled memberships (there is nothing there to find) — this reads
 * the community directly instead.
 */
export function useMembership(communityId: string | undefined): Membership | undefined {
  return useMembershipQuery(communityId).data;
}

/** `useMembership` with the query's state, for a scope that must not render before it loads. */
export function useMembershipQuery(communityId: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: qk.membership(communityId ?? ''),
    queryFn: () => api.communities.getMembership(communityId!),
    enabled: !!communityId,
  });
}

export function useUser(userId: string | undefined) {
  const api = useApi();
  return useQuery({ ...userQuery(api, userId ?? ''), enabled: !!userId });
}
