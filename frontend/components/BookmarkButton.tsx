/**
 * NewsSnap AI - BookmarkButton Component (Issue 28)
 * - Toggle bookmark state with spring pop & bounce animation
 * - Triggers haptic feedback on bookmark/unbookmark
 */

import React, { useEffect, useRef } from 'react';
import { TouchableOpacity, Text, StyleSheet, Animated } from 'react-native';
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
  size = 24,
  showCount = true,
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const translateYAnim = useRef(new Animated.Value(0)).current;
  const prevBookmarkedRef = useRef(isBookmarked);

  useEffect(() => {
    if (prevBookmarkedRef.current !== isBookmarked) {
      prevBookmarkedRef.current = isBookmarked;

      if (isBookmarked) {
        // Pop up + spring bounce animation
        Animated.parallel([
          Animated.sequence([
            Animated.timing(translateYAnim, {
              toValue: -5,
              duration: 110,
              useNativeDriver: true,
            }),
            Animated.spring(translateYAnim, {
              toValue: 0,
              friction: 4,
              tension: 140,
              useNativeDriver: true,
            }),
          ]),
          Animated.sequence([
            Animated.spring(scaleAnim, {
              toValue: 1.32,
              friction: 3,
              tension: 160,
              useNativeDriver: true,
            }),
            Animated.spring(scaleAnim, {
              toValue: 1,
              friction: 4,
              useNativeDriver: true,
            }),
          ]),
        ]).start();
      } else {
        Animated.sequence([
          Animated.timing(scaleAnim, {
            toValue: 0.85,
            duration: 90,
            useNativeDriver: true,
          }),
          Animated.spring(scaleAnim, {
            toValue: 1,
            friction: 5,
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
        style={{
          transform: [{ scale: scaleAnim }, { translateY: translateYAnim }],
        }}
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
            isBookmarked && { color: colors.primary, fontWeight: typography.fontWeights.semiBold },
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
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  countText: {
    fontSize: typography.fontSizes.sm,
    color: colors.textSecondary,
    marginLeft: 6,
    fontWeight: typography.fontWeights.medium,
  },
});

export default BookmarkButton;
