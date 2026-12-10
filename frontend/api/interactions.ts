/**
 * NewsSnap AI - Social Interactions & Comments API Client (Issue 19 & Issue 28)
 * Communicates with backend interaction & comment endpoints and wraps Expo Haptics safely.
 */

import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import apiClient from './client';

export interface LikeResponse {
  status: 'liked' | 'unliked';
  liked: boolean;
  article_id: string;
  like_count: number;
}

export interface BookmarkResponse {
  status: 'bookmarked' | 'unbookmarked';
  bookmarked: boolean;
  article_id: string;
  bookmark_count: number;
}

export interface ShareResponse {
  status: 'shared';
  article_id: string;
  share_count: number;
}

export interface ArticleInteractionsStatus {
  article_id: string;
  like_count: number;
  bookmark_count: number;
  share_count: number;
  comment_count: number;
  read_count: number;
  is_liked: boolean;
  is_bookmarked: boolean;
}

export interface CommentItem {
  id: string;
  article_id: string;
  user_id: string;
  user_name: string;
  content: string;
  text?: string;
  created_at: string | null;
}

export interface CommentsListResponse {
  article_id: string;
  total: number;
  limit: number;
  offset: number;
  page: number;
  comments: CommentItem[];
}

export interface DeleteCommentResponse {
  status: 'deleted';
  comment_id: string;
}

export type HapticKind = 'light' | 'medium' | 'heavy' | 'success';

/**
 * Safely trigger haptic feedback on native iOS/Android devices.
 * No-ops gracefully on web or headless test environments.
 */
export const triggerHaptic = async (kind: HapticKind = 'light'): Promise<void> => {
  if (Platform.OS === 'web') return;

  try {
    switch (kind) {
      case 'success':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'heavy':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        break;
      case 'medium':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'light':
      default:
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
    }
  } catch {
    // Gracefully ignore when Haptics module is unavailable (e.g., simulator/Jest)
  }
};

/**
 * Toggle like on an article.
 */
export const toggleLike = async (articleId: string): Promise<LikeResponse> => {
  const response = await apiClient.post<LikeResponse>(`/api/articles/${articleId}/like`);
  return response.data;
};

/**
 * Toggle bookmark on an article.
 */
export const toggleBookmark = async (articleId: string): Promise<BookmarkResponse> => {
  const response = await apiClient.post<BookmarkResponse>(`/api/articles/${articleId}/bookmark`);
  return response.data;
};

/**
 * Record an article share event.
 */
export const trackShare = async (
  articleId: string,
  platform: string = 'native'
): Promise<ShareResponse> => {
  const response = await apiClient.post<ShareResponse>(`/api/articles/${articleId}/share`, {
    platform,
  });
  return response.data;
};

/**
 * Track read dwell time on an article.
 */
export const trackRead = async (articleId: string, timeSpentSeconds: number) => {
  const response = await apiClient.post(`/api/articles/${articleId}/read`, {
    time_spent_seconds: timeSpentSeconds,
  });
  return response.data;
};

/**
 * Fetch interaction counts and current user's like/bookmark status.
 */
export const getArticleInteractions = async (
  articleId: string
): Promise<ArticleInteractionsStatus> => {
  const response = await apiClient.get<ArticleInteractionsStatus>(
    `/api/articles/${articleId}/interactions`
  );
  return response.data;
};

/**
 * List paginated comments for an article.
 */
export const getComments = async (
  articleId: string,
  limit: number = 20,
  offset: number = 0
): Promise<CommentsListResponse> => {
  const response = await apiClient.get<CommentsListResponse>(
    `/api/articles/${articleId}/comments`,
    { params: { limit, offset } }
  );
  return response.data;
};

/**
 * Create a new comment on an article.
 */
export const createComment = async (
  articleId: string,
  content: string
): Promise<CommentItem> => {
  const trimmed = content.trim();
  if (!trimmed) {
    throw new Error('Comment text cannot be empty');
  }
  const response = await apiClient.post<CommentItem>(`/api/articles/${articleId}/comments`, {
    content: trimmed,
  });
  return response.data;
};

/**
 * Delete the current user's own comment.
 */
export const deleteComment = async (
  articleId: string,
  commentId: string
): Promise<DeleteCommentResponse> => {
  const response = await apiClient.delete<DeleteCommentResponse>(
    `/api/articles/${articleId}/comments/${commentId}`
  );
  return response.data;
};

export const interactionsApi = {
  toggleLike,
  toggleBookmark,
  trackShare,
  trackRead,
  getArticleInteractions,
  getComments,
  createComment,
  deleteComment,
  triggerHaptic,
};

export default interactionsApi;

