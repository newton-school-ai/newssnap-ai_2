/**
 * NewsSnap AI - Reading History Screen (Issue 29)
 * Displays recently read stories with read timestamps and duration.
 */

import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';

import {
  HistoryEntry,
  getReadingHistory,
  clearReadingHistory,
} from '../api/users';
import CategoryBadge from '../components/CategoryBadge';
import { RootNavigationProp } from '../navigation/types';
import { colors, typography, spacing, borderRadius } from '../theme';

const formatReadDate = (isoString: string): string => {
  try {
    const diffMs = Date.now() - new Date(isoString).getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHrs = Math.floor(diffMin / 60);
    if (diffHrs < 24) return `${diffHrs}h ago`;
    return `${Math.floor(diffHrs / 24)}d ago`;
  } catch {
    return 'Recently';
  }
};

export const HistoryScreen: React.FC = () => {
  const navigation = useNavigation<RootNavigationProp>();
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadHistory = useCallback(async () => {
    const entries = await getReadingHistory();
    setHistory(entries);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadHistory();
    }, [loadHistory])
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await loadHistory();
    } finally {
      setRefreshing(false);
    }
  };

  const handleClear = async () => {
    await clearReadingHistory();
    setHistory([]);
  };

  const renderItem = ({ item }: { item: HistoryEntry }) => (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.8}
      onPress={() =>
        navigation.navigate('ArticleDetail', {
          articleId: item.article_id,
          title: item.title,
          category: item.category,
          summary: item.summary,
        })
      }
    >
      <View style={styles.headerRow}>
        <CategoryBadge category={item.category} />
        <Text style={styles.metaText}>{formatReadDate(item.read_at)}</Text>
      </View>

      <Text style={styles.title}>{item.title}</Text>

      <View style={styles.footerRow}>
        <Text style={styles.source}>{item.source}</Text>
        {item.time_spent_seconds ? (
          <Text style={styles.metaText}>{item.time_spent_seconds}s read</Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      {history.length > 0 && (
        <View style={styles.toolbar}>
          <Text style={styles.countText}>
            {history.length} {history.length === 1 ? 'story' : 'stories'}
          </Text>
          <TouchableOpacity onPress={handleClear} activeOpacity={0.75}>
            <Text style={styles.clearText}>Clear history</Text>
          </TouchableOpacity>
        </View>
      )}

      <FlatList
        data={history}
        keyExtractor={(item) => `${item.article_id}-${item.read_at}`}
        renderItem={renderItem}
        contentContainerStyle={
          history.length === 0 ? styles.emptyListContent : styles.listContent
        }
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="time-outline" size={32} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No reading history yet</Text>
            <Text style={styles.emptySubtitle}>
              Stories you read in your feed appear here automatically
            </Text>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  countText: {
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  clearText: {
    fontSize: typography.fontSizes.xs,
    color: colors.accent,
    fontWeight: typography.fontWeights.medium,
  },
  listContent: {
    padding: spacing.base,
    gap: spacing.md,
  },
  emptyListContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: borderRadius.md,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  metaText: {
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  title: {
    fontSize: typography.fontSizes.base,
    fontWeight: typography.fontWeights.medium,
    color: colors.textPrimary,
    lineHeight: 22,
    marginBottom: spacing.sm,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  source: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  emptyTitle: {
    fontSize: typography.fontSizes.md,
    fontWeight: typography.fontWeights.medium,
    color: colors.textPrimary,
    marginTop: spacing.base,
  },
  emptySubtitle: {
    fontSize: typography.fontSizes.sm,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.xs,
    lineHeight: 20,
  },
});

export default HistoryScreen;
