import {
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  where,
  Timestamp,
  type DocumentData,
  type DocumentReference,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { onAuthStateChanged } from "firebase/auth";
import { t } from "@lingui/core/macro";
import { DEFAULT_AGENDA_SECONDS } from "@/utils/agenda";
import { ApiError } from "../../api";
import type { FirebaseClient } from "../client";
import type {
  AgendaItem,
  AgendaItemType,
  Community,
  EventSettings,
  Membership,
  MembershipStatus,
  OnboardingStep,
  PrePostAttribute,
  PrePostCard,
  PrePostLink,
  PublicUser,
  SocialLink,
} from "../../types";
import {
  ALL_EVENT_SETTING_FLAGS,
  COMMUNITY_LINK_FIELDS,
  PRE_POST_ATTRIBUTES,
  SOCIAL_PLATFORMS,
} from "../../types";

export const membershipStatuses = new Set<MembershipStatus>([
  "owner",
  "admin",
  "moderator",
  "facilitator",
  "member",
  "banned",
  "nonmember",
  "attendee",
]);
export const onboardingSteps = new Set<OnboardingStep>([
  "brandSpace",
  "createTemplate",
  "hostEvent",
  "inviteSomeone",
]);
export const memberStatuses = new Set<MembershipStatus>([
  "owner",
  "admin",
  "moderator",
  "facilitator",
  "member",
]);

export function asRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

export function stringValue(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export function optionalBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

export function optionalNumber(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export function optionalIsoDate(value: unknown): string | undefined {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value !== "string") return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

export function requiredString(value: unknown, field: string): string {
  const result = stringValue(value);
  if (!result) throw new ApiError("invalid", t`Invalid or missing ${field}`);
  return result;
}

export async function requireUser(client: FirebaseClient) {
  await new Promise<void>((resolve) => {
    const unsubscribe = onAuthStateChanged(client.auth, () => {
      unsubscribe();
      resolve();
    });
  });
  const user = client.auth.currentUser;
  console.log("Current user:", user);
  if (!user)
    throw new ApiError("invalid", t`You must be signed in to continue.`);
  return user;
}

// Social links are stored as `[{socialMediaKey, url}]`; unknown platforms and empty URLs are dropped.
function socialLinks(value: unknown): SocialLink[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const { socialMediaKey, url } = asRecord(item);
    const platform = SOCIAL_PLATFORMS.find((known) => known === socialMediaKey);
    return platform && typeof url === "string" && url
      ? [{ platform, url }]
      : [];
  });
}

export function mapPublicUser(
  userId: string,
  value: unknown,
  fallback?: PublicUser,
): PublicUser {
  const data = asRecord(value);
  return {
    id: userId,
    displayName:
      stringValue(data.displayName) ??
      fallback?.displayName ??
      // This is a fallback value, exempt it:
      // eslint-disable-next-line lingui/no-unlocalized-strings
      `User-${userId.slice(0, 4)}`,
    ...((stringValue(data.imageUrl) ?? fallback?.imageUrl)
      ? { imageUrl: stringValue(data.imageUrl) ?? fallback?.imageUrl }
      : {}),
    ...(stringValue(data.about) ? { about: stringValue(data.about) } : {}),
    ...(data.appRole === "owner" ? { isAppOwner: true } : {}),
    ...(socialLinks(data.socialMediaItems).length > 0
      ? { socialLinks: socialLinks(data.socialMediaItems) }
      : {}),
  };
}

export async function getPublicUser(
  client: FirebaseClient,
  userId: string,
  fallback?: PublicUser,
): Promise<PublicUser> {
  const snapshot = await getDoc(doc(client.firestore, "publicUser", userId));
  return mapPublicUser(userId, snapshot.data(), fallback);
}

export function mapMembership(
  userId: string,
  communityId: string,
  value: unknown,
): Membership {
  const data = asRecord(value);
  const rawStatus = stringValue(data.status);
  const status =
    rawStatus && membershipStatuses.has(rawStatus as MembershipStatus)
      ? (rawStatus as MembershipStatus)
      : "nonmember";
  const requestStatus = stringValue(data.requestStatus);
  return {
    userId: stringValue(data.userId) ?? userId,
    communityId: stringValue(data.communityId) ?? communityId,
    status,
    ...(requestStatus === "pending" ||
    requestStatus === "approved" ||
    requestStatus === "denied"
      ? { requestStatus }
      : {}),
    ...(data.invisible === true ? { invisible: true } : {}),
  };
}

export function mapEventSettings(value: unknown): EventSettings | undefined {
  const data = asRecord(value);
  const settings: EventSettings = {};
  for (const flag of ALL_EVENT_SETTING_FLAGS) {
    if (typeof data[flag] === "boolean") settings[flag] = data[flag];
  }
  if (typeof data.autoEndGracePeriodMinutes === "number") {
    settings.autoEndGracePeriodMinutes = data.autoEndGracePeriodMinutes;
  }
  return Object.keys(settings).length > 0 ? settings : undefined;
}

// Communities that predate event settings keep them as feature flags.
function communityEventSettings(
  data: Record<string, unknown>,
  flags: string[],
): EventSettings {
  return (
    mapEventSettings(data.eventSettings) ?? {
      chat: flags.includes("chat"),
      alwaysRecord: flags.includes("alwaysRecord"),
      showChatMessagesInRealTime: true,
      talkingTimer: true,
      agendaPreview: true,
    }
  );
}

export function mapCommunity(id: string, value: unknown): Community {
  const data = asRecord(value);
  const flags = stringArray(data.enabledFeatureFlags);
  const rawSettings = asRecord(data.communitySettings);
  const boolSetting = (key: string, defaultValue: boolean) =>
    data.communitySettings == null
      ? flags.includes(key)
      : optionalBoolean(rawSettings[key], defaultValue);
  const displayIds = stringArray(data.displayIds);

  return {
    id,
    displayId: displayIds[0] ?? id,
    displayIds,
    name: requiredString(data.name, "community name"),
    ...(stringValue(data.tagLine)
      ? { tagLine: stringValue(data.tagLine) }
      : {}),
    ...(stringValue(data.description)
      ? { description: stringValue(data.description) }
      : {}),
    ...(stringValue(data.contactEmail)
      ? { contactEmail: stringValue(data.contactEmail) }
      : {}),
    ...Object.fromEntries(
      COMMUNITY_LINK_FIELDS.filter((field) => stringValue(data[field])).map(
        (field) => [field, stringValue(data[field])],
      ),
    ),
    ...(stringValue(data.profileImageUrl)
      ? { profileImageUrl: stringValue(data.profileImageUrl) }
      : {}),
    ...(stringValue(data.bannerImageUrl)
      ? { bannerImageUrl: stringValue(data.bannerImageUrl) }
      : {}),
    isPublic: optionalBoolean(data.isPublic, false),
    ...(stringValue(data.themeLightColor)
      ? { themeLightColor: stringValue(data.themeLightColor) }
      : {}),
    ...(stringValue(data.themeDarkColor)
      ? { themeDarkColor: stringValue(data.themeDarkColor) }
      : {}),
    creatorId: requiredString(data.creatorId, "community creator ID"),
    ...(optionalIsoDate(data.createdDate)
      ? { createdDate: optionalIsoDate(data.createdDate) }
      : {}),
    settings: {
      allowDonations: boolSetting("allowDonations", true),
      allowUnofficialTemplates: boolSetting("allowUnofficialTemplates", false),
      dontAllowMembersToCreateMeetings: boolSetting(
        "dontAllowMembersToCreateMeetings",
        true,
      ),
      enableDiscussionThreads: boolSetting("enableDiscussionThreads", true),
      requireApprovalToJoin: boolSetting("requireApprovalToJoin", false),
      enableHostless: boolSetting("enableHostless", true),
      disableEmailDigests: boolSetting("disableEmailDigests", false),
      multiplePeopleOnStage: boolSetting("multiplePeopleOnStage", false),
      multipleVideoTypes: boolSetting("multipleVideoTypes", false),
      enableUpdatedLiveMeetingMobile: boolSetting(
        "enableUpdatedLiveMeetingMobile",
        false,
      ),
      enableAVCheck: boolSetting("enableAVCheck", true),
      ...(typeof rawSettings.featuredOrder === "number"
        ? { featuredOrder: rawSettings.featuredOrder }
        : {}),
    },
    eventSettings: communityEventSettings(data, flags),
    onboardingSteps: stringArray(data.onboardingSteps).filter(
      (step): step is OnboardingStep =>
        onboardingSteps.has(step as OnboardingStep),
    ),
    allowAdditionalRegistrationField: stringArray(data.internalFlags).includes(
      "allowAdditionalRegistrationField",
    ),
    isOnboardingOverviewEnabled: optionalBoolean(
      data.isOnboardingOverviewEnabled,
      false,
    ),
  };
}

export async function getCommunity(
  client: FirebaseClient,
  communityId: string,
): Promise<Community> {
  const snapshot = await getDoc(
    doc(client.firestore, "community", communityId),
  );
  if (!snapshot.exists())
    throw new ApiError("notFound", t`Community not found`);
  return mapCommunity(snapshot.id, snapshot.data());
}

const agendaItemTypes = new Set<AgendaItemType>([
  "text",
  "video",
  "image",
  "poll",
  "wordCloud",
  "userSuggestions",
]);

export function mapAgendaItems(value: unknown): AgendaItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((raw): AgendaItem[] => {
    const item = asRecord(raw);
    const id = stringValue(item.id);
    if (!id) return [];
    const type =
      id === "user-submitted"
        ? "userSuggestions"
        : agendaItemTypes.has(item.type as AgendaItemType)
          ? (item.type as AgendaItemType)
          : "text";
    return [
      {
        id,
        type,
        ...(stringValue(item.title) ? { title: stringValue(item.title) } : {}),
        ...(stringValue(item.content)
          ? { content: stringValue(item.content) }
          : {}),
        ...(stringValue(item.imageUrl)
          ? { imageUrl: stringValue(item.imageUrl) }
          : {}),
        ...(item.videoType === "youtube" ||
        item.videoType === "vimeo" ||
        item.videoType === "url"
          ? { videoType: item.videoType }
          : {}),
        ...(stringValue(item.videoUrl)
          ? { videoUrl: stringValue(item.videoUrl) }
          : {}),
        ...(Array.isArray(item.pollAnswers)
          ? { pollAnswers: stringArray(item.pollAnswers) }
          : {}),
        ...(typeof item.timeInSeconds === "number"
          ? { timeInSeconds: item.timeInSeconds }
          : {}),
      },
    ];
  });
}

export function mapPrePostCard(value: unknown): PrePostCard | undefined {
  const data = asRecord(value);
  if (Object.keys(data).length === 0) return undefined;
  const urls = Array.isArray(data.prePostUrls) ? data.prePostUrls : [];
  return {
    headline: stringValue(data.headline) ?? "",
    message: stringValue(data.message) ?? "",
    links: urls.map((raw): PrePostLink => {
      const link = asRecord(raw);
      const attributes = Array.isArray(link.attributes) ? link.attributes : [];
      return {
        ...(stringValue(link.buttonText)
          ? { buttonText: stringValue(link.buttonText) }
          : {}),
        ...(stringValue(link.surveyUrl)
          ? { url: stringValue(link.surveyUrl) }
          : {}),
        attributes: attributes.flatMap((attribute) => {
          const { type, queryParam } = asRecord(attribute);
          return PRE_POST_ATTRIBUTES.includes(type as PrePostAttribute)
            ? [
                {
                  type: type as PrePostAttribute,
                  queryParam: stringValue(queryParam) ?? "",
                },
              ]
            : [];
        }),
      };
    }),
  };
}

export function storedCard(card: PrePostCard, type: "preEvent" | "postEvent") {
  return {
    headline: card.headline,
    message: card.message,
    type,
    prePostUrls: card.links.map((link) => ({
      buttonText: link.buttonText ?? null,
      surveyUrl: link.url ?? null,
      attributes: link.attributes,
    })),
  };
}

// Stored field names and values, not UI text.
/* eslint-disable lingui/no-unlocalized-strings */
function storedAgendaItem(
  item: AgendaItem,
  previous?: Record<string, unknown>,
) {
  return {
    ...previous,
    id: item.id,
    type: item.type,
    title: item.title ?? "",
    content: item.content ?? "",
    videoType: item.videoType ?? "url",
    videoUrl: item.videoUrl ?? "",
    imageUrl: item.imageUrl ?? "",
    pollAnswers: item.pollAnswers ?? [],
    timeInSeconds: item.timeInSeconds ?? DEFAULT_AGENDA_SECONDS,
    suggestionsButtonText: "",
  };
}

/* eslint-enable lingui/no-unlocalized-strings */

// Reads the stored agenda, lets `edit` change it, and writes it back in one transaction. Steps `edit` leaves
// alone are written back exactly as stored, so fields this app does not show are never lost.
export async function editAgenda(
  client: FirebaseClient,
  reference: DocumentReference,
  edit: (items: Record<string, unknown>[]) => Record<string, unknown>[],
) {
  await runTransaction(client.firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    const stored = snapshot.data()?.agendaItems;
    const items = Array.isArray(stored) ? stored.map(asRecord) : [];
    transaction.update(reference, { agendaItems: edit(items) });
  });
}

export const upsertStep =
  (item: AgendaItem) => (items: Record<string, unknown>[]) => {
    const index = items.findIndex((existing) => existing.id === item.id);
    return index < 0
      ? [...items, storedAgendaItem(item)]
      : items.map((existing, i) =>
          i === index ? storedAgendaItem(item, existing) : existing,
        );
  };

export const deleteStep =
  (itemId: string) => (items: Record<string, unknown>[]) =>
    items.filter((existing) => existing.id !== itemId);

export const reorderSteps =
  (ids: string[]) => (items: Record<string, unknown>[]) => {
    const byId = new Map(
      items.map((existing) => [existing.id as string, existing]),
    );
    if (ids.length !== items.length || !ids.every((id) => byId.has(id))) {
      throw new ApiError(
        "invalid",
        t`Error in updating agenda ordering. Please refresh.`,
      );
    }
    return ids.map((id) => byId.get(id)!);
  };

function requiredReference(
  snapshot: QueryDocumentSnapshot<DocumentData> | undefined,
  entity: string,
): DocumentReference<DocumentData> {
  if (!snapshot) throw new ApiError("notFound", t`${entity} not found`);
  return snapshot.ref;
}

export async function findCollectionGroupDocument(
  client: FirebaseClient,
  collectionName: string,
  id: string,
): Promise<DocumentReference<DocumentData>> {
  const matches = await getDocs(
    query(
      collectionGroup(client.firestore, collectionName),
      where("id", "==", id),
      limit(1),
    ),
  );
  return requiredReference(matches.docs[0], collectionName);
}

/**
 * The server turned the request down, as opposed to failing. The SDK reports `functions/failed-precondition`;
 * the same-origin path reports the HTTP status name, `FAILED_PRECONDITION`.
 */
export function isCallableRefusal(error: unknown): error is Error {
  const code = (error as { code?: unknown } | null)?.code;
  return (
    error instanceof Error &&
    typeof code === "string" &&
    /(^|\/)(failed-precondition|invalid-argument)$/.test(
      code.toLowerCase().replaceAll("_", "-"),
    )
  );
}
