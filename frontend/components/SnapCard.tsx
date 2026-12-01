/**
 * NewsSnap AI - SnapCard Component (Issue 26 & Issue 28)
 * Full-screen Instagram/Inshorts-style news card with image, category badge,
 * source attribution, concise bullet-point summary, double-tap floating heart,
 * and interactive social action bar.
 */

import React, { memo, useRef, useState } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { FeedItem } from '../api/feed';
import CategoryBadge from './CategoryBadge';
import InteractionBar from './InteractionBar';
import { FloatingHeart } from './LikeButton';
import { triggerHaptic } from '../api/interactions';
import { colors, typography, spacing } from '../theme';

const DOUBLE_TAP_DELAY_MS = 300;

export interface SnapCardProps {
  item: FeedItem;
  height: number;
  isLiked: boolean;
  isBookmarked: boolean;
  onToggleLike: (articleId: string) => void;
  onDoubleTapLike?: (articleId: string) => void;
  onToggleBookmark: (articleId: string) => void;
  onShare: (item: FeedItem) => void;
  onOpenComments?: (item: FeedItem) => void;
  onReadMore: (item: FeedItem) => void;
}

export const SnapCard: React.FC<SnapCardProps> = memo(({
  item,
  height,
  isLiked,
  isBookmarked,
  onToggleLike,
  onDoubleTapLike,
  onToggleBookmark,
  onShare,
  onOpenComments,
  onReadMore,
}) => {
  const dynamicLikes = item.interaction_counts?.likes || 0;
  const dynamicBookmarks = item.interaction_counts?.bookmarks || 0;
  const dynamicComments = item.interaction_counts?.comments || 0;
  const dynamicShares = item.interaction_counts?.shares || 0;

  const lastTapRef = useRef<number>(0);
  const [floatingVisible, setFloatingVisible] = useState(false);
  const [floatingTriggerKey, setFloatingTriggerKey] = useState(0);

  const handleCardPress = () => {
    const now = Date.now();
    if (now - lastTapRef.current < DOUBLE_TAP_DELAY_MS) {
      lastTapRef.current = 0;
      triggerHaptic('medium');
      setFloatingVisible(true);
      setFloatingTriggerKey((prev) => prev + 1);

      if (onDoubleTapLike) {
        onDoubleTapLike(item.article_id);
      } else if (!isLiked) {
        onToggleLike(item.article_id);
      }
    } else {
      lastTapRef.current = now;
    }
  };

  return (
    <View style={[styles.cardContainer, { height }]}>
      {/* Double-tap gesture area covering Image + Content */}
      <Pressable
        style={styles.doubleTapArea}
        onPress={handleCardPress}
        accessibilityHint="Double tap to like snap"
      >
        {/* Top Image Banner */}
        <View style={styles.imageContainer}>
          {item.image_url ? (
            <Image
              source={{ uri: item.image_url }}
              style={styles.image}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.placeholderImage}>
              <Ionicons name="newspaper-outline" size={48} color={colors.textMuted} />
            </View>
          )}
        </View>

        {/* Main Content Area */}
        <View style={styles.contentWrapper}>
          {/* Category Badge & Metadata */}
          <View style={styles.metaRow}>
            <CategoryBadge category={item.category} size="sm" />
            <View style={styles.sourceMeta}>
              <Text style={styles.sourceText} numberOfLines={1}>
                {item.source}
              </Text>
              <Text style={styles.dotSeparator}>•</Text>
              <Text style={styles.timeText}>{item.time_ago}</Text>
            </View>
          </View>

          {/* Title */}
          <Text style={styles.titleText} numberOfLines={3}>
            {item.title}
          </Text>

          <View style={styles.divider} />

          {/* Summary (Concise 60-word news snap) */}
          <ScrollView
            style={styles.summaryScrollView}
            contentContainerStyle={styles.summaryContent}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.summaryText}>
              {item.summary}
            </Text>
          </ScrollView>
        </View>

        {/* Floating Heart Animation on Double Tap */}
        <FloatingHeart visible={floatingVisible} triggerKey={floatingTriggerKey} />
      </Pressable>

      {/* Bottom Interaction Bar */}
      <InteractionBar
        snapId={item.snap_id}
        articleId={item.article_id}
        title={item.title}
        summary={item.summary}
        likes={isLiked ? dynamicLikes + 1 : dynamicLikes}
        comments={dynamicComments}
        shares={dynamicShares}
        bookmarks={isBookmarked ? dynamicBookmarks + 1 : dynamicBookmarks}
        isLiked={isLiked}
        isBookmarked={isBookmarked}
        onToggleLike={() => onToggleLike(item.article_id)}
        onToggleBookmark={() => onToggleBookmark(item.article_id)}
        onShare={() => onShare(item)}
        onOpenComments={onOpenComments ? () => onOpenComments(item) : undefined}
        onReadMore={() => onReadMore(item)}
      />
    </View>
  );
});

SnapCard.displayName = 'SnapCard';

const styles = StyleSheet.create({
  cardContainer: {
    width: '100%',
    backgroundColor: colors.background,
    justifyContent: 'space-between',
  },
  doubleTapArea: {
    flex: 1,
    position: 'relative',
  },
  imageContainer: {
    width: '100%',
    height: '40%',
    backgroundColor: colors.cardAlt,
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholderImage: {
    width: '100%',
    height: '100%',
    backgroundColor: colors.cardAlt,
    justifyContent: 'center',
    alignItems: 'center',
  },
  contentWrapper: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  sourceMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sourceText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.medium,
    color: colors.textSecondary,
    maxWidth: 130,
  },
  dotSeparator: {
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
    marginHorizontal: 4,
  },
  timeText: {
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
  },
  titleText: {
    fontSize: typography.fontSizes.lg,
    fontWeight: typography.fontWeights.bold,
    lineHeight: 24,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
    marginVertical: spacing.xs,
  },
  summaryScrollView: {
    flex: 1,
  },
  summaryContent: {
    paddingVertical: spacing.xs,
  },
  summaryText: {
    fontSize: typography.fontSizes.sm,
    lineHeight: 22,
    color: colors.textSecondary,
  },
});

export default SnapCard;
