/**
 * NewsSnap AI - Category Marker Tag
 * Quiet hairline tag with a category dot and sentence-case label.
 */

import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { colors, getCategoryColor, typography, spacing, borderRadius } from '../theme';

export interface CategoryBadgeProps {
  category: string;
  size?: 'sm' | 'md';
  style?: ViewStyle;
}

const formatCategoryLabel = (slug: string): string => {
  const clean = (slug || 'general').replace(/[_-]+/g, ' ').trim();
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
};

export const CategoryBadge: React.FC<CategoryBadgeProps> = ({
  category,
  size = 'sm',
  style,
}) => {
  const dotColor = getCategoryColor(category);

  return (
    <View
      style={[
        styles.badge,
        size === 'md' && styles.badgeMd,
        style,
      ]}
    >
      <View style={[styles.dot, { backgroundColor: dotColor }]} />
      <Text style={[styles.text, size === 'md' && styles.textMd]}>
        {formatCategoryLabel(category)}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.divider,
    alignSelf: 'flex-start',
  },
  badgeMd: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: spacing.xs,
  },
  text: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.medium,
    color: colors.textSecondary,
  },
  textMd: {
    fontSize: typography.fontSizes.sm,
  },
});

export default CategoryBadge;
