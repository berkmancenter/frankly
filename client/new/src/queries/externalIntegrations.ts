import { useQuery } from "@tanstack/react-query";
import { useApi } from "@/api/ApiProvider";
import { qk } from "./keys";

export function useExternalIntegrations(communityId: string) {
  const api = useApi();
  return useQuery({
    queryKey: qk.externalIntegrations(communityId),
    queryFn: () => api.externalIntegrations.list(communityId),
  });
}
