/**
 * NewsSnap AI - Search & Discovery Screen
 * Editorial search input, quiet topic tags, and search state.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useLanguage } from '../context/LanguageContext';
import { colors, typography, spacing, borderRadius } from '../theme';

const TRENDING_TOPICS = [
  'Chandrayaan',
  'Union Budget',
  'Semiconductors',
  'Test Cricket',
  'Electric Vehicles',
  'Monsoon Forecast',
];

export const SearchScreen: React.FC = () => {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');

  return (
    <View style={styles.container}>
      <View style={styles.searchBarContainer}>
        <Ionicons name="search-outline" size={18} color={colors.textMuted} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder={t('searchPlaceholder', 'Search')}
          placeholderTextColor={colors.textMuted}
          value={query}
          onChangeText={setQuery}
          clearButtonMode="while-editing"
        />
        {query.length > 0 && (
          <TouchableOpacity onPress={() => setQuery('')} accessibilityLabel="Clear search">
            <Ionicons name="close-circle" size={18} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('trending', 'Trending topics')}</Text>
        <View style={styles.tagsRow}>
          {TRENDING_TOPICS.map((topic) => (
            <TouchableOpacity
              key={topic}
              style={styles.tagPill}
              onPress={() => setQuery(topic)}
              activeOpacity={0.75}
            >
              <Text style={styles.tagText}>{topic}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.emptyContainer}>
        <Ionicons name="newspaper-outline" size={32} color={colors.textMuted} />
        <Text style={styles.emptyText}>
          {query
            ? `Stories matching "${query}"`
            : 'Search stories across 12 Indian languages'}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    padding: spacing.base,
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.base,
    borderWidth: 1,
    borderColor: colors.border,
    height: 44,
    marginBottom: spacing.lg,
  },
  searchIcon: {
    marginRight: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: typography.fontSizes.base,
    color: colors.textPrimary,
  },
  section: {
    marginBottom: spacing.lg,
  },
  sectionTitle: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.medium,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tagPill: {
    backgroundColor: colors.card,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  tagText: {
    fontSize: typography.fontSizes.sm,
    color: colors.textPrimary,
    fontWeight: typography.fontWeights.regular,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  emptyText: {
    fontSize: typography.fontSizes.sm,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.md,
  },
});

export default SearchScreen;
