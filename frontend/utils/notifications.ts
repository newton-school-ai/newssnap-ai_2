/**
 * NewsSnap AI - Mobile Push & In-App Notifications Utility (Issue 30)
 * Handles:
 * - FCM / Expo device push token registration for iOS & Android
 * - Android notification channels (newssnap_alerts)
 * - Syncing per-type notification preferences (breaking_news, daily_digest)
 * - Fetching in-app notification history via GET /api/notifications
 * - Notification tap deep-linking straight to ArticleDetail
 */

import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { NavigationContainerRef } from '@react-navigation/native';

import apiClient from '../api/client';
import { RootStackParamList } from '../navigation/types';

export interface InAppNotification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  type: 'breaking_news' | 'daily_digest' | 'general';
  is_read: boolean;
  article_id?: string | null;
  data?: {
    article_id?: string;
    title?: string;
    category?: string;
    summary?: string;
    screen?: string;
    [key: string]: any;
  };
  created_at: string | null;
}

export interface NotificationsListResponse {
  notifications: InAppNotification[];
  items: InAppNotification[];
  total: number;
  unread_count: number;
  limit: number;
  offset: number;
  page: number;
}

export interface BackendNotificationPreferences {
  breaking_news: boolean;
  daily_digest: boolean;
}

// Configure foreground presentation behavior
try {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
} catch {
  // Ignore in non-native test environments
}

/**
 * Request notification permissions, configure Android channel, obtain FCM device push token,
 * and register it with the backend API.
 */
export const registerForPushNotifications = async (): Promise<string | null> => {
  if (Platform.OS === 'web') {
    return null;
  }

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('newssnap_alerts', {
        name: 'Breaking News & Daily Digest',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        sound: 'default',
      });
    }

    if (!Device.isDevice) {
      return null;
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;

    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    // Native FCM/APNs device push token for firebase-admin compatibility
    const tokenData = await Notifications.getDevicePushTokenAsync();
    const token = typeof tokenData.data === 'string' ? tokenData.data : String(tokenData.data);

    if (token) {
      await apiClient.post('/api/notifications/register-token', {
        token,
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
      });
      return token;
    }

    return null;
  } catch (err) {
    console.warn('Push notification registration skipped:', err);
    return null;
  }
};

/**
 * Fetch paginated in-app notification history from GET /api/notifications.
 */
export const fetchInAppNotifications = async (
  page: number = 1,
  limit: number = 20,
  unreadOnly: boolean = false
): Promise<NotificationsListResponse> => {
  const response = await apiClient.get<NotificationsListResponse>('/api/notifications', {
    params: { page, limit, unread_only: unreadOnly },
  });
  return response.data;
};

/**
 * Mark an individual notification as read.
 */
export const markNotificationAsRead = async (notificationId: string): Promise<void> => {
  await apiClient.post(`/api/notifications/${notificationId}/read`);
};

/**
 * Mark all notifications as read.
 */
export const markAllNotificationsAsRead = async (): Promise<void> => {
  await apiClient.post('/api/notifications/read-all');
};

/**
 * Fetch per-type notification preferences from backend.
 */
export const getBackendNotificationPreferences = async (): Promise<BackendNotificationPreferences> => {
  const response = await apiClient.get<BackendNotificationPreferences>('/api/notifications/preferences');
  return {
    breaking_news: response.data.breaking_news,
    daily_digest: response.data.daily_digest,
  };
};

/**
 * Update per-type notification preferences on backend.
 */
export const updateBackendNotificationPreferences = async (
  prefs: Partial<BackendNotificationPreferences>
): Promise<BackendNotificationPreferences> => {
  const response = await apiClient.put<BackendNotificationPreferences>(
    '/api/notifications/preferences',
    prefs
  );
  return {
    breaking_news: response.data.breaking_news,
    daily_digest: response.data.daily_digest,
  };
};

/**
 * Extract deep-link parameters from notification payload and navigate to the relevant article.
 */
export const openArticleFromNotificationData = (
  data: Record<string, any> | undefined,
  navigationRef: NavigationContainerRef<RootStackParamList> | null
): boolean => {
  if (!data || !navigationRef || !navigationRef.isReady()) {
    return false;
  }

  const articleId = data.article_id || data.articleId;
  if (!articleId) {
    return false;
  }

  navigationRef.navigate('ArticleDetail', {
    articleId: String(articleId),
    title: String(data.title || 'Breaking News'),
    category: data.category ? String(data.category) : undefined,
    summary: data.summary ? String(data.summary) : undefined,
  });

  if (data.notification_id) {
    markNotificationAsRead(String(data.notification_id)).catch(() => {});
  }

  return true;
};

/**
 * Attach notification tap listener so tapping any breaking news or digest opens the article.
 */
export const setupNotificationTapListener = (
  getNavigationRef: () => NavigationContainerRef<RootStackParamList> | null
): (() => void) => {
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const data = response.notification.request.content.data as Record<string, any> | undefined;
    openArticleFromNotificationData(data, getNavigationRef());
  });

  // Check if app was launched from a killed state via notification tap
  Notifications.getLastNotificationResponseAsync()
    .then((lastResponse) => {
      if (lastResponse) {
        const data = lastResponse.notification.request.content.data as Record<string, any> | undefined;
        openArticleFromNotificationData(data, getNavigationRef());
      }
    })
    .catch(() => {});

  return () => {
    subscription.remove();
  };
};
