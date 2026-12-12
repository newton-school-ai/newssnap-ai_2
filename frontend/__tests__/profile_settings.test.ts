/**
 * NewsSnap AI - Unit Tests for Profile, Settings, Onboarding, Bookmarks & History (Issue 29)
 */

import {
  canSaveCategories,
  calculateHasMore,
  getReadingHistory,
  addReadingHistory,
  clearReadingHistory,
  getNotificationPreferences,
  saveNotificationPreferences,
} from '../api/users';
import { ALL_CATEGORIES } from '../components/CategorySelector';

describe('Issue 29 - Profile, Settings, Bookmarks & History Helpers', () => {
  beforeEach(async () => {
    await clearReadingHistory();
  });

  test('ALL_CATEGORIES contains 19 news categories', () => {
    expect(ALL_CATEGORIES.length).toBe(19);
    const slugs = ALL_CATEGORIES.map((c) => c.slug);
    expect(slugs).toContain('national');
    expect(slugs).toContain('technology');
    expect(slugs).toContain('finance');
  });

  test('canSaveCategories enforces minimum 3 categories', () => {
    expect(canSaveCategories([])).toBe(false);
    expect(canSaveCategories(['national'])).toBe(false);
    expect(canSaveCategories(['national', 'technology'])).toBe(false);
    expect(canSaveCategories(['national', 'technology', 'business'])).toBe(true);
    expect(canSaveCategories(['national', 'technology', 'business', 'sports'])).toBe(true);
  });

  test('calculateHasMore computes bookmark pagination correctly', () => {
    expect(calculateHasMore(1, 20, 0)).toBe(false);
    expect(calculateHasMore(1, 20, 15)).toBe(false);
    expect(calculateHasMore(1, 20, 20)).toBe(false);
    expect(calculateHasMore(1, 20, 21)).toBe(true);
    expect(calculateHasMore(2, 20, 35)).toBe(false);
    expect(calculateHasMore(2, 20, 45)).toBe(true);
  });

  test('Reading history records, deduplicates, and clears entries', async () => {
    expect(await getReadingHistory()).toEqual([]);

    await addReadingHistory({
      article_id: 'art-1',
      title: 'ISRO Rover Update',
      category: 'science',
      source: 'The Hindu',
      read_at: '2026-12-09T10:00:00Z',
      time_spent_seconds: 18,
    });

    await addReadingHistory({
      article_id: 'art-2',
      title: 'UPI Global Expansion',
      category: 'finance',
      source: 'Mint',
      read_at: '2026-12-09T10:05:00Z',
      time_spent_seconds: 25,
    });

    // Re-reading art-1 moves it to top without duplicate
    await addReadingHistory({
      article_id: 'art-1',
      title: 'ISRO Rover Update',
      category: 'science',
      source: 'The Hindu',
      read_at: '2026-12-09T10:10:00Z',
      time_spent_seconds: 30,
    });

    const history = await getReadingHistory();
    expect(history).toHaveLength(2);
    expect(history[0].article_id).toBe('art-1');
    expect(history[0].time_spent_seconds).toBe(30);

    await clearReadingHistory();
    expect(await getReadingHistory()).toEqual([]);
  });

  test('Notification preferences save and load cleanly', async () => {
    await saveNotificationPreferences({ breakingNews: false, dailyDigest: true });
    const loaded = await getNotificationPreferences();
    expect(loaded).toEqual({ breakingNews: false, dailyDigest: true });
  });
});
