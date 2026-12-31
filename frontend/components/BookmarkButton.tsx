/**
 * NewsSnap AI - BookmarkButton Component (Issue 28)
 * - Toggle bookmark state with subtle pop & settle animation
 * - Triggers haptic feedback on bookmark/unbookmark
 */

import React, { useEffect, useRef } from 'react';
import { TouchableOpacity, Text, StyleSheet, Animated, Easing, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { triggerHaptic } from '../api/interactions';
import { formatInteractionCount } from '../hooks/useInteractions';
import { colors, typography, spacing } from '../theme';

export interface BookmarkButtonProps {
  isBookmarked: boolean;
  count: number;
  onPress: () => void;
  size?: number;
  showCount?: boolean;
}

export const BookmarkButton: React.FC<BookmarkButtonProps> = ({
  isBookmarked,
  count,
  onPress,
  size = 18,
  showCount = true,
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const translateYAnim = useRef(new Animated.Value(0)).current;
  const prevBookmarkedRef = useRef(isBookmarked);

  useEffect(() => {
    if (prevBookmarkedRef.current !== isBookmarked) {
      prevBookmarkedRef.current = isBookmarked;

      if (isBookmarked) {
        Animated.parallel([
          Animated.sequence([
            Animated.timing(translateYAnim, {
              toValue: -3,
              duration: 100,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
            Animated.spring(translateYAnim, {
              toValue: 0,
              friction: 6,
              tension: 160,
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.spring(scaleAnim, {
              toValue: 1.18,
              friction: 6,
              tension: 180,
              useNativeDriver: true,
            }),
            Animated.timing(scaleAnim, {
              toValue: 1,
              duration: 140,
              easing: Easing.out(Easing.cubic),
              useNativeDriver: true,
            }),
          ]),
        ]).start();
      } else {
        Animated.sequence([
          Animated.timing(scaleAnim, {
            toValue: 0.9,
            duration: 80,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(scaleAnim, {
            toValue: 1,
            duration: 120,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start();
      }
    }
  }, [isBookmarked, scaleAnim, translateYAnim]);

  const handlePress = () => {
    triggerHaptic(isBookmarked ? 'light' : 'success');
    onPress();
  };

  return (
    <TouchableOpacity
      style={styles.button}
      onPress={handlePress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={isBookmarked ? 'Remove bookmark' : 'Bookmark snap'}
      accessibilityState={{ selected: isBookmarked }}
    >
      <Animated.View
        style={[
          styles.iconBox,
          { transform: [{ scale: scaleAnim }, { translateY: translateYAnim }] },
        ]}
      >
        <Ionicons
          name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
          size={size}
          color={isBookmarked ? colors.primary : colors.textSecondary}
        />
      </Animated.View>

      {showCount && (
        <Text
          style={[
            styles.countText,
            isBookmarked && { color: colors.textPrimary, fontWeight: typography.fontWeights.medium },
          ]}
        >
          {formatInteractionCount(count)}
        </Text>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  iconBox: {
    width: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  countText: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    marginLeft: spacing.sm,
    fontWeight: typography.fontWeights.regular,
    fontVariant: ['tabular-nums'],
  },
});

export default BookmarkButton;
