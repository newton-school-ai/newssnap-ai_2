/**
 * NewsSnap AI - Feed Screen (Issue 26 & Issue 28)
 * Full-screen vertical swipe news feed with infinite scroll, pull-to-refresh,
 * skeleton loading, snap view tracking, double-tap floating heart,
 * haptic feedback, and slide-up CommentSheet.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { useFeed } from '../hooks/useFeed';
import { useInteractions } from '../hooks/useInteractions';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import SwipeView from '../components/SwipeView';
import SkeletonLoader from '../components/SkeletonLoader';
import CommentSheet from '../components/CommentSheet';
import { FeedItem } from '../api/feed';
import { RootNavigationProp } from '../navigation/types';
import { colors, typography, spacing, borderRadius } from '../theme';

export const FeedScreen: React.FC = () => {
  const navigation = useNavigation<RootNavigationProp>();
  const { t } = useLanguage();
  const { user } = useAuth();

  const {
    items,
    isLoading,
    isRefreshing,
    isLoadingMore,
    error,
    likedArticles,
    bookmarkedArticles,
    refresh,
    loadMore,
    toggleLike,
    doubleTapLike,
    toggleBookmark,
    shareSnap,
    incrementCommentCount,
    onViewableSnapChanged,
  } = useFeed();

  const [activeCommentSnap, setActiveCommentSnap] = useState<FeedItem | null>(null);

  const {
    comments,
    commentCount,
    isLoadingComments,
    isSubmittingComment,
    commentError,
    loadComments,
    addComment,
    removeComment,
  } = useInteractions({
    articleId: activeCommentSnap?.article_id || '',
    initialComments: activeCommentSnap?.interaction_counts?.comments || 0,
  });

  const handleOpenComments = (item: FeedItem) => {
    setActiveCommentSnap(item);
  };

  const handleCloseComments = () => {
    setActiveCommentSnap(null);
  };

  const handleSubmitComment = async (content: string) => {
    const created = await addComment(content, user?.name || 'You');
    if (created && activeCommentSnap) {
      incrementCommentCount(activeCommentSnap.article_id, 1);
    }
    return created;
  };

  const handleDeleteComment = async (commentId: string) => {
    await removeComment(commentId);
    if (activeCommentSnap) {
      incrementCommentCount(activeCommentSnap.article_id, -1);
    }
  };

  const handleReadMore = (item: FeedItem) => {
    navigation.navigate('ArticleDetail', {
      articleId: item.article_id,
      title: item.title,
      category: item.category,
      summary: item.summary,
    });
  };

  if (isLoading && items.length === 0) {
    return <SkeletonLoader />;
  }

  if (error && items.length === 0) {
    return (
      <View style={styles.centerContainer}>
        <Ionicons name="cloud-offline-outline" size={32} color={colors.textMuted} />
        <Text style={styles.errorTitle}>Could not load feed</Text>
        <Text style={styles.errorSubtitle}>{error}</Text>
        <TouchableOpacity style={styles.retryButton} onPress={refresh} activeOpacity={0.8}>
          <Text style={styles.retryText}>Try again</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const renderEmptyComponent = () => (
    <View style={styles.centerContainer}>
      <Ionicons name="newspaper-outline" size={32} color={colors.textMuted} />
      <Text style={styles.emptyTitle}>No stories in this edition</Text>
      <Text style={styles.emptySubtitle}>Pull down to refresh</Text>
      <TouchableOpacity style={styles.retryButton} onPress={refresh} activeOpacity={0.8}>
        <Text style={styles.retryText}>{t('refresh', 'Refresh')}</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      <SwipeView
        items={items}
        onViewableSnapChanged={onViewableSnapChanged}
        onRefresh={refresh}
        isRefreshing={isRefreshing}
        onEndReached={loadMore}
        isLoadingMore={isLoadingMore}
        likedArticles={likedArticles}
        bookmarkedArticles={bookmarkedArticles}
        onToggleLike={toggleLike}
        onDoubleTapLike={doubleTapLike}
        onToggleBookmark={toggleBookmark}
        onShare={shareSnap}
        onOpenComments={handleOpenComments}
        onReadMore={handleReadMore}
        ListEmptyComponent={renderEmptyComponent()}
      />

      <CommentSheet
        visible={Boolean(activeCommentSnap)}
        articleId={activeCommentSnap?.article_id || ''}
        articleTitle={activeCommentSnap?.title}
        comments={comments}
        totalCount={
          activeCommentSnap?.interaction_counts?.comments ?? commentCount
        }
        currentUserId={user?.id}
        isLoading={isLoadingComments}
        isSubmitting={isSubmittingComment}
        error={commentError}
        onClose={handleCloseComments}
        onLoadComments={loadComments}
        onSubmitComment={handleSubmitComment}
        onDeleteComment={handleDeleteComment}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    backgroundColor: colors.background,
  },
  errorTitle: {
    fontSize: typography.fontSizes.md,
    fontWeight: typography.fontWeights.medium,
    color: colors.textPrimary,
    marginTop: spacing.base,
    marginBottom: spacing.xs,
  },
  errorSubtitle: {
    fontSize: typography.fontSizes.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  emptyTitle: {
    fontSize: typography.fontSizes.md,
    fontWeight: typography.fontWeights.medium,
    color: colors.textPrimary,
    marginTop: spacing.base,
    marginBottom: spacing.xs,
  },
  emptySubtitle: {
    fontSize: typography.fontSizes.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.lg,
  },
  retryButton: {
    backgroundColor: colors.primary,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: borderRadius.base,
  },
  retryText: {
    color: colors.textInverse,
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.medium,
  },
});

export default FeedScreen;
