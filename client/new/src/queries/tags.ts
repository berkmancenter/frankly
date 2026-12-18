import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/api/ApiProvider";
import { qk } from "./keys";

/** Every tag on the community's templates, for the filter on the templates page. */
export function useTemplateTags(communityId: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: qk.templateTags(communityId ?? ""),
    queryFn: () => api.tags.listForTemplates(communityId!),
    enabled: !!communityId,
  });
}

/** Every tag on the community's resources, for the cards and the filter on the resources page. */
export function useResourceTags(communityId: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: qk.resourceTags(communityId ?? ""),
    queryFn: () => api.tags.listForResources(communityId!),
    enabled: !!communityId,
  });
}

export function useUserTags(userId: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: qk.userTags(userId ?? ""),
    queryFn: () => api.tags.listForUser(userId!),
    enabled: !!userId,
  });
}

export function useTagSuggestions(input: string) {
  const api = useApi();
  const text = input.trim();
  return useQuery({
    queryKey: qk.tagSuggestions(text),
    queryFn: () => api.tags.suggest(text),
    enabled: !!text,
  });
}

/** Looks up or creates the shared definition for a tag title. */
export function useDefineTag() {
  const api = useApi();
  return useMutation({ mutationFn: (title: string) => api.tags.define(title) });
}

/** Applies a set of tag additions and removals to one resource, then refreshes the community's resource tags. */
export function useSaveResourceTags(communityId: string) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      resourceId,
      add,
      remove,
    }: {
      resourceId: string;
      add: string[];
      remove: string[];
    }) => {
      await Promise.all([
        ...add.map((tagId) =>
          api.tags.addToResource(communityId, resourceId, tagId),
        ),
        ...remove.map((tagId) =>
          api.tags.removeFromResource(communityId, resourceId, tagId),
        ),
      ]);
    },
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.resourceTags(communityId) }),
  });
}

/** Adds and removes tags on the signed-in user's own profile. */
export function useProfileTagMutations(userId: string) {
  const api = useApi();
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: qk.userTags(userId) });
  return {
    add: useMutation({
      mutationFn: (title: string) => api.tags.addToMyProfile(title),
      onSuccess: refresh,
    }),
    remove: useMutation({
      mutationFn: (tagId: string) => api.tags.removeFromMyProfile(tagId),
      onSuccess: refresh,
    }),
  };
}

/** The user's email, for themselves and community admins only (`enabled` says whether to ask). */
export function useUserEmail(
  userId: string,
  communityId: string | undefined,
  enabled: boolean,
) {
  const api = useApi();
  return useQuery({
    queryKey: qk.userEmail(userId, communityId ?? ""),
    queryFn: async () => (await api.users.email(userId, communityId)) ?? null,
    enabled,
  });
}
