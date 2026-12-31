/**
 * NewsSnap AI - User Profile Screen (Issue 29)
 * Displays Google avatar (or initials fallback), reader name, reading stats,
 * and quick navigation to Reading History, Bookmarks, and Settings.
 */

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';

import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { getReadingHistory, getUserBookmarks } from '../api/users';
import { RootNavigationProp } from '../navigation/types';
import Button from '../components/Button';
import { colors, typography, spacing, borderRadius, getCategoryColor } from '../theme';

const formatTopic = (slug: string): string => {
  const clean = slug.replace(/[_-]+/g, ' ').trim();
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
};

export const ProfileScreen: React.FC = () => {
  const navigation = useNavigation<RootNavigationProp>();
  const { user, signOut } = useAuth();
  const { languageOption, t } = useLanguage();

  const [articlesRead, setArticlesRead] = useState<number>(user?.articles_read ?? 0);
  const [bookmarksCount, setBookmarksCount] = useState<number>(user?.bookmarks_count ?? 0);

  useFocusEffect(
    useCallback(() => {
      let active = true;

      const loadStats = async () => {
        try {
          const history = await getReadingHistory();
          if (active) {
            setArticlesRead(user?.articles_read ?? history.length);
          }
        } catch {
          // Ignore local history read error
        }

        try {
          const bm = await getUserBookmarks(1, 1);
          if (active) {
            setBookmarksCount(bm.total);
          }
        } catch {
          // Keep existing count when offline
        }
      };

      loadStats();
      return () => {
        active = false;
      };
    }, [user?.articles_read])
  );

  const topics = user?.categories && user.categories.length > 0
    ? user.categories
    : ['technology', 'national', 'business'];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Reader Identity (Google Avatar + Name + Email) */}
      <View style={styles.profileCard}>
        {user?.avatar_url ? (
          <Image
            source={{ uri: user.avatar_url }}
            style={styles.avatarImage}
            accessibilityLabel="User profile avatar"
          />
        ) : (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {user?.name ? user.name.charAt(0).toUpperCase() : 'R'}
            </Text>
          </View>
        )}

        <View style={styles.profileInfo}>
          <Text style={styles.name}>{user?.name || 'NewsSnap Reader'}</Text>
          <Text style={styles.email}>{user?.email || 'reader@newssnap.ai'}</Text>
        </View>
      </View>

      {/* Reading Stats Row */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{articlesRead}</Text>
          <Text style={styles.statLabel}>Stories read</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{bookmarksCount}</Text>
          <Text style={styles.statLabel}>Saved</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{topics.length}</Text>
          <Text style={styles.statLabel}>Topics</Text>
        </View>
      </View>

      {/* Navigation Section */}
      <Text style={styles.sectionLabel}>Library</Text>
      <View style={styles.section}>
        <TouchableOpacity
          style={styles.menuItem}
          onPress={() => navigation.navigate('History')}
          activeOpacity={0.75}
        >
          <View style={styles.menuLeft}>
            <View style={styles.iconBox}>
              <Ionicons name="time-outline" size={18} color={colors.textSecondary} />
            </View>
            <Text style={styles.menuText}>Reading history</Text>
          </View>
          <View style={styles.menuRight}>
            <Text style={styles.menuDetail}>{articlesRead}</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuItem, styles.menuBorderTop]}
          onPress={() => navigation.navigate('MainTabs', { screen: 'Bookmarks' })}
          activeOpacity={0.75}
        >
          <View style={styles.menuLeft}>
            <View style={styles.iconBox}>
              <Ionicons name="bookmark-outline" size={18} color={colors.textSecondary} />
            </View>
            <Text style={styles.menuText}>Saved stories</Text>
          </View>
          <View style={styles.menuRight}>
            <Text style={styles.menuDetail}>{bookmarksCount}</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuItem, styles.menuBorderTop]}
          onPress={() => navigation.navigate('Notifications')}
          activeOpacity={0.75}
        >
          <View style={styles.menuLeft}>
            <View style={styles.iconBox}>
              <Ionicons name="notifications-outline" size={18} color={colors.textSecondary} />
            </View>
            <Text style={styles.menuText}>Notifications</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      {/* Preferences & Settings */}
      <Text style={styles.sectionLabel}>Preferences</Text>
      <View style={styles.section}>
        <TouchableOpacity
          style={styles.menuItem}
          onPress={() => navigation.navigate('Settings')}
          activeOpacity={0.75}
        >
          <View style={styles.menuLeft}>
            <View style={styles.iconBox}>
              <Ionicons name="options-outline" size={18} color={colors.textSecondary} />
            </View>
            <Text style={styles.menuText}>Settings</Text>
          </View>
          <View style={styles.menuRight}>
            <Text style={styles.currentLang}>{languageOption.nativeName}</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuItem, styles.menuBorderTop]}
          onPress={() => navigation.navigate('LanguagePicker')}
          activeOpacity={0.75}
        >
          <View style={styles.menuLeft}>
            <View style={styles.iconBox}>
              <Ionicons name="language-outline" size={18} color={colors.textSecondary} />
            </View>
            <Text style={styles.menuText}>{t('changeLanguage', 'Reading language')}</Text>
          </View>
          <View style={styles.menuRight}>
            <Text style={styles.menuDetail}>{languageOption.name}</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </View>
        </TouchableOpacity>

        <View style={[styles.categoryItem, styles.menuBorderTop]}>
          <View style={styles.categoryHeader}>
            <View style={styles.iconBox}>
              <Ionicons name="albums-outline" size={18} color={colors.textSecondary} />
            </View>
            <Text style={styles.menuText}>Followed topics</Text>
          </View>
          <View style={styles.pillsRow}>
            {topics.map((cat) => (
              <View key={cat} style={styles.categoryPill}>
                <View style={[styles.categoryDot, { backgroundColor: getCategoryColor(cat) }]} />
                <Text style={styles.categoryPillText}>{formatTopic(cat)}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      <Button
        title={t('logout', 'Log out')}
        variant="outline"
        onPress={signOut}
        style={styles.logoutBtn}
        textStyle={styles.logoutText}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.base,
    paddingBottom: spacing.xxl,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: borderRadius.md,
    padding: spacing.base,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.divider,
    gap: spacing.md,
  },
  avatarImage: {
    width: 48,
    height: 48,
    borderRadius: borderRadius.base,
    backgroundColor: colors.cardAlt,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: borderRadius.base,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: colors.textInverse,
    fontSize: typography.fontSizes.lg,
    fontWeight: typography.fontWeights.medium,
  },
  profileInfo: {
    flex: 1,
  },
  name: {
    fontSize: typography.fontSizes.md,
    fontWeight: typography.fontWeights.medium,
    color: colors.textPrimary,
  },
  email: {
    fontSize: typography.fontSizes.sm,
    color: colors.textSecondary,
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.xl,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.divider,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  statValue: {
    fontSize: typography.fontSizes.xl,
    fontWeight: typography.fontWeights.medium,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  sectionLabel: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.medium,
    color: colors.textMuted,
    marginBottom: spacing.sm,
    marginLeft: spacing.xs,
  },
  section: {
    backgroundColor: colors.card,
    borderRadius: borderRadius.md,
    marginBottom: spacing.lg,
    borderWidth: 1,
    borderColor: colors.divider,
    overflow: 'hidden',
  },
  menuItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    minHeight: 44,
  },
  menuBorderTop: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  menuLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconBox: {
    width: 20,
    alignItems: 'center',
  },
  menuRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  menuText: {
    fontSize: typography.fontSizes.base,
    color: colors.textPrimary,
    fontWeight: typography.fontWeights.regular,
  },
  currentLang: {
    fontSize: typography.fontSizes.sm,
    color: colors.accent,
    fontWeight: typography.fontWeights.medium,
  },
  menuDetail: {
    fontSize: typography.fontSizes.sm,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  categoryItem: {
    padding: spacing.base,
  },
  categoryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  pillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  categoryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.divider,
    gap: 6,
  },
  categoryDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  categoryPillText: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    fontWeight: typography.fontWeights.medium,
  },
  logoutBtn: {
    borderColor: colors.divider,
    marginTop: spacing.sm,
  },
  logoutText: {
    color: colors.error,
  },
});

export default ProfileScreen;
