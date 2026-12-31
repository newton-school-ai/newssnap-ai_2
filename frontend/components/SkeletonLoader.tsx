/**
 * NewsSnap AI - Skeleton Loader Component
 * Calm editorial placeholder matching the SnapCard layout without distracting loops.
 */

import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing, useWindowDimensions } from 'react-native';
import { colors, spacing, borderRadius } from '../theme';

interface SkeletonLoaderProps {
  count?: number;
}

export const SkeletonLoader: React.FC<SkeletonLoaderProps> = () => {
  const { height } = useWindowDimensions();
  const fadeAnim = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  return (
    <Animated.View style={[styles.container, { height, opacity: fadeAnim }]}>
      {/* Hero Image Placeholder */}
      <View style={styles.imageSkeleton} />

      {/* Content Area */}
      <View style={styles.contentContainer}>
        <View style={styles.topBar}>
          <View style={styles.badgeSkeleton} />
          <View style={styles.sourceSkeleton} />
        </View>

        <View style={styles.titleLine1} />
        <View style={styles.titleLine2} />

        <View style={styles.divider} />

        <View style={styles.summaryLine} />
        <View style={styles.summaryLine} />
        <View style={styles.summaryLine} />
        <View style={styles.summaryLineShort} />
      </View>

      {/* Quiet Bottom Action Bar Placeholder */}
      <View style={styles.bottomBar}>
        <View style={styles.actionSkeleton} />
        <View style={styles.actionSkeleton} />
        <View style={styles.actionSkeleton} />
        <View style={styles.actionSkeletonWide} />
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: colors.background,
    justifyContent: 'space-between',
    paddingBottom: spacing.xl,
  },
  imageSkeleton: {
    width: '100%',
    height: '40%',
    backgroundColor: colors.cardAlt,
  },
  contentContainer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.base,
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.base,
  },
  badgeSkeleton: {
    width: 80,
    height: 24,
    borderRadius: borderRadius.sm,
    backgroundColor: colors.cardAlt,
  },
  sourceSkeleton: {
    width: 96,
    height: 16,
    borderRadius: borderRadius.xs,
    backgroundColor: colors.cardAlt,
  },
  titleLine1: {
    width: '100%',
    height: 20,
    borderRadius: borderRadius.xs,
    backgroundColor: colors.cardAlt,
    marginBottom: spacing.sm,
  },
  titleLine2: {
    width: '72%',
    height: 20,
    borderRadius: borderRadius.xs,
    backgroundColor: colors.cardAlt,
    marginBottom: spacing.base,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
    marginBottom: spacing.base,
  },
  summaryLine: {
    width: '100%',
    height: 16,
    borderRadius: borderRadius.xs,
    backgroundColor: colors.cardAlt,
    marginBottom: spacing.sm,
  },
  summaryLineShort: {
    width: '60%',
    height: 16,
    borderRadius: borderRadius.xs,
    backgroundColor: colors.cardAlt,
  },
  bottomBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  actionSkeleton: {
    width: 48,
    height: 28,
    borderRadius: borderRadius.base,
    backgroundColor: colors.cardAlt,
  },
  actionSkeletonWide: {
    width: 88,
    height: 28,
    borderRadius: borderRadius.base,
    backgroundColor: colors.cardAlt,
  },
});

export default SkeletonLoader;
