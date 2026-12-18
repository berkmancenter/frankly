import { t } from "@lingui/core/macro";
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
  type DocumentReference,
} from "firebase/firestore";
import type { Api } from "../../api";
import { ApiError } from "../../api";
import type { FirebaseClient } from "../client";
import type {
  DiscussionThread,
  DiscussionThreadComment,
  EmotionType,
} from "../../types";
import {
  asRecord,
  optionalBoolean,
  optionalIsoDate,
  optionalNumber,
  requiredString,
  requireUser,
  stringArray,
  stringValue,
} from "./shared";

const emotionTypes = new Set<EmotionType>([
  "thumbsUp",
  "heart",
  "hundred",
  "exclamation",
  "plusOne",
  "laughWithTears",
  "heartEyes",
]);

function mapEmotions(value: unknown): DiscussionThread["emotions"] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const data = asRecord(item);
    const userId = stringValue(data.creatorId) ?? stringValue(data.userId);
    const emotion = stringValue(data.emotionType) ?? stringValue(data.emotion);
    return userId && emotion && emotionTypes.has(emotion as EmotionType)
      ? [{ userId, emotion: emotion as EmotionType }]
      : [];
  });
}

function mapThread(
  id: string,
  communityId: string,
  value: unknown,
): DiscussionThread {
  const data = asRecord(value);
  return {
    id,
    communityId,
    creatorId: requiredString(data.creatorId, "post creator ID"),
    ...(optionalIsoDate(data.createdAt)
      ? { createdAt: optionalIsoDate(data.createdAt) }
      : {}),
    ...(stringValue(data.title) ? { title: stringValue(data.title) } : {}),
    content: requiredString(data.content, "post content"),
    ...(stringValue(data.imageUrl)
      ? { imageUrl: stringValue(data.imageUrl) }
      : {}),
    likedBy: stringArray(data.likedByIds ?? data.likedBy),
    dislikedBy: stringArray(data.dislikedByIds ?? data.dislikedBy),
    emotions: mapEmotions(data.emotions),
    commentCount: optionalNumber(data.commentCount, 0),
  };
}

function mapComment(
  id: string,
  threadId: string,
  value: unknown,
): DiscussionThreadComment {
  const data = asRecord(value);
  return {
    id,
    threadId,
    creatorId: requiredString(data.creatorId, "comment creator ID"),
    ...(optionalIsoDate(data.createdAt)
      ? { createdAt: optionalIsoDate(data.createdAt) }
      : {}),
    comment: requiredString(data.comment, "comment"),
    ...(stringValue(data.replyToCommentId)
      ? { replyToCommentId: stringValue(data.replyToCommentId) }
      : {}),
    ...(optionalBoolean(data.isDeleted ?? data.deleted, false)
      ? { deleted: true }
      : {}),
    emotions: mapEmotions(data.emotions),
  };
}

// Reads are only granted beneath the owning community's path, not via a collection-group query.
function getThreadReference(
  client: FirebaseClient,
  communityId: string,
  threadId: string,
): DocumentReference<DocumentData> {
  return doc(
    client.firestore,
    "community",
    communityId,
    "discussion-threads",
    threadId,
  );
}

export function createThreadsApi(client: FirebaseClient): Api["threads"] {
  return {
    async list(communityId) {
      await requireUser(client);
      const snapshots = await getDocs(
        query(
          collection(
            client.firestore,
            "community",
            communityId,
            "discussion-threads",
          ),
          where("isDeleted", "==", false),
          orderBy("createdAt", "desc"),
        ),
      );
      return snapshots.docs.map((snapshot) =>
        mapThread(snapshot.id, communityId, snapshot.data()),
      );
    },

    async get(communityId, threadId) {
      await requireUser(client);
      const snapshot = await getDoc(
        getThreadReference(client, communityId, threadId),
      );
      if (!snapshot.exists() || snapshot.data().isDeleted === true) {
        throw new ApiError("notFound", t`Post not found`);
      }
      return mapThread(threadId, communityId, snapshot.data());
    },

    async create(communityId, input) {
      const user = await requireUser(client);
      const threadRef = doc(
        collection(
          client.firestore,
          "community",
          communityId,
          "discussion-threads",
        ),
      );
      const createdAt = new Date().toISOString();
      await setDoc(threadRef, {
        id: threadRef.id,
        communityId,
        creatorId: user.uid,
        createdAt: serverTimestamp(),
        title: input.title ?? null,
        content: input.content,
        imageUrl: input.imageUrl ?? null,
        likedByIds: [],
        dislikedByIds: [],
        emotions: [],
        commentCount: 0,
        isDeleted: false,
      });
      return mapThread(threadRef.id, communityId, {
        id: threadRef.id,
        communityId,
        creatorId: user.uid,
        createdAt,
        title: input.title,
        content: input.content,
        imageUrl: input.imageUrl,
        likedByIds: [],
        dislikedByIds: [],
        emotions: [],
        commentCount: 0,
      });
    },

    async update(communityId, threadId, patch) {
      await requireUser(client);
      const threadRef = getThreadReference(client, communityId, threadId);
      const changes: Record<string, unknown> = {};
      if ("content" in patch && patch.content !== undefined) {
        changes.content = patch.content;
      }
      if ("imageUrl" in patch) {
        changes.imageUrl = patch.imageUrl ?? deleteField();
      }
      if (Object.keys(changes).length > 0) await updateDoc(threadRef, changes);
      const snapshot = await getDoc(threadRef);
      return mapThread(threadId, communityId, snapshot.data());
    },

    async vote(communityId, threadId, vote) {
      const user = await requireUser(client);
      const threadRef = getThreadReference(client, communityId, threadId);
      const changes = {
        likedByIds:
          vote === "like" ? arrayUnion(user.uid) : arrayRemove(user.uid),
        dislikedByIds:
          vote === "dislike" ? arrayUnion(user.uid) : arrayRemove(user.uid),
      };
      await updateDoc(threadRef, changes);
      const snapshot = await getDoc(threadRef);
      return mapThread(threadId, communityId, snapshot.data());
    },

    async setEmotion(communityId, threadId, emotion) {
      const user = await requireUser(client);
      const threadRef = getThreadReference(client, communityId, threadId);
      await runTransaction(client.firestore, async (transaction) => {
        const snapshot = await transaction.get(threadRef);
        if (!snapshot.exists()) {
          throw new ApiError("notFound", t`Post not found`);
        }
        const emotions = mapEmotions(snapshot.data().emotions).filter(
          (item) => item.userId !== user.uid,
        );
        if (emotion) {
          emotions.push({ userId: user.uid, emotion });
        }
        transaction.update(threadRef, {
          emotions: emotions.map((item) => ({
            creatorId: item.userId,
            emotionType: item.emotion,
          })),
        });
      });
      const snapshot = await getDoc(threadRef);
      return mapThread(threadId, communityId, snapshot.data());
    },

    async listComments(communityId, threadId) {
      await requireUser(client);
      const threadRef = getThreadReference(client, communityId, threadId);
      const snapshots = await getDocs(
        query(
          collection(
            client.firestore,
            threadRef.path,
            "discussion-thread-comments",
          ),
          orderBy("createdAt", "desc"),
        ),
      );
      return snapshots.docs.map((snapshot) =>
        mapComment(snapshot.id, threadId, snapshot.data()),
      );
    },

    async latestComment(communityId, threadId) {
      await requireUser(client);
      const threadRef = getThreadReference(client, communityId, threadId);
      const snapshots = await getDocs(
        query(
          collection(
            client.firestore,
            threadRef.path,
            "discussion-thread-comments",
          ),
          where("isDeleted", "==", false),
          orderBy("createdAt", "desc"),
          limit(1),
        ),
      );
      const first = snapshots.docs[0];
      return first ? mapComment(first.id, threadId, first.data()) : null;
    },

    async addComment(communityId, threadId, input) {
      const user = await requireUser(client);
      const threadRef = getThreadReference(client, communityId, threadId);
      const commentRef = doc(
        collection(
          client.firestore,
          threadRef.path,
          "discussion-thread-comments",
        ),
      );
      const createdAt = new Date().toISOString();
      await setDoc(commentRef, {
        id: commentRef.id,
        creatorId: user.uid,
        createdAt: serverTimestamp(),
        comment: input.comment,
        ...(input.replyToCommentId
          ? { replyToCommentId: input.replyToCommentId }
          : {}),
        isDeleted: false,
        emotions: [],
      });
      const comment = mapComment(commentRef.id, threadId, {
        id: commentRef.id,
        creatorId: user.uid,
        createdAt,
        comment: input.comment,
        replyToCommentId: input.replyToCommentId,
        isDeleted: false,
        emotions: [],
      });
      return comment;
    },
  };
}
