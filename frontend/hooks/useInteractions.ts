/**
 * NewsSnap AI - useInteractions Hook (Issue 28)
 * Manages article likes, bookmarks, shares, double-tap likes, haptic feedback,
 * and comment bottom sheet data & submissions.
 */

import { useState, useCallback } from 'react';
import { Share, Alert } from 'react-native';

import {
  CommentItem,
  toggleLike as apiToggleLike,
  toggleBookmark as apiToggleBookmark,
  trackShare as apiTrackShare,
  getArticleInteractions,
  getComments as apiGetComments,
  createComment as apiCreateComment,
  deleteComment as apiDeleteComment,
  triggerHaptic,
} from '../api/interactions';

/**
 * Format large numeric counts cleanly (e.g. 1250 -> 1.3k).
 */
export const formatInteractionCount = (count: number): string => {
  if (!count || count <= 0) return '0';
  if (count >= 1000000) {
    return `${(count / 1000000).toFixed(1)}M`;
  }
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}k`;
  }
  return String(count);
};

/**
 * Validate comment content before submission.
 */
export const validateCommentText = (text: string): { valid: boolean; error?: string } => {
  const trimmed = (text || '').trim();
  if (!trimmed) {
    return { valid: false, error: 'Comment cannot be empty' };
  }
  if (trimmed.length > 1000) {
    return { valid: false, error: 'Comment cannot exceed 1000 characters' };
  }
  return { valid: true };
};

export interface UseInteractionsOptions {
  articleId: string;
  initialLiked?: boolean;
  initialBookmarked?: boolean;
  initialLikes?: number;
  initialBookmarks?: number;
  initialShares?: number;
  initialComments?: number;
}

export interface UseInteractionsResult {
  isLiked: boolean;
  isBookmarked: boolean;
  likeCount: number;
  bookmarkCount: number;
  shareCount: number;
  commentCount: number;
  comments: CommentItem[];
  isLoadingComments: boolean;
  isSubmittingComment: boolean;
  commentError: string | null;
  toggleLike: () => Promise<boolean>;
  triggerDoubleTapLike: () => Promise<boolean>;
  toggleBookmark: () => Promise<boolean>;
  shareArticle: (title: string, summary?: string) => Promise<void>;
  refreshInteractions: () => Promise<void>;
  loadComments: () => Promise<void>;
  addComment: (content: string, fallbackAuthor?: string) => Promise<CommentItem | null>;
  removeComment: (commentId: string) => Promise<void>;
}

export const useInteractions = ({
  articleId,
  initialLiked = false,
  initialBookmarked = false,
  initialLikes = 0,
  initialBookmarks = 0,
  initialShares = 0,
  initialComments = 0,
}: UseInteractionsOptions): UseInteractionsResult => {
  const [isLiked, setIsLiked] = useState<boolean>(initialLiked);
  const [isBookmarked, setIsBookmarked] = useState<boolean>(initialBookmarked);
  const [likeCount, setLikeCount] = useState<number>(initialLikes);
  const [bookmarkCount, setBookmarkCount] = useState<number>(initialBookmarks);
  const [shareCount, setShareCount] = useState<number>(initialShares);
  const [commentCount, setCommentCount] = useState<number>(initialComments);

  const [comments, setComments] = useState<CommentItem[]>([]);
  const [isLoadingComments, setIsLoadingComments] = useState<boolean>(false);
  const [isSubmittingComment, setIsSubmittingComment] = useState<boolean>(false);
  const [commentError, setCommentError] = useState<string | null>(null);

  /**
   * Toggle like with haptic feedback and optimistic UI update.
   */
  const toggleLike = useCallback(async (): Promise<boolean> => {
    const nextLiked = !isLiked;
    setIsLiked(nextLiked);
    setLikeCount((prev) => Math.max(0, prev + (nextLiked ? 1 : -1)));

    triggerHaptic(nextLiked ? 'medium' : 'light');

    try {
      const result = await apiToggleLike(articleId);
      setIsLiked(result.liked);
      setLikeCount(result.like_count);
      return result.liked;
    } catch {
      // Preserve optimistic UI in offline/demo environments
      return nextLiked;
    }
  }, [articleId, isLiked]);

  /**
   * Double-tap always likes (does not unlike if already liked), triggers medium haptic.
   */
  const triggerDoubleTapLike = useCallback(async (): Promise<boolean> => {
    triggerHaptic('medium');
    if (isLiked) {
      return true;
    }
    setIsLiked(true);
    setLikeCount((prev) => prev + 1);

    try {
      const result = await apiToggleLike(articleId);
      setIsLiked(result.liked);
      setLikeCount(result.like_count);
      return result.liked;
    } catch {
      return true;
    }
  }, [articleId, isLiked]);

  /**
   * Toggle bookmark with success haptic feedback and optimistic UI update.
   */
  const toggleBookmark = useCallback(async (): Promise<boolean> => {
    const nextBookmarked = !isBookmarked;
    setIsBookmarked(nextBookmarked);
    setBookmarkCount((prev) => Math.max(0, prev + (nextBookmarked ? 1 : -1)));

    triggerHaptic(nextBookmarked ? 'success' : 'light');

    try {
      const result = await apiToggleBookmark(articleId);
      setIsBookmarked(result.bookmarked);
      setBookmarkCount(result.bookmark_count);
      return result.bookmarked;
    } catch {
      return nextBookmarked;
    }
  }, [articleId, isBookmarked]);

  /**
   * Open native share sheet and track share event.
   */
  const shareArticle = useCallback(
    async (title: string, summary?: string): Promise<void> => {
      triggerHaptic('light');
      try {
        const message = summary
          ? `${title}\n\n${summary}\n\nRead more on NewsSnap AI`
          : `${title}\n\nRead more on NewsSnap AI`;

        const shareResult = await Share.share({
          title,
          message,
        });

        if (shareResult.action !== Share.dismissedAction) {
          setShareCount((prev) => prev + 1);
          try {
            const res = await apiTrackShare(articleId, 'native');
            setShareCount(res.share_count);
          } catch {
            // Keep optimistic share count
          }
        }
      } catch (err: any) {
        if (err?.message) {
          Alert.alert('Share Error', err.message);
        }
      }
    },
    [articleId]
  );

  /**
   * Sync live interaction counts & status from backend.
   */
  const refreshInteractions = useCallback(async (): Promise<void> => {
    try {
      const status = await getArticleInteractions(articleId);
      setIsLiked(status.is_liked);
      setIsBookmarked(status.is_bookmarked);
      setLikeCount(status.like_count);
      setBookmarkCount(status.bookmark_count);
      setShareCount(status.share_count);
      setCommentCount(status.comment_count);
    } catch {
      // Silently ignore offline sync errors
    }
  }, [articleId]);

  /**
   * Load comments for the bottom sheet.
   */
  const loadComments = useCallback(async (): Promise<void> => {
    if (!articleId) return;
    setIsLoadingComments(true);
    setCommentError(null);

    try {
      const res = await apiGetComments(articleId, 50, 0);
      setComments(res.comments || []);
      setCommentCount(res.total ?? (res.comments ? res.comments.length : 0));
    } catch (err: any) {
      setCommentError(err?.response?.data?.detail || 'Could not load comments');
    } finally {
      setIsLoadingComments(false);
    }
  }, [articleId]);

  /**
   * Post a new comment and prepend it to the list.
   */
  const addComment = useCallback(
    async (content: string, fallbackAuthor: string = 'You'): Promise<CommentItem | null> => {
      const check = validateCommentText(content);
      if (!check.valid) {
        setCommentError(check.error || 'Invalid comment');
        return null;
      }

      setIsSubmittingComment(true);
      setCommentError(null);

      try {
        const created = await apiCreateComment(articleId, content.trim());
        setComments((prev) => [created, ...prev]);
        setCommentCount((prev) => prev + 1);
        triggerHaptic('success');
        return created;
      } catch (err: any) {
        const status = err?.response?.status;
        if (status === 429) {
          setCommentError(err?.response?.data?.detail || 'Daily comment limit reached');
          return null;
        }
        // Offline / demo fallback so UI stays interactive during testing
        if (!err?.response) {
          const mockComment: CommentItem = {
            id: `local-${Date.now()}`,
            article_id: articleId,
            user_id: 'local-user',
            user_name: fallbackAuthor,
            content: content.trim(),
            created_at: new Date().toISOString(),
          };
          setComments((prev) => [mockComment, ...prev]);
          setCommentCount((prev) => prev + 1);
          triggerHaptic('success');
          return mockComment;
        }
        setCommentError(err?.response?.data?.detail || 'Failed to post comment');
        return null;
      } finally {
        setIsSubmittingComment(false);
      }
    },
    [articleId]
  );

  /**
   * Delete a comment.
   */
  const removeComment = useCallback(
    async (commentId: string): Promise<void> => {
      try {
        if (!commentId.startsWith('local-')) {
          await apiDeleteComment(articleId, commentId);
        }
        setComments((prev) => prev.filter((c) => c.id !== commentId));
        setCommentCount((prev) => Math.max(0, prev - 1));
        triggerHaptic('light');
      } catch (err: any) {
        setCommentError(err?.response?.data?.detail || 'Could not delete comment');
      }
    },
    [articleId]
  );

  return {
    isLiked,
    isBookmarked,
    likeCount,
    bookmarkCount,
    shareCount,
    commentCount,
    comments,
    isLoadingComments,
    isSubmittingComment,
    commentError,
    toggleLike,
    triggerDoubleTapLike,
    toggleBookmark,
    shareArticle,
    refreshInteractions,
    loadComments,
    addComment,
    removeComment,
  };
};

export default useInteractions;

