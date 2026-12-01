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
  size = 24,
  showCount = true,
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const animatePress = () => {
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 0.85,
        duration: 80,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 4,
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
      contentParts.push('Read more on NewsSnap AI');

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
      <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
        <Ionicons name="share-social-outline" size={size} color={colors.textSecondary} />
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

export default ShareButton;
