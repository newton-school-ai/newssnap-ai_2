/**
 * NewsSnap AI - Interaction Bar Component (Issue 26 & Issue 28)
 * Quiet paper chrome with uniform 18px icons, tabular counts,
 * animated social actions, and a concise Full Story action.
 */

import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import LikeButton from './LikeButton';
import BookmarkButton from './BookmarkButton';
import ShareButton from './ShareButton';
import { formatInteractionCount as formatCount } from '../hooks/useInteractions';
import { colors, typography, spacing, borderRadius } from '../theme';

export interface InteractionBarProps {
  snapId: string;
  articleId: string;
  title?: string;
  summary?: string;
  likes: number;
  comments: number;
  shares: number;
  bookmarks: number;
  isLiked: boolean;
  isBookmarked: boolean;
  onToggleLike: () => void;
  onToggleBookmark: () => void;
  onShare: () => void;
  onOpenComments?: () => void;
  onReadMore?: () => void;
}

export const InteractionBar: React.FC<InteractionBarProps> = ({
  articleId,
  title,
  summary,
  likes,
  comments,
  shares,
  bookmarks,
  isLiked,
  isBookmarked,
  onToggleLike,
  onToggleBookmark,
  onShare,
  onOpenComments,
  onReadMore,
}) => {
  return (
    <View style={styles.container}>
      <View style={styles.socialGroup}>
        <LikeButton
          isLiked={isLiked}
          count={likes}
          onPress={onToggleLike}
        />

        <TouchableOpacity
          style={styles.actionButton}
          onPress={onOpenComments}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Open comments"
        >
          <View style={styles.iconBox}>
            <Ionicons name="chatbubble-outline" size={18} color={colors.textSecondary} />
          </View>
          <Text style={styles.countText}>{formatCount(comments)}</Text>
        </TouchableOpacity>

        <BookmarkButton
          isBookmarked={isBookmarked}
          count={bookmarks}
          onPress={onToggleBookmark}
        />

        <ShareButton
          articleId={articleId}
          title={title}
          summary={summary}
          count={shares}
          onPress={onShare}
        />
      </View>

      {onReadMore && (
        <TouchableOpacity
          style={styles.readMoreButton}
          onPress={onReadMore}
          activeOpacity={0.8}
          accessibilityLabel="Read full story"
        >
          <Text style={styles.readMoreText}>Full story</Text>
          <Ionicons name="chevron-forward" size={14} color={colors.textPrimary} />
        </TouchableOpacity>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  socialGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  actionButton: {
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
  readMoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardAlt,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: borderRadius.base,
    borderWidth: 1,
    borderColor: colors.divider,
    gap: spacing.xs,
  },
  readMoreText: {
    fontSize: typography.fontSizes.xs,
    color: colors.textPrimary,
    fontWeight: typography.fontWeights.medium,
  },
});

export default InteractionBar;
