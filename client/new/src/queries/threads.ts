import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "@/api/ApiProvider";
import type { Vote } from "@/api/api";
import type {
  DiscussionThread,
  DiscussionThreadComment,
  EmotionType,
} from "@/api/types";
import { qk } from "./keys";

export function useThreads(communityId: string | undefined) {
  const api = useApi();
  return useQuery({
    queryKey: qk.threads(communityId ?? ""),
    queryFn: () => api.threads.list(communityId!),
    enabled: !!communityId,
  });
}

export function useThread(communityId: string, threadId: string) {
  const api = useApi();
  return useQuery({
    queryKey: qk.thread(threadId),
    queryFn: () => api.threads.get(communityId, threadId),
  });
}

export function useThreadComments(threadId: string, communityId: string) {
  const api = useApi();
  return useQuery({
    queryKey: qk.threadComments(threadId),
    queryFn: () => api.threads.listComments(threadId, communityId),
  });
}

/** The newest surviving comment of a thread, for the post list's previews. */
export function useLatestComment(communityId: string, threadId: string) {
  const api = useApi();
  return useQuery({
    queryKey: qk.threadLatestComment(threadId),
    queryFn: () => api.threads.latestComment(communityId, threadId),
  });
}

export function useCreateThread(communityId: string) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { content: string; imageUrl?: string }) =>
      api.threads.create(communityId, input),
    onSuccess: () =>
      qc.invalidateQueries({ queryKey: qk.threads(communityId) }),
  });
}

export function useUpdateThread(communityId: string) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      threadId,
      patch,
    }: {
      threadId: string;
      patch: { content?: string; imageUrl?: string };
    }) => api.threads.update(communityId, threadId, patch),
    onSuccess: (thread) => {
      qc.setQueryData(qk.thread(thread.id), thread);
      return qc.invalidateQueries({ queryKey: qk.threads(communityId) });
    },
  });
}

/**
 * Applies one thread's own update to both caches that hold it (the list and the detail page).
 * Rollback replays a `revert` of just the field this mutation owns against whatever the thread
 * currently looks like, rather than restoring a whole snapshot: with two reactions in flight at
 * once (two threads, or the vote and the emotion on the same thread), a snapshot taken before
 * this mutation's own change would also undo the other one if it had already landed. The caller
 * computes `revert` from the thread's state just before `apply`'s own update, so it undoes only
 * what this mutation changed.
 */
function useOptimisticThread(communityId: string) {
  const qc = useQueryClient();
  const patch = (
    threadId: string,
    update: (t: DiscussionThread) => DiscussionThread,
  ) => {
    qc.setQueryData<DiscussionThread[]>(qk.threads(communityId), (list) =>
      list?.map((t) => (t.id === threadId ? update(t) : t)),
    );
    qc.setQueryData<DiscussionThread>(qk.thread(threadId), (t) =>
      t ? update(t) : t,
    );
  };
  return {
    async apply(
      threadId: string,
      update: (t: DiscussionThread) => DiscussionThread,
    ) {
      await Promise.all([
        qc.cancelQueries({ queryKey: qk.threads(communityId) }),
        qc.cancelQueries({ queryKey: qk.thread(threadId) }),
      ]);
      const before =
        qc.getQueryData<DiscussionThread>(qk.thread(threadId)) ??
        qc
          .getQueryData<DiscussionThread[]>(qk.threads(communityId))
          ?.find((t) => t.id === threadId);
      patch(threadId, update);
      return before;
    },
    rollback: patch,
    settle(threadId: string) {
      return Promise.all([
        qc.invalidateQueries({ queryKey: qk.threads(communityId) }),
        qc.invalidateQueries({ queryKey: qk.thread(threadId) }),
      ]);
    },
  };
}

function voteOf(t: DiscussionThread | undefined, userId: string | undefined): Vote {
  if (!userId || !t) return "neutral";
  if (t.likedBy.includes(userId)) return "like";
  if (t.dislikedBy.includes(userId)) return "dislike";
  return "neutral";
}

function withVote(t: DiscussionThread, userId: string | undefined, vote: Vote): DiscussionThread {
  const likedBy = t.likedBy.filter((u) => u !== userId);
  const dislikedBy = t.dislikedBy.filter((u) => u !== userId);
  if (userId && vote === "like") likedBy.push(userId);
  if (userId && vote === "dislike") dislikedBy.push(userId);
  return { ...t, likedBy, dislikedBy };
}

export function useVoteThread(communityId: string, userId: string | undefined) {
  const api = useApi();
  const opt = useOptimisticThread(communityId);
  return useMutation({
    mutationFn: ({ threadId, vote }: { threadId: string; vote: Vote }) =>
      api.threads.vote(communityId, threadId, vote),
    onMutate: ({ threadId, vote }) =>
      opt.apply(threadId, (t) => {
        const likedBy = t.likedBy.filter((u) => u !== userId);
        const dislikedBy = t.dislikedBy.filter((u) => u !== userId);
        if (userId && vote === "like") likedBy.push(userId);
        if (userId && vote === "dislike") dislikedBy.push(userId);
        return { ...t, likedBy, dislikedBy };
      }),
    onError: (_e, { threadId }, ctx) => opt.rollback(threadId, ctx),
    onSettled: (_d, _e, { threadId }) => opt.settle(threadId),
  });
}

function emotionOf(
  t: DiscussionThread | undefined,
  userId: string | undefined,
): EmotionType | null {
  if (!userId || !t) return null;
  return t.emotions.find((e) => e.userId === userId)?.emotion ?? null;
}

function withEmotion(
  t: DiscussionThread,
  userId: string | undefined,
  emotion: EmotionType | null,
): DiscussionThread {
  const emotions = t.emotions.filter((e) => e.userId !== userId);
  if (userId && emotion) emotions.push({ userId, emotion });
  return { ...t, emotions };
}

export function useSetThreadEmotion(
  communityId: string,
  userId: string | undefined,
) {
  const api = useApi();
  const opt = useOptimisticThread(communityId);
  return useMutation({
    mutationFn: ({
      threadId,
      emotion,
    }: {
      threadId: string;
      emotion: EmotionType | null;
    }) => api.threads.setEmotion(communityId, threadId, emotion),
    onMutate: async ({ threadId, emotion }) => {
      const before = await opt.apply(threadId, (t) => withEmotion(t, userId, emotion));
      return { threadId, previousEmotion: emotionOf(before, userId) };
    },
    onError: (_e, _v, ctx) =>
      ctx && opt.rollback(ctx.threadId, (t) => withEmotion(t, userId, ctx.previousEmotion)),
    onSettled: (_d, _e, { threadId }) => opt.settle(threadId),
  });
}

export function useAddComment(threadId: string, communityId: string) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { comment: string; replyToCommentId?: string }) =>
      api.threads.addComment(threadId, communityId, input),
    onSuccess: (comment) => {
      qc.setQueryData<DiscussionThreadComment[]>(
        qk.threadComments(threadId),
        (comments) => (comments ? [comment, ...comments] : [comment]),
      );
      qc.setQueryData<DiscussionThread[]>(qk.threads(communityId), (threads) =>
        threads?.map((thread) =>
          thread.id === threadId
            ? { ...thread, commentCount: thread.commentCount + 1 }
            : thread,
        ),
      );
      qc.setQueryData<DiscussionThread>(qk.thread(threadId), (thread) =>
        thread ? { ...thread, commentCount: thread.commentCount + 1 } : thread,
      );
      return Promise.all([
        qc.invalidateQueries({ queryKey: qk.threadComments(threadId) }),
        qc.invalidateQueries({ queryKey: qk.thread(threadId) }),
        qc.invalidateQueries({ queryKey: qk.threads(communityId) }),
      ]);
    },
  });
}
