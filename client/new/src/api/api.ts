import type {
  BreakoutAssignmentMethod,
  AgendaItem,
  Announcement,
  Community,
  CommunityResource,
  BreakoutRoomRecord,
  ChatRecord,
  CommunitySettings,
  DiscussionThread,
  DiscussionThreadComment,
  EmotionType,
  CalendarLinks,
  Event,
  EventChatMessage,
  EventMessage,
  EventSettings,
  EventSettingsUpdate,
  EventUpdate,
  ExternalIntegration,
  ExternalIntegrationInput,
  JoinRequest,
  PollRecord,
  PrePostCard,
  RecordingSession,
  RegistrantRecord,
  SuggestionRecord,
  SurveyAnswer,
  SurveyQuestion,
  MemberDetails,
  Me,
  Membership,
  MembershipStatus,
  NewEventInput,
  Participant,
  NotificationSettings,
  ProfileUpdate,
  PublicUser,
  ResourceTag,
  Tag,
  Template,
  TemplateTag,
} from "./types";

export type ApiErrorCode = "notFound" | "invalid";

/** Where an event lives: enough to address its documents. */
export type EventRef = Pick<Event, "communityId" | "templateId" | "id">;

export interface ChatListener {
  onChange(messages: EventChatMessage[]): void;
  onError(error: Error): void;
}

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  constructor(code: ApiErrorCode, message: string) {
    super(message);
    this.name = "ApiError";
    this.code = code;
  }
}

/** What an admin can change on a community; absent fields are left alone. */
export interface CommunityUpdate {
  name?: string;
  /** The new URL slug; the old ones keep working. */
  displayId?: string;
  tagLine?: string;
  description?: string;
  contactEmail?: string;
  websiteUrl?: string;
  blueskyUrl?: string;
  facebookUrl?: string;
  linkedinUrl?: string;
  twitterUrl?: string;
  youtubeUrl?: string;
  instagramUrl?: string;
  profileImageUrl?: string;
  themeLightColor?: string;
  themeDarkColor?: string;
  settings?: CommunitySettings;
  eventSettings?: EventSettings;
}

export interface NewCommunityInput {
  name: string;
  /** URL slug: `/space/:displayId`. */
  displayId: string;
  isPublic: boolean;
}

export interface ParticipantWithUser {
  participant: Participant;
  user: PublicUser;
}

export type Vote = "like" | "dislike" | "neutral";

/** The client-facing data surface, independent of its Firebase implementation. */
export interface Api {
  externalIntegrations: {
    list(communityId: string): Promise<ExternalIntegration[]>;
    /** Admin-only URL, stored separately from the public integration metadata. */
    getWebhookUrl(communityId: string, integrationId: string): Promise<string>;
    upsert(
      input: ExternalIntegrationInput,
    ): Promise<{ integrationId: string; secret?: string }>;
    rotateSecret(communityId: string, integrationId: string): Promise<string>;
    delete(communityId: string, integrationId: string): Promise<void>;
  };

  me: {
    get(): Promise<Me>;
  };

  users: {
    get(userId: string): Promise<PublicUser>;
    /** Saves the signed-in user's own profile and returns it as stored. */
    updateMe(patch: ProfileUpdate): Promise<PublicUser>;
    /**
     * A user's email, which only they and the admins of `communityId` may see. Undefined when
     * it is not available.
     */
    email(userId: string, communityId?: string): Promise<string | undefined>;
  };

  tags: {
    /** Every tag on the community's templates. */
    listForTemplates(communityId: string): Promise<TemplateTag[]>;
    listForUser(userId: string): Promise<Tag[]>;
    /** Every tag on the community's resources. */
    listForResources(communityId: string): Promise<ResourceTag[]>;
    /** Existing tags whose title starts with `input`. */
    suggest(input: string): Promise<Tag[]>;
    /** The shared definition for `title`, created when it is new. */
    define(title: string): Promise<Tag>;
    /** Puts an existing tag on a resource; a no-op when it is already there. */
    addToResource(
      communityId: string,
      resourceId: string,
      tagId: string,
    ): Promise<void>;
    removeFromResource(
      communityId: string,
      resourceId: string,
      tagId: string,
    ): Promise<void>;
    setForTemplate(
      communityId: string,
      templateId: string,
      tags: Tag[],
    ): Promise<void>;
    /** Tags the signed-in user's profile, creating the shared definition when it is new. */
    addToMyProfile(title: string): Promise<Tag>;
    removeFromMyProfile(tagId: string): Promise<void>;
  };

  notifications: {
    /** The user's email settings for a community (both on until they say otherwise). */
    get(communityId: string): Promise<NotificationSettings>;
    update(
      communityId: string,
      patch: Partial<NotificationSettings>,
    ): Promise<NotificationSettings>;
  };

  communities: {
    listMine(): Promise<Community[]>;
    getByDisplayId(displayId: string): Promise<Community>;
    follow(communityId: string): Promise<Membership>;
    unfollow(communityId: string): Promise<void>;
    /**
     * The current user's membership in this community, including a pending (or denied) join
     * request: a community that requires approval leaves no `memberships` doc until the
     * request is resolved, so that status lives only in the request itself.
     */
    getMembership(communityId: string): Promise<Membership>;
    /**
     * Another user's membership in this community, from the one membership doc any signed-in
     * user may read (unlike the member directory, which only admins may ask for). A user with
     * no membership doc is a nonmember; their join request, if any, is not visible here.
     */
    getUserMembership(userId: string, communityId: string): Promise<Membership>;
    /** The full member directory: only community admins may list it. */
    listMembers(communityId: string): Promise<MemberDetails[]>;
    donationsEnabled(communityId: string): Promise<boolean>;
    /** Whether this community shows pre- and post-event cards. */
    prePostEnabled(communityId: string): Promise<boolean>;
    /**
     * Creates a community owned by the current user. Rejects with `ApiError("invalid")` (and a
     * readable message) when the server refuses it, e.g. the URL is already taken.
     */
    create(
      input: NewCommunityInput,
    ): Promise<{ communityId: string; displayId: string }>;
    /** Saves an admin's changes. Rejects with `ApiError("invalid")` when the server refuses them, e.g. the URL is taken. */
    update(community: Community, patch: CommunityUpdate): Promise<void>;
    /** Gives a member another role. */
    setRole(
      communityId: string,
      userId: string,
      status: MembershipStatus,
    ): Promise<void>;
    /** People waiting to be let in, oldest first. */
    listJoinRequests(communityId: string): Promise<JoinRequest[]>;
    /** Lets someone in (with `role`, default member) or turns them away. */
    resolveJoinRequest(input: {
      communityId: string;
      userId: string;
      approve: boolean;
      role?: MembershipStatus;
    }): Promise<void>;
  };

  templates: {
    list(communityId: string): Promise<Template[]>;
    get(communityId: string, templateId: string): Promise<Template>;
    create(
      communityId: string,
      input: Pick<Template, "title" | "description" | "image">,
    ): Promise<Template>;
    update(
      template: Template,
      patch: Pick<Template, "title" | "description" | "image">,
    ): Promise<Template>;
    /** Saves the card shown after sign-up (`pre`) or after the event (`post`); `null` removes it. */
    updatePrePost(
      template: Template,
      which: "pre" | "post",
      card: PrePostCard | null,
    ): Promise<void>;
    clearAgenda(template: Template): Promise<void>;
    upsertAgendaItem(template: Template, item: AgendaItem): Promise<void>;
    deleteAgendaItem(template: Template, itemId: string): Promise<void>;
    reorderAgenda(template: Template, ids: string[]): Promise<void>;
  };

  events: {
    listUpcoming(communityId: string): Promise<Event[]>;
    listAll(communityId: string): Promise<Event[]>;
    /** The template's public events that have not happened yet, soonest first. */
    listForTemplate(communityId: string, templateId: string): Promise<Event[]>;
    /** Active events the signed-in user is registered for, across every community. */
    listMine(): Promise<Event[]>;
    create(input: NewEventInput): Promise<Event>;
    get(
      communityId: string,
      templateId: string,
      eventId: string,
    ): Promise<Event>;
    listParticipants(eventId: string): Promise<ParticipantWithUser[]>;
    /**
     * The signed-in user's own registration, or `undefined` if they never RSVP'd. Readable even
     * where `listParticipants` is not: hostless and livestream events only let hosts and
     * moderators list everyone, but anyone may read their own doc.
     */
    getMyParticipant(eventId: string): Promise<Participant | undefined>;
    /** RSVPs the signed-in user; with `joinCommunity` they also follow the community. */
    join(
      event: Event,
      options?: { joinCommunity?: boolean; survey?: SurveyAnswer[] },
    ): Promise<void>;
    /** Withdraws an RSVP: the signed-in user's, or `participantId`'s when the host or a moderator removes them. */
    leave(event: Event, participantId?: string): Promise<void>;
    cancel(event: Event): Promise<void>;
    /** Announcements to the event's participants, newest first. */
    listMessages(event: Event): Promise<EventMessage[]>;
    calendarLinks(event: Event): Promise<CalendarLinks>;
    /** Posts an announcement to the event's participants (the server also emails them). */
    sendMessage(event: Event, message: string): Promise<void>;
    removeMessage(event: Event, messageId: string): Promise<void>;
    /**
     * Follows the event's chat: `onChange` gets the latest messages, newest first, as soon as
     * they are known and again on every change (the sender's own appear at once, `pending`).
     * Returns the function that stops following.
     */
    subscribeChat(event: EventRef, listener: ChatListener): () => void;
    /** Writes a line to the event's chat; `subscribeChat` reports it, so nothing is returned. */
    sendChatMessage(event: EventRef, message: string): Promise<void>;
    /** Takes a chat line down; allowed for its author and moderators. */
    removeChatMessage(event: EventRef, messageId: string): Promise<void>;
    update(event: Event, patch: EventUpdate): Promise<Event>;
    /** Resets the event's agenda to the template's current one; who is going is untouched. */
    refreshFromTemplate(event: Event): Promise<void>;
    clearAgenda(event: Event): Promise<void>;
    /** Adds the step, or replaces the one with the same id. */
    upsertAgendaItem(event: Event, item: AgendaItem): Promise<void>;
    deleteAgendaItem(event: Event, itemId: string): Promise<void>;
    /** Puts the steps in this order; rejects when the ids no longer match the agenda. */
    reorderAgenda(event: Event, ids: string[]): Promise<void>;
    /** Saves the sign-up questions used to match people into breakout rooms. */
    saveSurveyQuestions(
      event: Event,
      questions: SurveyQuestion[],
    ): Promise<void>;
    /** Changes how people are split into breakout rooms (defining breakouts if they were not yet). */
    updateBreakoutSettings(
      event: Event,
      patch: {
        assignmentMethod?: BreakoutAssignmentMethod;
        targetParticipants?: number;
      },
    ): Promise<void>;
    /** Saves the card shown after sign-up (`pre`) or after the event (`post`); `null` removes it. */
    updatePrePost(
      event: Event,
      which: "pre" | "post",
      card: PrePostCard | null,
    ): Promise<void>;
    updateSettings(event: Event, settings: EventSettingsUpdate): Promise<Event>;
    hasAttendedTemplate(templateId: string): Promise<boolean>;
    /** Who signed up, with member details; for admins only. */
    registrants(event: Event): Promise<RegistrantRecord[]>;
    /** The rooms people were split into during the event. */
    breakoutRooms(event: Event): Promise<BreakoutRoomRecord[]>;
    /** Everything said in chat during the event, in every room. */
    chatMessages(event: Event): Promise<ChatRecord[]>;
    /** What people suggested and answered to polls during the event. */
    suggestionsAndPolls(
      event: Event,
    ): Promise<{ suggestions: SuggestionRecord[]; polls: PollRecord[] }>;
    recordingSessions(event: Event): Promise<RecordingSession[]>;
    /** Short-lived links to the event's video files; rejects when they are not ready yet. */
    recordingUrls(event: Event): Promise<string[]>;
    /** The same for the transcripts. */
    transcriptUrls(event: Event): Promise<string[]>;
    /** Asks the server to look again for files a stopped recording is missing. */
    repairRecording(sessionId: string): Promise<{ noTranscript: boolean }>;
  };

  threads: {
    list(communityId: string): Promise<DiscussionThread[]>;
    get(communityId: string, threadId: string): Promise<DiscussionThread>;
    create(
      communityId: string,
      input: { title?: string; content: string; imageUrl?: string },
    ): Promise<DiscussionThread>;
    update(
      communityId: string,
      threadId: string,
      patch: { content?: string; imageUrl?: string },
    ): Promise<DiscussionThread>;
    vote(
      communityId: string,
      threadId: string,
      vote: Vote,
    ): Promise<DiscussionThread>;
    setEmotion(
      communityId: string,
      threadId: string,
      emotion: EmotionType | null,
    ): Promise<DiscussionThread>;
    listComments(
      communityId: string,
      threadId: string,
    ): Promise<DiscussionThreadComment[]>;
    /** The newest comment that has not been deleted, for a post's preview; null when there is none. */
    latestComment(
      communityId: string,
      threadId: string,
    ): Promise<DiscussionThreadComment | null>;
    addComment(
      communityId: string,
      threadId: string,
      input: { comment: string; replyToCommentId?: string },
    ): Promise<DiscussionThreadComment>;
  };

  resources: {
    /** Link preview lookup (title + image) for the "paste a URL" step. */
    preview(url: string): Promise<{ title: string; image?: string }>;
    list(communityId: string): Promise<CommunityResource[]>;
    create(
      communityId: string,
      input: { title: string; url: string; image?: string },
    ): Promise<CommunityResource>;
    update(
      communityId: string,
      resourceId: string,
      patch: Partial<Pick<CommunityResource, "title" | "url" | "image">>,
    ): Promise<CommunityResource>;
    remove(communityId: string, resourceId: string): Promise<void>;
  };

  announcements: {
    list(communityId: string): Promise<Announcement[]>;
    create(
      communityId: string,
      input: { title?: string; message: string },
    ): Promise<void>;
    remove(communityId: string, announcementId: string): Promise<void>;
  };
}
