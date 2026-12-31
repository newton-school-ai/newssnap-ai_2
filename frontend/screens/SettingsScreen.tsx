/**
 * NewsSnap AI - Settings Screen (Issue 29)
 * Manage reading language (updates feed immediately), editable categories (min 3),
 * notification preferences, and JWT-clearing logout.
 */

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';

import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  getNotificationPreferences,
  saveNotificationPreferences,
  NotificationPreferences,
} from '../api/users';
import {
  getBackendNotificationPreferences,
  updateBackendNotificationPreferences,
} from '../utils/notifications';
import CategorySelector from '../components/CategorySelector';
import Button from '../components/Button';
import { RootNavigationProp } from '../navigation/types';
import { colors, typography, spacing, borderRadius } from '../theme';

export const SettingsScreen: React.FC = () => {
  const navigation = useNavigation<RootNavigationProp>();
  const { user, updatePreferences, signOut } = useAuth();
  const { language, languageOption, t } = useLanguage();

  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    user?.categories && user.categories.length > 0
      ? user.categories
      : ['technology', 'national', 'business']
  );
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>({
    breakingNews: true,
    dailyDigest: true,
  });
  const [savingCategories, setSavingCategories] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  useEffect(() => {
    if (user?.categories && user.categories.length > 0) {
      setSelectedCategories(user.categories);
    }
  }, [user?.categories]);

  useEffect(() => {
    getNotificationPreferences().then(setNotifPrefs);
    getBackendNotificationPreferences()
      .then((backendPrefs) => {
        const merged: NotificationPreferences = {
          breakingNews: backendPrefs.breaking_news,
          dailyDigest: backendPrefs.daily_digest,
        };
        setNotifPrefs(merged);
        saveNotificationPreferences(merged);
      })
      .catch(() => {
        // Keep local prefs when offline
      });
  }, []);

  const handleToggleNotification = async (key: keyof NotificationPreferences, value: boolean) => {
    const nextPrefs = { ...notifPrefs, [key]: value };
    setNotifPrefs(nextPrefs);
    await saveNotificationPreferences(nextPrefs);
    updateBackendNotificationPreferences({
      breaking_news: nextPrefs.breakingNews,
      daily_digest: nextPrefs.dailyDigest,
    }).catch(() => {});
  };

  const handleSaveCategories = async () => {
    if (selectedCategories.length < 3) {
      Alert.alert('Minimum topics required', 'Select at least 3 topics before saving');
      return;
    }

    setSavingCategories(true);
    setSavedFeedback(false);
    try {
      await updatePreferences({
        primary_language: language,
        categories: selectedCategories,
      });
      setSavedFeedback(true);
    } finally {
      setSavingCategories(false);
    }
  };

  const handleLogout = async () => {
    await signOut();
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Reading Language */}
      <Text style={styles.sectionLabel}>Language</Text>
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.row}
          onPress={() => navigation.navigate('LanguagePicker')}
          activeOpacity={0.75}
        >
          <View style={styles.rowLeft}>
            <View style={styles.iconBox}>
              <Ionicons name="language-outline" size={18} color={colors.textSecondary} />
            </View>
            <Text style={styles.rowTitle}>{t('changeLanguage', 'Reading language')}</Text>
          </View>
          <View style={styles.rowRight}>
            <Text style={styles.activeValue}>{languageOption.nativeName}</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
          </View>
        </TouchableOpacity>
      </View>

      {/* Editable Category Preferences (min 3) */}
      <Text style={styles.sectionLabel}>Topics</Text>
      <View style={styles.topicsCard}>
        <CategorySelector
          selectedCategories={selectedCategories}
          onChange={(next) => {
            setSelectedCategories(next);
            setSavedFeedback(false);
          }}
          minSelected={3}
          title="Followed topics"
        />

        <View style={styles.saveRow}>
          <Button
            title={savedFeedback ? 'Preferences saved' : 'Save topics'}
            onPress={handleSaveCategories}
            loading={savingCategories}
            disabled={selectedCategories.length < 3}
            style={styles.saveBtn}
          />
        </View>
      </View>

      {/* Notification Preferences */}
      <Text style={styles.sectionLabel}>Notifications</Text>
      <View style={styles.card}>
        <View style={styles.row}>
          <View style={styles.rowLeft}>
            <View style={styles.iconBox}>
              <Ionicons name="notifications-outline" size={18} color={colors.textSecondary} />
            </View>
            <Text style={styles.rowTitle}>Breaking news alerts</Text>
          </View>
          <Switch
            value={notifPrefs.breakingNews}
            onValueChange={(val) => handleToggleNotification('breakingNews', val)}
            trackColor={{ false: colors.cardAlt, true: colors.primary }}
            thumbColor={colors.card}
          />
        </View>

        <View style={[styles.row, styles.rowBorderTop]}>
          <View style={styles.rowLeft}>
            <View style={styles.iconBox}>
              <Ionicons name="sunny-outline" size={18} color={colors.textSecondary} />
            </View>
            <Text style={styles.rowTitle}>Daily morning digest</Text>
          </View>
          <Switch
            value={notifPrefs.dailyDigest}
            onValueChange={(val) => handleToggleNotification('dailyDigest', val)}
            trackColor={{ false: colors.cardAlt, true: colors.primary }}
            thumbColor={colors.card}
          />
        </View>
      </View>

      {/* Account / Logout */}
      <Text style={styles.sectionLabel}>Account</Text>
      <Button
        title={t('logout', 'Log out')}
        variant="outline"
        onPress={handleLogout}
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
  sectionLabel: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.medium,
    color: colors.textMuted,
    marginBottom: spacing.sm,
    marginLeft: spacing.xs,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.divider,
    marginBottom: spacing.lg,
    overflow: 'hidden',
  },
  topicsCard: {
    backgroundColor: colors.card,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.divider,
    padding: spacing.base,
    marginBottom: spacing.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    minHeight: 48,
  },
  rowBorderTop: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  iconBox: {
    width: 20,
    alignItems: 'center',
  },
  rowTitle: {
    fontSize: typography.fontSizes.base,
    color: colors.textPrimary,
  },
  activeValue: {
    fontSize: typography.fontSizes.sm,
    color: colors.accent,
    fontWeight: typography.fontWeights.medium,
  },
  saveRow: {
    marginTop: spacing.base,
  },
  saveBtn: {
    width: '100%',
  },
  logoutBtn: {
    borderColor: colors.divider,
  },
  logoutText: {
    color: colors.error,
  },
});

export default SettingsScreen;
