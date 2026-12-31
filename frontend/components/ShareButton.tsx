/**
 * NewsSnap AI - ShareButton Component (Issue 28)
 * - Opens native iOS/Android Share sheet via React Native Share API
 * - Records share interaction telemetry cleanly without blocking the user
 */

import React, { useRef } from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  Animated,
  Easing,
  Share,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { triggerHaptic, trackShare } from '../api/interactions';
import { formatInteractionCount } from '../hooks/useInteractions';
import { colors, typography, spacing } from '../theme';

export interface ShareButtonProps {
  articleId?: string;
  title?: string;
  summary?: string;
  url?: string;
  count: number;
  onPress?: () => void;
  onShared?: () => void;
  size?: number;
  showCount?: boolean;
}

export const ShareButton: React.FC<ShareButtonProps> = ({
  articleId,
  title = 'NewsSnap AI Story',
  summary,
  url,
  count,
  onPress,
  onShared,
  size = 18,
  showCount = true,
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const animatePress = () => {
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.94,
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
  };

  const handleSharePress = async () => {
    animatePress();
    triggerHaptic('light');

    if (onPress) {
      onPress();
      return;
    }

    try {
      const contentParts = [title];
      if (summary) contentParts.push(summary);
      if (url) contentParts.push(url);
      contentParts.push('Read on NewsSnap AI');

      const result = await Share.share({
        title,
        message: contentParts.join('\n\n'),
        url,
      });

      if (result.action !== Share.dismissedAction) {
        if (articleId) {
          trackShare(articleId, 'native').catch(() => {
            // Silently ignore network tracking error
          });
        }
        if (onShared) {
          onShared();
        }
      }
    } catch (err: any) {
      if (err?.message) {
        Alert.alert('Share', err.message);
      }
    }
  };

  return (
    <TouchableOpacity
      style={styles.button}
      onPress={handleSharePress}
      activeOpacity={0.75}
      accessibilityRole="button"
      accessibilityLabel="Share snap"
    >
      <Animated.View style={[styles.iconBox, { transform: [{ scale: scaleAnim }] }]}>
        <Ionicons name="share-outline" size={size} color={colors.textSecondary} />
      </Animated.View>

      {showCount && (
        <Text style={styles.countText}>{formatInteractionCount(count)}</Text>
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

export default ShareButton;
