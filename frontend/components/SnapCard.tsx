/**
 * NewsSnap AI - SnapCard Component (Issue 26 & Issue 28)
 * Editorial newsprint briefing card with clean photography, category dot tag,
 * source/time metadata, concise summary, double-tap floating heart, and social bar.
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
      <Pressable
        style={styles.doubleTapArea}
        onPress={handleCardPress}
        accessibilityHint="Double tap to like story"
      >
        {/* Clean Editorial Photography */}
        <View style={styles.imageContainer}>
          {item.image_url ? (
            <Image
              source={{ uri: item.image_url }}
              style={styles.image}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.placeholderImage}>
              <Ionicons name="newspaper-outline" size={32} color={colors.textMuted} />
            </View>
          )}
        </View>

        {/* Newsprint Reading Sheet */}
        <View style={styles.contentWrapper}>
          <View style={styles.metaRow}>
            <CategoryBadge category={item.category} size="sm" />
            <View style={styles.sourceMeta}>
              <Text style={styles.sourceText} numberOfLines={1}>
                {item.source}
              </Text>
              <Text style={styles.dotSeparator}>·</Text>
              <Text style={styles.timeText}>{item.time_ago}</Text>
            </View>
          </View>

          <Text style={styles.titleText} numberOfLines={3}>
            {item.title}
          </Text>

          <View style={styles.divider} />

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

        <FloatingHeart visible={floatingVisible} triggerKey={floatingTriggerKey} />
      </Pressable>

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
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  contentWrapper: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.base,
    paddingBottom: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sourceMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sourceText: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.medium,
    color: colors.textSecondary,
    maxWidth: 140,
  },
  dotSeparator: {
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
    marginHorizontal: spacing.xs,
  },
  timeText: {
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  titleText: {
    fontSize: typography.fontSizes.lg,
    fontWeight: typography.fontWeights.semiBold,
    lineHeight: 28,
    color: colors.textPrimary,
    marginBottom: spacing.md,
  },
  divider: {
    height: 1,
    backgroundColor: colors.divider,
    marginBottom: spacing.md,
  },
  summaryScrollView: {
    flex: 1,
  },
  summaryContent: {
    paddingBottom: spacing.sm,
  },
  summaryText: {
    fontSize: typography.fontSizes.base,
    lineHeight: 24,
    color: colors.textSecondary,
  },
});

export default SnapCard;
