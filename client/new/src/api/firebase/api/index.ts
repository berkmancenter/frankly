import type { Api } from "../../api";
import type { FirebaseClient } from "../client";
import { createAnnouncementsApi } from "./announcements";
import { createCommunitiesApi } from "./communities";
import { createEventsApi } from "./events";
import { createExternalIntegrationsApi } from "./externalIntegrations";
import { createMeApi } from "./me";
import { createNotificationsApi } from "./notifications";
import { createResourcesApi } from "./resources";
import { createTagsApi } from "./tags";
import { createTemplatesApi } from "./templates";
import { createThreadsApi } from "./threads";
import { createUsersApi } from "./users";

export function createFirebaseApi(client: FirebaseClient): Api {
  return {
    me: createMeApi(client),
    users: createUsersApi(client),
    tags: createTagsApi(client),
    notifications: createNotificationsApi(client),
    communities: createCommunitiesApi(client),
    templates: createTemplatesApi(client),
    events: createEventsApi(client),
    threads: createThreadsApi(client),
    resources: createResourcesApi(client),
    announcements: createAnnouncementsApi(client),
    externalIntegrations: createExternalIntegrationsApi(client),
  };
}
