/**
 * NewsSnap AI - LikeButton & FloatingHeart Component (Issue 28)
 * - Heart fill & restrained scale animation using ease-out timing
 * - Haptic feedback on press
 * - FloatingHeart overlay triggered on double-tap snap
 */

import React, { useEffect, useRef } from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  Animated,
  Easing,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { triggerHaptic } from '../api/interactions';
import { formatInteractionCount } from '../hooks/useInteractions';
import { colors, typography, spacing } from '../theme';

export interface LikeButtonProps {
  isLiked: boolean;
  count: number;
  onPress: () => void;
  size?: number;
  showCount?: boolean;
}

export const LikeButton: React.FC<LikeButtonProps> = ({
  isLiked,
  count,
  onPress,
  size = 18,
  showCount = true,
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const fillAnim = useRef(new Animated.Value(isLiked ? 1 : 0)).current;
  const prevLikedRef = useRef(isLiked);

  useEffect(() => {
    if (prevLikedRef.current !== isLiked) {
      prevLikedRef.current = isLiked;

      if (isLiked) {
        Animated.parallel([
          Animated.sequence([
            Animated.spring(scaleAnim, {
              toValue: 1.2,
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
          Animated.timing(fillAnim, {
            toValue: 1,
            duration: 160,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start();
      } else {
        Animated.parallel([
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
          ]),
          Animated.timing(fillAnim, {
            toValue: 0,
            duration: 140,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]).start();
      }
    }
  }, [isLiked, scaleAnim, fillAnim]);

  const handlePress = () => {
    triggerHaptic(isLiked ? 'light' : 'medium');
    onPress();
  };

  return (
    <TouchableOpacity
      style={styles.button}
      onPress={handlePress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel={isLiked ? 'Unlike snap' : 'Like snap'}
      accessibilityState={{ selected: isLiked }}
    >
      <Animated.View style={[styles.iconWrapper, { transform: [{ scale: scaleAnim }] }]}>
        <Ionicons
          name="heart-outline"
          size={size}
          color={isLiked ? colors.accent : colors.textSecondary}
        />
        <Animated.View style={[styles.filledHeartOverlay, { opacity: fillAnim }]}>
          <Ionicons name="heart" size={size} color={colors.accent} />
        </Animated.View>
      </Animated.View>

      {showCount && (
        <Text
          style={[
            styles.countText,
            isLiked && { color: colors.accent, fontWeight: typography.fontWeights.medium },
          ]}
        >
          {formatInteractionCount(count)}
        </Text>
      )}
    </TouchableOpacity>
  );
};

export interface FloatingHeartProps {
  visible: boolean;
  triggerKey: number;
}

/**
 * Animated floating heart overlay rendered at the center of a SnapCard when double-tapped.
 */
export const FloatingHeart: React.FC<FloatingHeartProps> = ({ visible, triggerKey }) => {
  const scaleAnim = useRef(new Animated.Value(0)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const translateYAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible || triggerKey === 0) return;

    scaleAnim.setValue(0.4);
    opacityAnim.setValue(1);
    translateYAnim.setValue(0);

    Animated.sequence([
      Animated.spring(scaleAnim, {
        toValue: 1.08,
        friction: 6,
        tension: 180,
        useNativeDriver: true,
      }),
      Animated.parallel([
        Animated.timing(translateYAnim, {
          toValue: -36,
          duration: 360,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 0,
          duration: 360,
          delay: 100,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    ]).start();
  }, [visible, triggerKey, scaleAnim, opacityAnim, translateYAnim]);

  if (!visible) return null;

  return (
    <View style={styles.floatingContainer} pointerEvents="none">
      <Animated.View
        style={{
          opacity: opacityAnim,
          transform: [{ scale: scaleAnim }, { translateY: translateYAnim }],
        }}
      >
        <Ionicons
          name="heart"
          size={80}
          color={colors.accent}
          style={styles.floatingHeartShadow}
        />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  iconWrapper: {
    width: 20,
    height: 20,
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  filledHeartOverlay: {
    position: 'absolute',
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
  floatingContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 30,
  },
  floatingHeartShadow: {
    textShadowColor: 'rgba(24, 22, 19, 0.18)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 8,
  },
});

export default LikeButton;
