/**
 * NewsSnap AI - User Profile, Bookmarks, Preferences, Notifications & Reading History API
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import apiClient from './client';
import { FeedItem } from './feed';
import { OnboardingPayload, UserProfile, submitOnboarding } from './auth';

const HISTORY_STORAGE_KEY = '@newssnap_reading_history';
const NOTIFICATION_PREFS_KEY = '@newssnap_notification_prefs';
const MAX_HISTORY_ITEMS = 100;

const memoryStorage: Record<string, string> = {};

const localStore = {
  async getItem(key: string): Promise<string | null> {
    try {
      if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
        return localStorage.getItem(key);
      }
      return await AsyncStorage.getItem(key);
    } catch {
      return memoryStorage[key] || null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    memoryStorage[key] = value;
    try {
      if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
        localStorage.setItem(key, value);
      } else {
        await AsyncStorage.setItem(key, value);
      }
    } catch {
      // Ignore storage fallback error in tests
    }
  },
};

export interface CategoryItem {
  id: number;
  slug: string;
  name: string;
  is_active: boolean;
}

export interface PaginatedBookmarksResponse {
  total: number;
  limit: number;
  offset: number;
  page: number;
  bookmarks: FeedItem[];
  has_more: boolean;
}

export interface HistoryEntry {
  article_id: string;
  title: string;
  summary?: string;
  category: string;
  source: string;
  read_at: string;
  time_spent_seconds?: number;
}

export interface NotificationPreferences {
  breakingNews: boolean;
  dailyDigest: boolean;
}

/**
 * Validate minimum category selection rule (min 3).
 */
export const canSaveCategories = (categories: string[], minCount: number = 3): boolean => {
  return Array.isArray(categories) && categories.length >= minCount;
};

/**
 * Determine whether more bookmark pages are available.
 */
export const calculateHasMore = (page: number, limit: number, total: number): boolean => {
  if (total <= 0 || limit <= 0) return false;
  return page * limit < total;
};

/**
 * Retrieve paginated bookmarked articles for the current user.
 */
export const getUserBookmarks = async (
  page: number = 1,
  limit: number = 20
): Promise<PaginatedBookmarksResponse> => {
  const response = await apiClient.get<{
    total: number;
    limit: number;
    offset: number;
    page: number;
    bookmarks: any[];
  }>('/api/users/me/bookmarks', {
    params: { page, limit },
  });

  const data = response.data;
  const bookmarks: FeedItem[] = (data.bookmarks || []).map((item) => ({
    snap_id: item.snap_id || item.id || item.article_id,
    article_id: item.article_id || item.id,
    title: item.title,
    summary: item.summary || '',
    image_url: item.image_url,
    category: item.category || 'national',
    source: item.source_name || item.source || 'NewsSnap',
    time_ago: item.bookmarked_at ? 'Saved' : 'Recently',
    interaction_counts: item.interaction_counts || {
      likes: 0,
      comments: 0,
      shares: 0,
      bookmarks: 1,
    },
  }));

  return {
    total: data.total ?? bookmarks.length,
    limit: data.limit ?? limit,
    offset: data.offset ?? (page - 1) * limit,
    page: data.page ?? page,
    bookmarks,
    has_more: calculateHasMore(data.page ?? page, data.limit ?? limit, data.total ?? bookmarks.length),
  };
};

/**
 * Remove a bookmark by toggling bookmark endpoint on the article.
 */
export const removeBookmark = async (articleId: string): Promise<{ bookmarked: boolean }> => {
  const response = await apiClient.post<{ bookmarked: boolean }>(
    `/api/articles/${articleId}/bookmark`
  );
  return response.data;
};

/**
 * Update user language and category preferences (min 3 categories).
 */
export const updateUserPreferences = async (
  payload: OnboardingPayload
): Promise<UserProfile> => {
  if (!canSaveCategories(payload.categories, 3)) {
    throw new Error('At least 3 categories must be selected');
  }
  return await submitOnboarding(payload);
};

/**
 * Retrieve list of all available categories.
 */
export const getCategories = async (): Promise<CategoryItem[]> => {
  const response = await apiClient.get<{ categories: CategoryItem[] } | CategoryItem[]>(
    '/api/categories'
  );
  const data = response.data as any;
  return Array.isArray(data) ? data : data.categories || [];
};

/**
 * Retrieve local reading history entries sorted newest first.
 */
export const getReadingHistory = async (): Promise<HistoryEntry[]> => {
  try {
    const raw = await localStore.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/**
 * Record a read article in local reading history (deduplicated by article_id).
 */
export const addReadingHistory = async (entry: HistoryEntry): Promise<HistoryEntry[]> => {
  const current = await getReadingHistory();
  const filtered = current.filter((item) => item.article_id !== entry.article_id);
  const updated = [entry, ...filtered].slice(0, MAX_HISTORY_ITEMS);
  await localStore.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
  return updated;
};

/**
 * Clear all reading history entries.
 */
export const clearReadingHistory = async (): Promise<void> => {
  await localStore.setItem(HISTORY_STORAGE_KEY, JSON.stringify([]));
};

/**
 * Load notification preferences.
 */
export const getNotificationPreferences = async (): Promise<NotificationPreferences> => {
  try {
    const raw = await localStore.getItem(NOTIFICATION_PREFS_KEY);
    if (!raw) return { breakingNews: true, dailyDigest: true };
    const parsed = JSON.parse(raw);
    return {
      breakingNews: parsed.breakingNews ?? true,
      dailyDigest: parsed.dailyDigest ?? true,
    };
  } catch {
    return { breakingNews: true, dailyDigest: true };
  }
};

/**
 * Persist notification preferences.
 */
export const saveNotificationPreferences = async (
  prefs: NotificationPreferences
): Promise<NotificationPreferences> => {
  await localStore.setItem(NOTIFICATION_PREFS_KEY, JSON.stringify(prefs));
  return prefs;
};
