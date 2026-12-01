/**
 * NewsSnap AI - LikeButton & FloatingHeart Component (Issue 28)
 * - Heart fill & spring bounce animation on toggle
 * - Haptic feedback on press
 * - Exported FloatingHeart overlay triggered on double-tap snap
 */

import React, { useEffect, useRef } from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  Animated,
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
  size = 24,
  showCount = true,
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const fillAnim = useRef(new Animated.Value(isLiked ? 1 : 0)).current;
  const prevLikedRef = useRef(isLiked);

  useEffect(() => {
    if (prevLikedRef.current !== isLiked) {
      prevLikedRef.current = isLiked;

      if (isLiked) {
        // Heart fill & spring bounce animation
        Animated.parallel([
          Animated.sequence([
            Animated.spring(scaleAnim, {
              toValue: 1.38,
              friction: 3,
              tension: 160,
              useNativeDriver: true,
            }),
            Animated.spring(scaleAnim, {
              toValue: 1,
              friction: 4,
              tension: 120,
              useNativeDriver: true,
            }),
          ]),
          Animated.timing(fillAnim, {
            toValue: 1,
            duration: 200,
            useNativeDriver: true,
          }),
        ]).start();
      } else {
        Animated.parallel([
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
          ]),
          Animated.timing(fillAnim, {
            toValue: 0,
            duration: 150,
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
        {/* Outline icon base */}
        <Ionicons
          name="heart-outline"
          size={size}
          color={isLiked ? colors.error : colors.textSecondary}
        />
        {/* Animated filled heart overlay */}
        <Animated.View style={[styles.filledHeartOverlay, { opacity: fillAnim }]}>
          <Ionicons name="heart" size={size} color={colors.error} />
        </Animated.View>
      </Animated.View>

      {showCount && (
        <Text
          style={[
            styles.countText,
            isLiked && { color: colors.error, fontWeight: typography.fontWeights.semiBold },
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

    scaleAnim.setValue(0.2);
    opacityAnim.setValue(1);
    translateYAnim.setValue(0);

    Animated.sequence([
      Animated.spring(scaleAnim, {
        toValue: 1.2,
        friction: 4,
        tension: 180,
        useNativeDriver: true,
      }),
      Animated.parallel([
        Animated.timing(translateYAnim, {
          toValue: -48,
          duration: 420,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 0,
          duration: 420,
          delay: 120,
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
          size={92}
          color={colors.error}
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
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  iconWrapper: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
  },
  filledHeartOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  countText: {
    fontSize: typography.fontSizes.sm,
    color: colors.textSecondary,
    marginLeft: 6,
    fontWeight: typography.fontWeights.medium,
  },
  floatingContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 30,
  },
  floatingHeartShadow: {
    textShadowColor: 'rgba(0, 0, 0, 0.25)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 10,
  },
});

export default LikeButton;
