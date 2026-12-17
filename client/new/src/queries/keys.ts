/**
 * Query keys are the *parameterization* of server state: every key is a pure function of the
 * ids it depends on, hierarchical so a whole subtree can be invalidated with one prefix
 * (`qk.community(id)`), and never built by hand at a call site.
 *
 * Unobserved queries are garbage-collected by TanStack Query (`gcTime`), which is the
 * "auto-disposed" half of the state-management model.
 */
export const qk = {
  me: () => ["me"] as const,
  user: (userId: string) => ["users", userId] as const,
  userTags: (userId: string) => ["users", userId, "tags"] as const,
  userEmail: (userId: string, communityId: string) =>
    ["users", userId, "email", communityId] as const,
  tagSuggestions: (input: string) => ["tags", "suggest", input] as const,
  myEvents: () => ["me", "events"] as const,
  notificationSettings: (communityId: string) =>
    ["me", "notifications", communityId] as const,

  communities: () => ["communities"] as const,
  myCommunities: () => ["communities", "mine"] as const,
  communityByDisplayId: (displayId: string) =>
    ["communities", "by-display-id", displayId] as const,
  /** Prefix for everything that belongs to one community. */
  community: (communityId: string) => ["community", communityId] as const,
  membership: (communityId: string) =>
    ["community", communityId, "membership"] as const,
  members: (communityId: string) =>
    ["community", communityId, "members"] as const,
  joinRequests: (communityId: string) =>
    ["community", communityId, "join-requests"] as const,
  /** Under `members`, so a change to the directory refreshes one person's role too. */
  userMembership: (communityId: string, userId: string) =>
    ["community", communityId, "members", userId] as const,
  prePostEnabled: (communityId: string) =>
    ["community", communityId, "pre-post-enabled"] as const,
  donationsEnabled: (communityId: string) =>
    ["community", communityId, "donations-enabled"] as const,
  externalIntegrations: (communityId: string) =>
    ["community", communityId, "external-integrations"] as const,
  template: (communityId: string, templateId: string) =>
    ["community", communityId, "templates", templateId] as const,
  templateEvents: (communityId: string, templateId: string) =>
    ["community", communityId, "templates", templateId, "events"] as const,
  templateTags: (communityId: string) =>
    ["community", communityId, "template-tags"] as const,
  templates: (communityId: string) =>
    ["community", communityId, "templates"] as const,
  upcomingEvents: (communityId: string) =>
    ["community", communityId, "events", "upcoming"] as const,
  allEvents: (communityId: string) =>
    ["community", communityId, "events", "all"] as const,
  threads: (communityId: string) =>
    ["community", communityId, "threads"] as const,
  resources: (communityId: string) =>
    ["community", communityId, "resources"] as const,
  announcements: (communityId: string) =>
    ["community", communityId, "announcements"] as const,

  attendedTemplate: (templateId: string) =>
    ["templates", templateId, "attended"] as const,

  event: (eventId: string) => ["events", eventId] as const,
  eventMessages: (eventId: string) => ["events", eventId, "messages"] as const,
  calendarLinks: (eventId: string) =>
    ["events", eventId, "calendar-links"] as const,
  eventParticipants: (eventId: string) =>
    ["events", eventId, "participants"] as const,
  recordingSessions: (eventId: string) =>
    ["events", eventId, "recording-sessions"] as const,
  eventChat: (eventId: string) => ["events", eventId, "chat-data"] as const,
  /** The live chat on the event page; filled by a subscription, never fetched. */
  eventChatMessages: (eventId: string) =>
    ["events", eventId, "chat"] as const,
  eventSuggestionsPolls: (eventId: string) =>
    ["events", eventId, "suggestions-polls"] as const,
  /** Under `eventParticipants`, so an RSVP change refreshes both. */
  myParticipant: (eventId: string) =>
    ["events", eventId, "participants", "me"] as const,

  thread: (threadId: string) => ["threads", threadId] as const,
  threadComments: (threadId: string) =>
    ["threads", threadId, "comments"] as const,
  /** Under `threadComments`, so a new comment refreshes the preview too. */
  threadLatestComment: (threadId: string) =>
    ["threads", threadId, "comments", "latest"] as const,
};
