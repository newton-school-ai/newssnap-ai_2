/**
 * NewsSnap AI - Article Detail Screen
 * Shows full article summary, category tag, and live interactive social actions.
 */

import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { RouteProp, useRoute } from '@react-navigation/native';

import { RootStackParamList } from '../navigation/types';
import { useTheme } from '../context/ThemeContext';
import { useInteractions } from '../hooks/useInteractions';
import CategoryBadge from '../components/CategoryBadge';
import LikeButton from '../components/LikeButton';
import BookmarkButton from '../components/BookmarkButton';
import ShareButton from '../components/ShareButton';

type ArticleDetailRouteProp = RouteProp<RootStackParamList, 'ArticleDetail'>;

export const ArticleDetailScreen: React.FC = () => {
  const { colors, spacing, typography, borderRadius } = useTheme();
  const route = useRoute<ArticleDetailRouteProp>();

  const { articleId, title, category, summary } = route.params;

  const {
    isLiked,
    isBookmarked,
    likeCount,
    bookmarkCount,
    shareCount,
    toggleLike,
    toggleBookmark,
    shareArticle,
  } = useInteractions({ articleId });

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[styles.contentContainer, { padding: spacing.lg }]}
        showsVerticalScrollIndicator={false}
      >
        {category ? (
          <View style={styles.badgeWrapper}>
            <CategoryBadge category={category} size="md" />
          </View>
        ) : null}

        <Text style={[styles.title, { color: colors.textPrimary, fontWeight: typography.fontWeights.semiBold }]}>
          {title}
        </Text>

        <View style={[styles.divider, { backgroundColor: colors.divider }]} />

        <Text style={[styles.summary, { color: colors.textSecondary }]}>
          {summary || 'Detailed summary not available for this edition'}
        </Text>

        {/* Editorial Action Bar */}
        <View
          style={[
            styles.actionBar,
            {
              borderColor: colors.divider,
              backgroundColor: colors.card,
              borderRadius: borderRadius.md,
            },
          ]}
        >
          <LikeButton isLiked={isLiked} count={likeCount} onPress={toggleLike} />
          <BookmarkButton isBookmarked={isBookmarked} count={bookmarkCount} onPress={toggleBookmark} />
          <ShareButton
            articleId={articleId}
            title={title}
            summary={summary}
            count={shareCount}
            onPress={() => shareArticle(title, summary)}
          />
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  contentContainer: {
    paddingBottom: 40,
  },
  badgeWrapper: {
    marginBottom: 12,
  },
  title: {
    fontSize: 22,
    lineHeight: 30,
    marginBottom: 16,
  },
  divider: {
    height: 1,
    marginBottom: 20,
  },
  summary: {
    fontSize: 16,
    lineHeight: 26,
    marginBottom: 24,
  },
  actionBar: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    paddingVertical: 12,
    borderWidth: 1,
  },
});

export default ArticleDetailScreen;
