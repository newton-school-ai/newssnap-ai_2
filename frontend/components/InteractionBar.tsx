/**
 * NewsSnap AI - Interaction Bar Component (Issue 26 & Issue 28)
 * Anchored action bar featuring animated LikeButton, Comment trigger,
 * animated BookmarkButton, native ShareButton, and Read Full Story button.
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
      {/* Animated Like Button with Heart Fill & Haptics */}
      <LikeButton
        isLiked={isLiked}
        count={likes}
        onPress={onToggleLike}
      />

      {/* Comment Sheet Trigger Button */}
      <TouchableOpacity
        style={styles.actionButton}
        onPress={onOpenComments}
        activeOpacity={0.75}
        accessibilityRole="button"
        accessibilityLabel="Open comments"
      >
        <Ionicons name="chatbubble-outline" size={22} color={colors.textSecondary} />
        <Text style={styles.countText}>{formatCount(comments)}</Text>
      </TouchableOpacity>

      {/* Animated Bookmark Button with Haptics */}
      <BookmarkButton
        isBookmarked={isBookmarked}
        count={bookmarks}
        onPress={onToggleBookmark}
      />

      {/* Native Share Button */}
      <ShareButton
        articleId={articleId}
        title={title}
        summary={summary}
        count={shares}
        onPress={onShare}
      />

      {/* Read More Button */}
      {onReadMore && (
        <TouchableOpacity
          style={styles.readMoreButton}
          onPress={onReadMore}
          activeOpacity={0.8}
          accessibilityLabel="Read full article"
        >
          <Text style={styles.readMoreText}>Full Story</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.primary} />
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
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  actionButton: {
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
  readMoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.cardAlt,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: borderRadius.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  readMoreText: {
    fontSize: typography.fontSizes.xs,
    color: colors.primary,
    fontWeight: typography.fontWeights.semiBold,
    marginRight: 2,
  },
});

export default InteractionBar;
