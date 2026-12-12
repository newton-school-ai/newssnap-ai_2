/**
 * NewsSnap AI - CategorySelector Component (Issue 29)
 * Reusable multi-select category picker enforcing minimum selection rules (min 3).
 * Used in both 3-step Onboarding and Settings preferences.
 */

import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { colors, typography, spacing, borderRadius, getCategoryColor } from '../theme';

export interface CategoryOptionItem {
  slug: string;
  name: string;
}

export const ALL_CATEGORIES: CategoryOptionItem[] = [
  { slug: 'national', name: 'National' },
  { slug: 'international', name: 'International' },
  { slug: 'politics', name: 'Politics' },
  { slug: 'business', name: 'Business' },
  { slug: 'finance', name: 'Finance' },
  { slug: 'sports', name: 'Sports' },
  { slug: 'technology', name: 'Technology' },
  { slug: 'science', name: 'Science' },
  { slug: 'automobile', name: 'Automobile' },
  { slug: 'education', name: 'Education' },
  { slug: 'health', name: 'Health' },
  { slug: 'entertainment', name: 'Entertainment' },
  { slug: 'lifestyle', name: 'Lifestyle' },
  { slug: 'crime', name: 'Crime' },
  { slug: 'environment', name: 'Environment' },
  { slug: 'jobs', name: 'Jobs' },
  { slug: 'defence', name: 'Defence' },
  { slug: 'real_estate', name: 'Real Estate' },
  { slug: 'opinion', name: 'Opinion' },
];

export interface CategorySelectorProps {
  selectedCategories: string[];
  onChange: (categories: string[]) => void;
  minSelected?: number;
  categories?: CategoryOptionItem[];
  title?: string;
}

export const CategorySelector: React.FC<CategorySelectorProps> = ({
  selectedCategories,
  onChange,
  minSelected = 3,
  categories = ALL_CATEGORIES,
  title = 'Topics',
}) => {
  const toggleCategory = (slug: string) => {
    if (selectedCategories.includes(slug)) {
      onChange(selectedCategories.filter((item) => item !== slug));
    } else {
      onChange([...selectedCategories, slug]);
    }
  };

  const meetsMinimum = selectedCategories.length >= minSelected;

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Text style={[styles.counterText, !meetsMinimum && styles.counterWarning]}>
          {selectedCategories.length} selected · min {minSelected}
        </Text>
      </View>

      <View style={styles.grid}>
        {categories.map((cat) => {
          const isSelected = selectedCategories.includes(cat.slug);
          const dotColor = getCategoryColor(cat.slug);

          return (
            <TouchableOpacity
              key={cat.slug}
              style={[styles.chip, isSelected && styles.chipSelected]}
              onPress={() => toggleCategory(cat.slug)}
              activeOpacity={0.75}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSelected }}
            >
              <View
                style={[
                  styles.dot,
                  { backgroundColor: isSelected ? colors.textInverse : dotColor },
                ]}
              />
              <Text style={[styles.chipText, isSelected && styles.chipTextSelected]}>
                {cat.name}
              </Text>
              {isSelected && (
                <Ionicons
                  name="checkmark"
                  size={14}
                  color={colors.textInverse}
                  style={styles.checkIcon}
                />
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {!meetsMinimum && (
        <Text style={styles.helperError}>
          Select at least {minSelected} topics to continue
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: spacing.md,
  },
  sectionTitle: {
    fontSize: typography.fontSizes.md,
    fontWeight: typography.fontWeights.medium,
    color: colors.textPrimary,
  },
  counterText: {
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  counterWarning: {
    color: colors.accent,
    fontWeight: typography.fontWeights.medium,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.base,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  chipSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: spacing.xs,
  },
  chipText: {
    fontSize: typography.fontSizes.sm,
    color: colors.textPrimary,
    fontWeight: typography.fontWeights.regular,
  },
  chipTextSelected: {
    color: colors.textInverse,
    fontWeight: typography.fontWeights.medium,
  },
  checkIcon: {
    marginLeft: spacing.xs,
  },
  helperError: {
    marginTop: spacing.md,
    fontSize: typography.fontSizes.xs,
    color: colors.accent,
  },
});

export default CategorySelector;
