import { t } from "@lingui/core/macro";
import {
  collection,
  collectionGroup,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type DocumentData,
  type DocumentReference,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import type { Api, EventRef, ParticipantWithUser } from "../../api";
import { ApiError } from "../../api";
import type { FirebaseClient } from "../client";
import type {
  BreakoutRoomRecord,
  ChatRecord,
  EmotionType,
  Event,
  EventChatMessage,
  EventMessage,
  EventType,
  MembershipStatus,
  NewEventInput,
  Participant,
  PollRecord,
  RecordingSession,
  RegistrantRecord,
  SuggestionRecord,
  SurveyQuestion,
} from "../../types";
import { followCommunity } from "./communities";
import {
  asRecord,
  deleteStep,
  editAgenda,
  findCollectionGroupDocument,
  getCommunity,
  mapAgendaItems,
  mapEventSettings,
  mapPrePostCard,
  mapMembership,
  membershipStatuses,
  memberStatuses,
  optionalBoolean,
  optionalIsoDate,
  optionalNumber,
  getPublicUser,
  reorderSteps,
  requiredString,
  requireUser,
  stringArray,
  stringValue,
  storedCard,
  upsertStep,
} from "./shared";

export function eventDocument(
  client: FirebaseClient,
  communityId: string,
  templateId: string,
  eventId: string,
) {
  return doc(
    client.firestore,
    "community",
    communityId,
    "templates",
    templateId,
    "events",
    eventId,
  );
}

// Every event has one chat; breakout rooms have their own, under the live meeting.
const CHAT_ID = "community_chat";
// Stored values, not UI text.
const CHAT_ACTIVE = "active";
const CHAT_REMOVED = "removed";
// How much of the chat's history is followed; Flutter follows the same amount.
const CHAT_HISTORY = 200;

function chatMessages(client: FirebaseClient, event: EventRef) {
  return collection(
    eventDocument(client, event.communityId, event.templateId, event.id),
    "chats",
    CHAT_ID,
    "messages",
  );
}

// Reactions share the collection (they carry `emotionType`); the chat shows only text.
function mapChatMessage(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): EventChatMessage[] {
  // Pending writes have no server time yet; the estimate keeps the line in place.
  // eslint-disable-next-line lingui/no-unlocalized-strings
  const data = snapshot.data({ serverTimestamps: "estimate" });
  const creatorId = stringValue(data.creatorId);
  const createdAt = optionalIsoDate(data.createdDate);
  if (!creatorId || !createdAt || data.emotionType) return [];
  const status = stringValue(data.membershipStatusSnapshot);
  return [
    {
      id: snapshot.id,
      creatorId,
      message: stringValue(data.message) ?? "",
      createdAt,
      pending: snapshot.metadata.hasPendingWrites,
      removed: data.messageStatus === CHAT_REMOVED,
      ...(status && membershipStatuses.has(status as MembershipStatus)
        ? { senderStatus: status as MembershipStatus }
        : {}),
    },
  ];
}

function mapBreakout(value: unknown): Event["breakout"] {
  if (typeof value !== "object" || value === null) return undefined;
  const data = asRecord(value);
  return {
    assignmentMethod:
      data.assignmentMethod === "smartMatch" ? "smartMatch" : "targetPerRoom",
    targetParticipants: optionalNumber(data.targetParticipants, 8),
  };
}

function mapSurveyQuestions(value: unknown): SurveyQuestion[] | undefined {
  const questions = asRecord(value).breakoutQuestions;
  if (!Array.isArray(questions) || questions.length === 0) return undefined;
  return questions.flatMap((raw): SurveyQuestion[] => {
    const question = asRecord(raw);
    const id = stringValue(question.id);
    const title = stringValue(question.title);
    if (!id || !title) return [];
    const structured = (
      Array.isArray(question.answers) ? question.answers : []
    ).flatMap((raw) => {
      const answer = asRecord(raw);
      const answerId = stringValue(answer.id);
      if (!answerId || !Array.isArray(answer.options)) return [];
      const options = answer.options.flatMap((option) => {
        const { id: optionId, title: optionTitle } = asRecord(option);
        return stringValue(optionId)
          ? [
              {
                id: stringValue(optionId)!,
                title: stringValue(optionTitle) ?? "",
              },
            ]
          : [];
      });
      return [{ id: answerId, options }];
    });
    return [
      {
        id,
        title,
        type: question.type === "freeText" ? "freeText" : "multipleChoice",
        options: structured.flatMap((answer) => answer.options),
        answers: structured,
      },
    ];
  });
}

function mapEvent(
  id: string,
  value: unknown,
  communityDisplayId: string,
): Event {
  const data = asRecord(value);
  const eventType = stringValue(data.eventType);
  const validEventType: EventType =
    eventType === "hosted" ||
    eventType === "hostless" ||
    eventType === "livestream"
      ? eventType
      : data.liveStreamInfo != null
        ? "livestream"
        : "hosted";
  return {
    id,
    communityId: requiredString(data.communityId, "event community ID"),
    communityDisplayId,
    templateId: requiredString(data.templateId, "event template ID"),
    creatorId: requiredString(data.creatorId, "event creator ID"),
    status: data.status === "canceled" ? "canceled" : "active",
    eventType: validEventType,
    ...(stringValue(data.title) ? { title: stringValue(data.title) } : {}),
    ...(stringValue(data.description)
      ? { description: stringValue(data.description) }
      : {}),
    ...(stringValue(data.image) ? { image: stringValue(data.image) } : {}),
    ...(optionalIsoDate(data.scheduledTime)
      ? { scheduledTime: optionalIsoDate(data.scheduledTime) }
      : {}),
    ...(optionalIsoDate(data.endedAt)
      ? { endedAt: optionalIsoDate(data.endedAt) }
      : {}),
    durationInMinutes: optionalNumber(data.durationInMinutes, 60),
    isPublic: optionalBoolean(data.isPublic, false),
    ...(stringValue(data.prerequisiteTemplateId)
      ? { prerequisiteTemplateId: stringValue(data.prerequisiteTemplateId) }
      : {}),
    isLocked: optionalBoolean(data.isLocked, false),
    agendaItems: mapAgendaItems(data.agendaItems),
    hasLiveStream:
      typeof data.liveStreamInfo === "object" && data.liveStreamInfo !== null,
    ...(mapBreakout(data.breakoutRoomDefinition)
      ? { breakout: mapBreakout(data.breakoutRoomDefinition) }
      : {}),
    ...(mapSurveyQuestions(data.breakoutRoomDefinition)
      ? { surveyQuestions: mapSurveyQuestions(data.breakoutRoomDefinition) }
      : {}),
    ...(mapPrePostCard(data.preEventCardData)
      ? { preEventCard: mapPrePostCard(data.preEventCardData) }
      : {}),
    ...(mapPrePostCard(data.postEventCardData)
      ? { postEventCard: mapPrePostCard(data.postEventCardData) }
      : {}),
    ...(mapEventSettings(data.eventSettings)
      ? { eventSettings: mapEventSettings(data.eventSettings) }
      : {}),
    ...(typeof data.maxParticipants === "number"
      ? { maxParticipants: data.maxParticipants }
      : {}),
    ...(typeof data.participantCountEstimate === "number"
      ? { participantCountEstimate: data.participantCountEstimate }
      : {}),
    ...(typeof data.registrationCount === "number"
      ? { registrationCount: data.registrationCount }
      : {}),
    ...(typeof data.presentParticipantCountEstimate === "number"
      ? {
          presentParticipantCountEstimate: data.presentParticipantCountEstimate,
        }
      : {}),
    ...(optionalIsoDate(data.createdDate)
      ? { createdDate: optionalIsoDate(data.createdDate) }
      : {}),
  };
}

function mapParticipant(
  snapshot: QueryDocumentSnapshot<DocumentData>,
  eventId: string,
): Participant {
  const data = snapshot.data();
  const status = stringValue(data.status);
  return {
    userId: stringValue(data.id) ?? snapshot.id,
    eventId,
    status: status === "canceled" || status === "banned" ? status : "active",
    isPresent: optionalBoolean(data.isPresent, false),
    ...(optionalIsoDate(data.createdDate)
      ? { createdDate: optionalIsoDate(data.createdDate) }
      : {}),
  };
}

// Sets up the streaming service for a livestream event: the public ids go on the event, and the stream's address and
// key go in a private document that only the host can read.
async function provisionLiveStream(
  client: FirebaseClient,
  communityId: string,
) {
  const response = asRecord(
    await client.functions.call("CreateLiveStream", { communityId }),
  );
  const muxId = stringValue(response.muxId);
  const muxPlaybackId = stringValue(response.muxPlaybackId);
  if (!muxId || !muxPlaybackId) {
    throw new ApiError("invalid", t`The live stream could not be set up.`);
  }
  return {
    liveStreamInfo: { muxId, muxPlaybackId },
    privateInfo: {
      streamServerUrl: stringValue(response.streamServerUrl) ?? "",
      streamKey: stringValue(response.streamKey) ?? "",
    },
  };
}

const savePrivateLiveStreamInfo = (
  reference: DocumentReference,
  info: { streamServerUrl: string; streamKey: string },
) => setDoc(doc(reference, "private-live-stream-info", reference.id), info);

// Changes some fields of the event's breakout definition, in one transaction. With no definition yet, the defaults
// are stored along with the change; otherwise only the given fields are touched.
async function editBreakouts(
  client: FirebaseClient,
  event: Event,
  fields: Record<string, unknown>,
) {
  const user = await requireUser(client);
  const reference = eventDocument(
    client,
    event.communityId,
    event.templateId,
    event.id,
  );
  await runTransaction(client.firestore, async (transaction) => {
    const snapshot = await transaction.get(reference);
    const definition = snapshot.data()?.breakoutRoomDefinition;
    if (definition && typeof definition === "object") {
      transaction.update(
        reference,
        Object.fromEntries(
          // Firestore field paths, not UI text.
          /* eslint-disable lingui/no-unlocalized-strings */
          Object.entries(fields).map(([key, value]) => [
            `breakoutRoomDefinition.${key}`,
            /* eslint-enable lingui/no-unlocalized-strings */
            value,
          ]),
        ),
      );
    } else {
      transaction.update(reference, {
        breakoutRoomDefinition: {
          creatorId: user.uid,
          targetParticipants: 8,
          breakoutQuestions: [],
          categories: [],
          // Stored value, not UI text.

          assignmentMethod: "targetPerRoom",
          ...fields,
        },
      });
    }
  });
}

async function listAllEvents(
  client: FirebaseClient,
  communityId: string,
): Promise<Event[]> {
  await requireUser(client);
  const [snapshots, community] = await Promise.all([
    getDocs(
      query(
        collectionGroup(client.firestore, "events"),
        where("communityId", "==", communityId),
      ),
    ),
    getCommunity(client, communityId),
  ]);
  return snapshots.docs
    .map((snapshot) =>
      mapEvent(snapshot.id, snapshot.data(), community.displayId),
    )
    .filter((event) => event.status === "active")
    .sort(
      (left, right) =>
        Date.parse(right.scheduledTime ?? "") -
        Date.parse(left.scheduledTime ?? ""),
    );
}

// A time as a callable sends it: an ISO string, milliseconds, or Firestore's seconds pair.
function callableTime(value: unknown): string | undefined {
  if (typeof value === "number") return new Date(value).toISOString();
  const pair = asRecord(value);
  const seconds = pair.seconds ?? pair._seconds;
  if (typeof seconds === "number")
    return new Date(seconds * 1000).toISOString();
  return optionalIsoDate(value);
}

// Where a download function puts its links.
const RECORDINGS_KEY = "recordings";
const TRANSCRIPTS_KEY = "transcripts";

// The links in a download function's answer under `key`; an empty list means the files are not ready.
function fileUrls(body: unknown, key: string): string[] {
  const list = asRecord(body)[key];
  const urls = (Array.isArray(list) ? list : [])
    .map((entry) => stringValue(asRecord(entry).url) ?? "")
    .filter((url) => url !== "");
  if (urls.length === 0)
    throw new ApiError("notFound", t`The files are still being prepared`);
  return urls;
}

function mapRecordingSession(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): RecordingSession {
  const data = snapshot.data();
  const keys = Object.keys(asRecord(data.artifactPaths));
  const status = stringValue(data.status);
  const stoppedAt = optionalIsoDate(data.stoppedAt);
  return {
    id: snapshot.id,
    status:
      status === "starting" ||
      status === "recording" ||
      status === "stopping" ||
      status === "stopped"
        ? status
        : "failed",
    ...(stoppedAt ? { stoppedAt } : {}),
    hasRecorder: !!stringValue(data.agoraSid),
    hasTranscriber: !!stringValue(data.agoraRttAgentId),
    videoParts: keys.filter((key) => key.startsWith("complete_mp4")).length,
    transcriptParts: keys.filter((key) => key.startsWith("complete_trx"))
      .length,
  };
}

// The text of the choice made for each sign-up question, by position; "" for a question left unanswered.
function surveyAnswerTexts(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => {
    const question = asRecord(entry);
    if (question.type === "freeText")
      return stringValue(question.freeTextAnswer) ?? "";
    const chosen = stringValue(question.answerOptionId);
    if (!chosen || !Array.isArray(question.answers)) return "";
    for (const group of question.answers) {
      const options = asRecord(group).options;
      if (!Array.isArray(options)) continue;
      const match = options
        .map(asRecord)
        .find((option) => option.id === chosen);
      if (match) return stringValue(match.title) ?? "";
    }
    return "";
  });
}

export function createEventsApi(client: FirebaseClient): Api["events"] {
  return {
    async listUpcoming(communityId) {
      const events = await listAllEvents(client, communityId);
      const now = Date.now() - 15 * 60_000;
      return events.filter(
        (event) =>
          event.status === "active" &&
          event.isPublic &&
          !event.endedAt &&
          event.scheduledTime &&
          Date.parse(event.scheduledTime) >= now,
      );
    },

    listAll: (communityId) => listAllEvents(client, communityId),

    async listForTemplate(communityId, templateId) {
      await requireUser(client);
      const [snapshots, community] = await Promise.all([
        getDocs(
          query(
            collection(
              client.firestore,
              "community",
              communityId,
              "templates",
              templateId,
              "events",
            ),
            where("isPublic", "==", true),
            where(
              "scheduledTime",
              ">",
              Timestamp.fromMillis(Date.now() - 15 * 60_000),
            ),
            orderBy("scheduledTime"),
          ),
        ),
        getCommunity(client, communityId),
      ]);
      return snapshots.docs
        .map((snapshot) =>
          mapEvent(snapshot.id, snapshot.data(), community.displayId),
        )
        .filter((event) => event.status === "active");
    },

    async listMine() {
      const user = await requireUser(client);
      const participants = await getDocs(
        query(
          collectionGroup(client.firestore, "event-participants"),
          where("id", "==", user.uid),
          where("status", "==", "active"),
        ),
      );
      // A participant document lives under its event: .../events/{eventId}/event-participants/{id}.
      const eventSnapshots = await Promise.all(
        participants.docs.flatMap((participant) => {
          const event = participant.ref.parent.parent;
          return event ? [getDoc(event)] : [];
        }),
      );
      const displayIds = new Map<string, string>();
      const events: Event[] = [];
      for (const snapshot of eventSnapshots) {
        if (!snapshot.exists()) continue;
        const communityId = stringValue(snapshot.data().communityId);
        if (!communityId) continue;
        if (!displayIds.has(communityId)) {
          displayIds.set(
            communityId,
            (await getCommunity(client, communityId)).displayId,
          );
        }
        events.push(
          mapEvent(snapshot.id, snapshot.data(), displayIds.get(communityId)!),
        );
      }
      return events.filter((event) => event.status === "active");
    },

    async create(input: NewEventInput) {
      const user = await requireUser(client);
      const [community, templateSnapshot] = await Promise.all([
        getCommunity(client, input.communityId),
        getDoc(
          doc(
            client.firestore,
            "community",
            input.communityId,
            "templates",
            input.templateId,
          ),
        ),
      ]);
      const template = asRecord(templateSnapshot.data());
      const eventCollection = collection(
        client.firestore,
        "community",
        input.communityId,
        "templates",
        input.templateId,
        "events",
      );
      const eventRef = doc(eventCollection);
      const scheduledTime = new Date(input.scheduledTime);
      if (Number.isNaN(scheduledTime.getTime())) {
        throw new ApiError("invalid", t`Invalid event schedule`);
      }
      const stream =
        input.eventType === "livestream"
          ? await provisionLiveStream(client, input.communityId)
          : undefined;
      const eventData: DocumentData = {
        ...(stream ? { liveStreamInfo: stream.liveStreamInfo } : {}),
        id: eventRef.id,
        collectionPath: eventCollection.path,
        communityId: input.communityId,
        templateId: input.templateId,
        creatorId: user.uid,
        status: "active",
        eventType: input.eventType,
        title:
          // This is a fallback value, exempt it:
          // eslint-disable-next-line lingui/no-unlocalized-strings
          input.title ?? stringValue(template.title) ?? "My custom event",
        description: stringValue(template.description) ?? "",
        image: stringValue(template.image) ?? "",
        createdDate: serverTimestamp(),
        scheduledTime: Timestamp.fromDate(scheduledTime),
        durationInMinutes: input.durationInMinutes,
        isPublic: input.isPublic,
        minParticipants: 0,
        isLocked: false,
        agendaItems: Array.isArray(template.agendaItems)
          ? template.agendaItems
          : [],
        ...(template.preEventCardData != null
          ? { preEventCardData: template.preEventCardData }
          : {}),
        ...(template.postEventCardData != null
          ? { postEventCardData: template.postEventCardData }
          : {}),
        ...(template.prerequisiteTemplateId != null
          ? { prerequisiteTemplateId: template.prerequisiteTemplateId }
          : {}),
        eventSettings: template.eventSettings ?? community.eventSettings,
      };
      const existingMembership = await getDoc(
        doc(
          client.firestore,
          "memberships",
          user.uid,
          "community-membership",
          input.communityId,
        ),
      );
      const membership = mapMembership(
        user.uid,
        input.communityId,
        existingMembership.data(),
      );
      if (!memberStatuses.has(membership.status)) {
        await client.functions.call("updateMembership", {
          communityId: input.communityId,
          userId: user.uid,
          status: "attendee",
          invisible: null,
        });
      }
      await setDoc(eventRef, eventData);
      if (stream) await savePrivateLiveStreamInfo(eventRef, stream.privateInfo);
      await client.functions.call("createEvent", { eventPath: eventRef.path });
      const savedEvent = await getDoc(eventRef);
      if (!savedEvent.exists()) {
        throw new ApiError("notFound", t`Created event was not found`);
      }
      return mapEvent(savedEvent.id, savedEvent.data(), community.displayId);
    },

    async get(communityId, templateId, eventId) {
      await requireUser(client);
      const [snapshot, community] = await Promise.all([
        getDoc(eventDocument(client, communityId, templateId, eventId)),
        getCommunity(client, communityId),
      ]);
      if (!snapshot.exists()) {
        throw new ApiError("notFound", t`This event was not found.`);
      }
      return mapEvent(snapshot.id, snapshot.data(), community.displayId);
    },

    async join(event, options) {
      const user = await requireUser(client);
      const reference = eventDocument(
        client,
        event.communityId,
        event.templateId,
        event.id,
      );
      // Read it fresh: it may have been canceled since the page loaded.
      const current = await getDoc(reference);
      if (current.data()?.status === "canceled") {
        throw new ApiError(
          "invalid",
          t`Sorry, this event was canceled, so you cannot join it.`,
        );
      }
      const membership = await getDoc(
        doc(
          client.firestore,
          "memberships",
          user.uid,
          "community-membership",
          event.communityId,
        ),
      );
      const status = stringValue(membership.data()?.status);
      // Anyone who RSVPs becomes at least an attendee of the community; members keep their rank.
      if (!status || status === "nonmember") {
        await client.functions.call("updateMembership", {
          communityId: event.communityId,
          userId: user.uid,
          status: "attendee",
          invisible: null,
        });
      }
      await setDoc(
        doc(reference, "event-participants", user.uid),
        {
          id: user.uid,
          communityId: event.communityId,
          templateId: event.templateId,
          status: "active",
          ...(event.surveyQuestions?.length
            ? {
                breakoutRoomSurveyQuestions: event.surveyQuestions.map(
                  (question) => {
                    const answer = options?.survey?.find(
                      (candidate) => candidate.questionId === question.id,
                    );
                    return {
                      id: question.id,
                      title: question.title,
                      type: question.type,
                      answerOptionId: answer?.answerOptionId ?? "",
                      answers: question.answers,
                      ...(answer?.freeText !== undefined
                        ? { freeTextAnswer: answer.freeText }
                        : {}),
                    };
                  },
                ),
              }
            : {}),
          ...(event.scheduledTime
            ? {
                scheduledTime: Timestamp.fromDate(
                  new Date(event.scheduledTime),
                ),
              }
            : {}),
          ...(user.email ? { email: user.email } : {}),
          ...(user.displayName ? { name: user.displayName } : {}),
          createdDate: serverTimestamp(),
        },
        { merge: true },
      );
      if (options?.joinCommunity)
        await followCommunity(client, event.communityId);
      // The server sends the confirmation email; the RSVP itself already succeeded without it.
      void client.functions
        .call("joinEvent", { ...current.data(), id: event.id })
        .catch(() => undefined);
    },

    async leave(event, participantId) {
      const user = await requireUser(client);
      const id = participantId ?? user.uid;
      await setDoc(
        doc(
          eventDocument(client, event.communityId, event.templateId, event.id),
          "event-participants",
          id,
        ),
        { id, status: "canceled", lastUpdatedTime: serverTimestamp() },
        { merge: true },
      );
    },

    async cancel(event) {
      await requireUser(client);
      await updateDoc(
        eventDocument(client, event.communityId, event.templateId, event.id),
        { status: "canceled" },
      );
    },

    async listMessages(event) {
      await requireUser(client);
      const snapshots = await getDocs(
        query(
          collection(
            eventDocument(
              client,
              event.communityId,
              event.templateId,
              event.id,
            ),
            "event-messages",
          ),
          orderBy("createdAt", "desc"),
        ),
      );
      return snapshots.docs.flatMap((snapshot): EventMessage[] => {
        const data = snapshot.data();
        const message = stringValue(data.message);
        const creatorId = stringValue(data.creatorId);
        return message && creatorId
          ? [
              {
                id: snapshot.id,
                creatorId,
                message,
                createdAt: optionalIsoDate(data.createdAt) ?? "",
              },
            ]
          : [];
      });
    },

    async sendMessage(event, message) {
      const user = await requireUser(client);
      await client.functions.call("sendEventMessage", {
        communityId: event.communityId,
        templateId: event.templateId,
        eventId: event.id,
        eventMessage: { creatorId: user.uid, message },
      });
    },

    async removeMessage(event, messageId) {
      await requireUser(client);
      await deleteDoc(
        doc(
          eventDocument(client, event.communityId, event.templateId, event.id),
          "event-messages",
          messageId,
        ),
      );
    },

    subscribeChat(event, listener) {
      let stop: (() => void) | undefined;
      let stopped = false;
      // Sign-in is settled asynchronously, but the caller needs a way to stop at once.
      requireUser(client)
        .then(() => {
          if (stopped) return;
          stop = onSnapshot(
            query(
              chatMessages(client, event),
              orderBy("createdDate", "desc"),
              limit(CHAT_HISTORY),
            ),
            // Because the created date is unchanged, acknowledgement is suppressed,
            // so we need to watch the metadata as well
            { includeMetadataChanges: true },
            (snapshot) => {
              const messages = snapshot.docs.flatMap(mapChatMessage);
              // Firestore orders a pending write by its missing server time, not the estimate.
              messages.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
              listener.onChange(messages);
            },
            listener.onError,
          );
        })
        .catch((error: unknown) =>
          listener.onError(
            error instanceof Error ? error : new Error(String(error)),
          ),
        );
      return () => {
        stopped = true;
        stop?.();
      };
    },

    async sendChatMessage(event, message) {
      const user = await requireUser(client);
      // The sender's role, as of now: the rules check a moderator's claim against the real one.
      const membership = await getDoc(
        doc(
          client.firestore,
          "memberships",
          user.uid,
          "community-membership",
          event.communityId,
        ),
      );
      const status = membership.exists()
        ? mapMembership(user.uid, event.communityId, membership.data()).status
        : undefined;
      await setDoc(doc(chatMessages(client, event)), {
        message,
        creatorId: user.uid,
        createdDate: serverTimestamp(),
        messageStatus: CHAT_ACTIVE,
        broadcast: false,
        ...(status ? { membershipStatusSnapshot: status } : {}),
      });
    },

    async removeChatMessage(event, messageId) {
      await requireUser(client);
      await updateDoc(doc(chatMessages(client, event), messageId), {
        messageStatus: CHAT_REMOVED,
      });
    },

    async update(event, patch) {
      await requireUser(client);
      const reference = eventDocument(
        client,
        event.communityId,
        event.templateId,
        event.id,
      );
      // Becoming a livestream needs a stream set up, once.
      const stream =
        patch.eventType === "livestream" && !event.hasLiveStream
          ? await provisionLiveStream(client, event.communityId)
          : undefined;
      await updateDoc(reference, {
        ...(stream ? { liveStreamInfo: stream.liveStreamInfo } : {}),
        ...(patch.eventType !== undefined
          ? { eventType: patch.eventType }
          : {}),
        ...(patch.title !== undefined ? { title: patch.title } : {}),
        ...(patch.description !== undefined
          ? { description: patch.description }
          : {}),
        ...(patch.image !== undefined ? { image: patch.image } : {}),
        ...(patch.isPublic !== undefined ? { isPublic: patch.isPublic } : {}),
        ...(patch.scheduledTime !== undefined
          ? { scheduledTime: Timestamp.fromDate(new Date(patch.scheduledTime)) }
          : {}),
        ...(patch.maxParticipants !== undefined
          ? { maxParticipants: patch.maxParticipants }
          : {}),
        ...(patch.durationInMinutes !== undefined
          ? { durationInMinutes: patch.durationInMinutes }
          : {}),
      });
      if (stream)
        await savePrivateLiveStreamInfo(reference, stream.privateInfo);
      const community = await getCommunity(client, event.communityId);
      return mapEvent(
        event.id,
        (await getDoc(reference)).data(),
        community.displayId,
      );
    },

    async updatePrePost(event, which, card) {
      await requireUser(client);
      const type = which === "pre" ? "preEvent" : "postEvent";
      await updateDoc(
        eventDocument(client, event.communityId, event.templateId, event.id),
        {
          // Firestore field names, not UI text.

          [which === "pre" ? "preEventCardData" : "postEventCardData"]: card
            ? storedCard(card, type)
            : deleteField(),
        },
      );
    },

    async upsertAgendaItem(event, item) {
      await requireUser(client);
      await editAgenda(
        client,
        eventDocument(client, event.communityId, event.templateId, event.id),
        upsertStep(item),
      );
    },

    async deleteAgendaItem(event, itemId) {
      await requireUser(client);
      await editAgenda(
        client,
        eventDocument(client, event.communityId, event.templateId, event.id),
        deleteStep(itemId),
      );
    },

    async reorderAgenda(event, ids) {
      await requireUser(client);
      await editAgenda(
        client,
        eventDocument(client, event.communityId, event.templateId, event.id),
        reorderSteps(ids),
      );
    },

    async saveSurveyQuestions(event, questions) {
      await editBreakouts(client, event, {
        breakoutQuestions: questions.map((question) => ({
          id: question.id,
          title: question.title,
          type: question.type,
          answerOptionId: "",
          answers: question.type === "freeText" ? [] : question.answers,
        })),
      });
    },

    async updateBreakoutSettings(event, patch) {
      await editBreakouts(client, event, {
        ...(patch.assignmentMethod !== undefined
          ? { assignmentMethod: patch.assignmentMethod }
          : {}),
        ...(patch.targetParticipants !== undefined
          ? { targetParticipants: patch.targetParticipants }
          : {}),
      });
    },

    async clearAgenda(event) {
      await requireUser(client);
      await updateDoc(
        eventDocument(client, event.communityId, event.templateId, event.id),
        { agendaItems: [] },
      );
    },

    async refreshFromTemplate(event) {
      await requireUser(client);
      const template = await getDoc(
        doc(
          client.firestore,
          "community",
          event.communityId,
          "templates",
          event.templateId,
        ),
      );
      // The agenda is copied as stored; this app does not need to read what is in it.
      const agendaItems = Array.isArray(template.data()?.agendaItems)
        ? template.data()?.agendaItems
        : [];
      await updateDoc(
        eventDocument(client, event.communityId, event.templateId, event.id),
        { agendaItems },
      );
    },

    async updateSettings(event, settings) {
      await requireUser(client);
      const reference = eventDocument(
        client,
        event.communityId,
        event.templateId,
        event.id,
      );
      // One field at a time, so settings this app does not show are left as they were;
      // null removes the event's override so it inherits the template's or community's again.
      await updateDoc(
        reference,
        Object.fromEntries(
          // Firestore field paths, not UI text.
          /* eslint-disable lingui/no-unlocalized-strings */
          Object.entries(settings).flatMap(([key, value]) =>
            value === undefined
              ? []
              : [
                  [
                    `eventSettings.${key}`,
                    value === null ? deleteField() : value,
                  ],
                ],
          ),
          /* eslint-enable lingui/no-unlocalized-strings */
        ),
      );
      const community = await getCommunity(client, event.communityId);
      return mapEvent(
        event.id,
        (await getDoc(reference)).data(),
        community.displayId,
      );
    },

    async calendarLinks(event) {
      const response = asRecord(
        await client.functions.call("getCommunityCalendarLink", {
          eventPath: `community/${event.communityId}/templates/${event.templateId}/events/${event.id}`,
        }),
      );
      return {
        google: stringValue(response.googleCalendarLink) ?? "",
        outlook: stringValue(response.outlookCalendarLink) ?? "",
        office365: stringValue(response.office365CalendarLink) ?? "",
        ics: stringValue(response.icsLink) ?? "",
      };
    },

    async listParticipants(eventId): Promise<ParticipantWithUser[]> {
      await requireUser(client);
      const eventRef = await findCollectionGroupDocument(
        client,
        "events",
        eventId,
      );
      const participants = await getDocs(
        collection(client.firestore, eventRef.path, "event-participants"),
      );
      return Promise.all(
        participants.docs.map(async (snapshot) => {
          const participant = mapParticipant(snapshot, eventId);
          return {
            participant,
            user: await getPublicUser(client, participant.userId),
          };
        }),
      );
    },

    async getMyParticipant(eventId): Promise<Participant | undefined> {
      const user = await requireUser(client);
      const eventRef = await findCollectionGroupDocument(
        client,
        "events",
        eventId,
      );
      const snapshot = await getDoc(
        doc(client.firestore, eventRef.path, "event-participants", user.uid),
      );
      return snapshot.exists() ? mapParticipant(snapshot, eventId) : undefined;
    },

    async registrants(event) {
      await requireUser(client);
      const path = eventDocument(
        client,
        event.communityId,
        event.templateId,
        event.id,
      ).path;
      const snapshots = await getDocs(
        collection(client.firestore, path, "event-participants"),
      );
      const active = snapshots.docs.filter((snapshot) => {
        const status = stringValue(snapshot.data().status);
        return status !== "canceled" && status !== "banned";
      });
      const byId = new Map(
        active.map((snapshot) => [
          stringValue(snapshot.data().id) ?? snapshot.id,
          snapshot.data(),
        ]),
      );
      const userIds = [...byId.keys()];
      const details = new Map<string, Record<string, unknown>>();
      for (let from = 0; from < userIds.length; from += 1000) {
        const response = asRecord(
          await client.functions.call("GetMembersData", {
            communityId: event.communityId,
            userIds: userIds.slice(from, from + 1000),
            eventPath: path,
          }),
        );
        for (const entry of Array.isArray(response.membersDetailsList)
          ? response.membersDetailsList
          : []) {
          const detail = asRecord(entry);
          const id = stringValue(detail.id);
          if (id) details.set(id, detail);
        }
      }
      return userIds.flatMap((userId): RegistrantRecord[] => {
        const detail = details.get(userId);
        if (!detail) return [];
        const participant = byId.get(userId) ?? {};
        const registeredAt = optionalIsoDate(participant.createdDate);
        const firstPresentAt = optionalIsoDate(participant.firstPresentTime);
        const lastPresentAt = optionalIsoDate(
          participant.mostRecentPresentTime,
        );
        return [
          {
            userId,
            displayName: stringValue(detail.displayName) ?? "",
            email: stringValue(detail.email) ?? "",
            memberStatus: stringValue(asRecord(detail.membership).status) ?? "",
            ...(registeredAt ? { registeredAt } : {}),
            ...(firstPresentAt ? { firstPresentAt } : {}),
            ...(lastPresentAt ? { lastPresentAt } : {}),
            answers: surveyAnswerTexts(participant.breakoutRoomSurveyQuestions),
          },
        ];
      });
    },

    async breakoutRooms(event) {
      await requireUser(client);
      try {
        const meeting = `${eventDocument(client, event.communityId, event.templateId, event.id).path}/live-meetings/${event.id}`;
        const sessions = await getDocs(
          collection(client.firestore, `${meeting}/breakout-room-sessions`),
        );
        const rooms: BreakoutRoomRecord[] = [];
        for (const session of sessions.docs) {
          const snapshots = await getDocs(
            collection(
              client.firestore,
              `${meeting}/breakout-room-sessions/${session.id}/breakout-rooms`,
            ),
          );
          for (const snapshot of snapshots.docs) {
            const data = snapshot.data();
            rooms.push({
              roomId: stringValue(data.roomId) ?? snapshot.id,
              roomName: stringValue(data.roomName) ?? "",
              participantIds: stringArray(data.participantIds),
            });
          }
        }
        return rooms;
      } catch {
        // Rooms only name what was already recorded; the files are still worth downloading.
        return [];
      }
    },

    async chatMessages(event) {
      await requireUser(client);
      const eventPath = eventDocument(
        client,
        event.communityId,
        event.templateId,
        event.id,
      ).path;
      const response = asRecord(
        await client.functions.call("GetMeetingChatSuggestionData", {
          eventPath,
        }),
      );
      const items = Array.isArray(response.chatsSuggestionsList)
        ? response.chatsSuggestionsList
        : [];
      return items.map(asRecord).flatMap((item): ChatRecord[] => {
        if (item.type !== undefined && item.type !== "chat") return [];
        const createdAt = callableTime(item.createdDate);
        const message = stringValue(item.message);
        const emotion = stringValue(item.emotionType) as
          | EmotionType
          | undefined;
        return [
          {
            ...(createdAt ? { createdAt } : {}),
            userId: stringValue(item.creatorId) ?? "",
            ...(message ? { message } : {}),
            ...(emotion ? { emotion } : {}),
            roomId: stringValue(item.roomId) ?? "",
            deleted: item.deleted === true,
          },
        ];
      });
    },

    async suggestionsAndPolls(event) {
      await requireUser(client);
      const eventPath = eventDocument(
        client,
        event.communityId,
        event.templateId,
        event.id,
      ).path;
      const [suggested, polled] = await Promise.all([
        client.functions.call("GetMeetingChatSuggestionData", { eventPath }),
        client.functions.call("GetMeetingPollData", { eventPath }),
      ]);
      const suggestionItems = asRecord(suggested).chatsSuggestionsList;
      const pollItems = asRecord(polled).polls;
      const suggestions = (
        Array.isArray(suggestionItems) ? suggestionItems : []
      )
        .map(asRecord)
        .filter((item) => item.type === "suggestion")
        .map((item): SuggestionRecord => {
          const createdAt = callableTime(item.createdDate);
          const agendaItemId = stringValue(item.agendaItemId);
          return {
            ...(createdAt ? { createdAt } : {}),
            userId: stringValue(item.creatorId) ?? "",
            ...(agendaItemId ? { agendaItemId } : {}),
            message: stringValue(item.message) ?? "",
            roomId: stringValue(item.roomId) ?? "",
            ...(typeof item.upvotes === "number"
              ? { upvotes: item.upvotes }
              : {}),
            ...(typeof item.downvotes === "number"
              ? { downvotes: item.downvotes }
              : {}),
            deleted: item.deleted === true,
          };
        });
      const polls = (Array.isArray(pollItems) ? pollItems : [])
        .map(asRecord)
        .map((item): PollRecord => {
          const answeredAt = callableTime(item.answeredDate);
          return {
            ...(answeredAt ? { answeredAt } : {}),
            userId: stringValue(item.userId) ?? "",
            question: stringValue(item.pollQuestion) ?? "",
            response: stringValue(item.pollResponse) ?? "",
            roomId: stringValue(item.roomId) ?? "",
          };
        });
      return { suggestions, polls };
    },

    async recordingSessions(event) {
      await requireUser(client);
      const snapshots = await getDocs(
        query(
          collection(client.firestore, "recording-sessions"),
          where("communityId", "==", event.communityId),
          where("eventId", "==", event.id),
        ),
      );
      return snapshots.docs.map(mapRecordingSession);
    },

    async recordingUrls(event) {
      await requireUser(client);
      const eventPath = eventDocument(
        client,
        event.communityId,
        event.templateId,
        event.id,
      ).path;
      return fileUrls(
        await client.functions.post("downloadRecording", { eventPath }),
        RECORDINGS_KEY,
      );
    },

    async transcriptUrls(event) {
      await requireUser(client);
      const eventPath = eventDocument(
        client,
        event.communityId,
        event.templateId,
        event.id,
      ).path;
      return fileUrls(
        await client.functions.post("downloadTranscripts", { eventPath }),
        TRANSCRIPTS_KEY,
      );
    },

    async repairRecording(sessionId) {
      await requireUser(client);
      const body = asRecord(
        await client.functions.post("repairSessionArtifacts", { sessionId }),
      );
      return { noTranscript: body.transcript === "none" };
    },

    async hasAttendedTemplate(templateId) {
      const user = await requireUser(client);
      const participants = await getDocs(
        query(
          collectionGroup(client.firestore, "event-participants"),
          where("id", "==", user.uid),
          where("templateId", "==", templateId),
          where("status", "==", "active"),
          where("scheduledTime", "<", Timestamp.now()),
        ),
      );
      return participants.docs.length > 0;
    },
  };
}
