/**
 * NewsSnap AI - User Profile & Settings Screen
 * Quiet newsprint settings surface with uniform icon column and sentence-case hierarchy.
 */

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';

import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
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

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Reader Header */}
      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {user?.name ? user.name.charAt(0).toUpperCase() : 'R'}
          </Text>
        </View>
        <View style={styles.profileInfo}>
          <Text style={styles.name}>{user?.name || 'NewsSnap Reader'}</Text>
          <Text style={styles.email}>{user?.email || 'reader@newssnap.ai'}</Text>
        </View>
      </View>

      {/* Preferences Section */}
      <Text style={styles.sectionLabel}>Preferences</Text>
      <View style={styles.section}>
        <TouchableOpacity
          style={styles.menuItem}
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
            <Text style={styles.currentLang}>{languageOption.nativeName}</Text>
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
            {(user?.categories || ['technology', 'national', 'business']).map((cat) => (
              <View key={cat} style={styles.categoryPill}>
                <View style={[styles.categoryDot, { backgroundColor: getCategoryColor(cat) }]} />
                <Text style={styles.categoryPillText}>{formatTopic(cat)}</Text>
              </View>
            ))}
          </View>
        </View>
      </View>

      {/* App Info Section */}
      <Text style={styles.sectionLabel}>About</Text>
      <View style={styles.section}>
        <View style={styles.menuItem}>
          <View style={styles.menuLeft}>
            <View style={styles.iconBox}>
              <Ionicons name="information-circle-outline" size={18} color={colors.textSecondary} />
            </View>
            <Text style={styles.menuText}>Edition version</Text>
          </View>
          <Text style={styles.menuDetail}>1.0.0</Text>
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
    marginBottom: spacing.xl,
    borderWidth: 1,
    borderColor: colors.divider,
    gap: spacing.md,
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
