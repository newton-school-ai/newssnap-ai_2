/**
 * NewsSnap AI - CommentSheet Component (Issue 28)
 * Slide-up modal bottom sheet displaying article comments list,
 * delete option for own comments, and live comment submission input.
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Easing,
  ActivityIndicator,
  TouchableWithoutFeedback,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { CommentItem, triggerHaptic } from '../api/interactions';
import { validateCommentText } from '../hooks/useInteractions';
import { colors, typography, spacing, borderRadius } from '../theme';

export interface CommentSheetProps {
  visible: boolean;
  articleId: string;
  articleTitle?: string;
  comments: CommentItem[];
  totalCount: number;
  currentUserId?: string;
  isLoading: boolean;
  isSubmitting: boolean;
  error?: string | null;
  onClose: () => void;
  onLoadComments: () => void;
  onSubmitComment: (content: string) => Promise<CommentItem | null>;
  onDeleteComment?: (commentId: string) => Promise<void>;
}

const formatCommentTimestamp = (isoDate: string | null): string => {
  if (!isoDate) return 'Just now';
  try {
    const diffMs = Date.now() - new Date(isoDate).getTime();
    const diffMin = Math.floor(diffMs / 60000);
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  } catch {
    return 'Just now';
  }
};

export const CommentSheet: React.FC<CommentSheetProps> = ({
  visible,
  articleId,
  articleTitle,
  comments,
  totalCount,
  currentUserId,
  isLoading,
  isSubmitting,
  error,
  onClose,
  onLoadComments,
  onSubmitComment,
  onDeleteComment,
}) => {
  const [inputText, setInputText] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const slideAnim = useRef(new Animated.Value(360)).current;

  useEffect(() => {
    if (visible) {
      slideAnim.setValue(360);
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 9,
        tension: 75,
        useNativeDriver: true,
      }).start();
      onLoadComments();
    } else {
      setInputText('');
      setLocalError(null);
    }
  }, [visible, articleId]);

  const handleSend = async () => {
    const check = validateCommentText(inputText);
    if (!check.valid) {
      setLocalError(check.error || 'Enter a comment');
      return;
    }
    setLocalError(null);
    const created = await onSubmitComment(inputText.trim());
    if (created) {
      setInputText('');
      triggerHaptic('success');
    }
  };

  const renderComment = ({ item }: { item: CommentItem }) => {
    const isOwner =
      item.user_id === 'local-user' ||
      (Boolean(currentUserId) && item.user_id === currentUserId);
    const initial = (item.user_name || 'A').charAt(0).toUpperCase();

    return (
      <View style={styles.commentRow}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initial}</Text>
        </View>

        <View style={styles.commentBody}>
          <View style={styles.commentMetaRow}>
            <Text style={styles.authorName}>{item.user_name || 'Reader'}</Text>
            <Text style={styles.timestamp}>{formatCommentTimestamp(item.created_at)}</Text>
          </View>
          <Text style={styles.commentText}>{item.content || item.text}</Text>
        </View>

        {isOwner && onDeleteComment && (
          <TouchableOpacity
            style={styles.deleteBtn}
            onPress={() => onDeleteComment(item.id)}
            accessibilityLabel="Delete comment"
          >
            <Ionicons name="trash-outline" size={16} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const displayError = localError || error;
  const canSubmit = inputText.trim().length > 0 && !isSubmitting;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TouchableWithoutFeedback onPress={onClose}>
          <View style={styles.backdrop} />
        </TouchableWithoutFeedback>

        <Animated.View
          style={[styles.sheetContainer, { transform: [{ translateY: slideAnim }] }]}
        >
          <View style={styles.handleWrapper}>
            <View style={styles.handlePill} />
          </View>

          <View style={styles.header}>
            <View style={styles.headerTitleGroup}>
              <Text style={styles.headerTitle}>Discussion</Text>
              <Text style={styles.countMeta}>{totalCount}</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeButton}
              accessibilityLabel="Close comments sheet"
            >
              <Ionicons name="close" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          {articleTitle ? (
            <Text style={styles.articleSubtitle} numberOfLines={1}>
              {articleTitle}
            </Text>
          ) : null}

          {displayError ? (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle-outline" size={16} color={colors.error} />
              <Text style={styles.errorText}>{displayError}</Text>
            </View>
          ) : null}

          {isLoading && comments.length === 0 ? (
            <View style={styles.centerState}>
              <ActivityIndicator size="small" color={colors.textSecondary} />
              <Text style={styles.stateText}>Loading comments</Text>
            </View>
          ) : (
            <FlatList
              data={comments}
              keyExtractor={(item) => item.id}
              renderItem={renderComment}
              contentContainerStyle={
                comments.length === 0 ? styles.emptyListContent : styles.listContent
              }
              showsVerticalScrollIndicator={false}
              ListEmptyComponent={
                <View style={styles.centerState}>
                  <Ionicons name="chatbubbles-outline" size={32} color={colors.textMuted} />
                  <Text style={styles.emptyTitle}>No comments yet</Text>
                  <Text style={styles.stateText}>Start the conversation below</Text>
                </View>
              }
            />
          )}

          <View style={styles.inputContainer}>
            <TextInput
              style={styles.textInput}
              value={inputText}
              onChangeText={(val) => {
                setInputText(val);
                if (localError) setLocalError(null);
              }}
              placeholder="Write a comment"
              placeholderTextColor={colors.textMuted}
              multiline
              maxLength={1000}
              editable={!isSubmitting}
              returnKeyType="send"
              onSubmitEditing={handleSend}
            />
            <TouchableOpacity
              style={[styles.sendButton, !canSubmit && styles.sendButtonDisabled]}
              onPress={handleSend}
              disabled={!canSubmit}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Post comment"
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color={colors.textInverse} />
              ) : (
                <Ionicons name="arrow-up" size={18} color={colors.textInverse} />
              )}
            </TouchableOpacity>
          </View>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(24, 22, 19, 0.45)',
  },
  sheetContainer: {
    backgroundColor: colors.background,
    borderTopLeftRadius: borderRadius.xl,
    borderTopRightRadius: borderRadius.xl,
    maxHeight: '78%',
    minHeight: '52%',
    paddingBottom: Platform.OS === 'ios' ? spacing.lg : spacing.sm,
    borderTopWidth: 1,
    borderColor: colors.divider,
  },
  handleWrapper: {
    alignItems: 'center',
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
  },
  handlePill: {
    width: 36,
    height: 4,
    borderRadius: borderRadius.xs,
    backgroundColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  headerTitleGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  headerTitle: {
    fontSize: typography.fontSizes.md,
    fontWeight: typography.fontWeights.semiBold,
    color: colors.textPrimary,
  },
  countMeta: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.regular,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  closeButton: {
    padding: spacing.xs,
  },
  articleSubtitle: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: spacing.sm,
  },
  errorText: {
    fontSize: typography.fontSizes.xs,
    color: colors.error,
    flex: 1,
  },
  listContent: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.base,
  },
  emptyListContent: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  centerState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
  },
  emptyTitle: {
    fontSize: typography.fontSizes.sm,
    fontWeight: typography.fontWeights.medium,
    color: colors.textPrimary,
    marginTop: spacing.sm,
  },
  stateText: {
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
    marginTop: spacing.xs,
  },
  commentRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: spacing.base,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: borderRadius.base,
    backgroundColor: colors.cardAlt,
    borderWidth: 1,
    borderColor: colors.divider,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    color: colors.textPrimary,
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.semiBold,
  },
  commentBody: {
    flex: 1,
    backgroundColor: colors.card,
    padding: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  commentMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  authorName: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.medium,
    color: colors.textPrimary,
  },
  timestamp: {
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  commentText: {
    fontSize: typography.fontSizes.sm,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  deleteBtn: {
    padding: spacing.xs,
    marginLeft: spacing.xs,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    backgroundColor: colors.background,
    gap: spacing.sm,
  },
  textInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: borderRadius.base,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    fontSize: typography.fontSizes.sm,
    color: colors.textPrimary,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.base,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    backgroundColor: colors.cardAlt,
    opacity: 0.6,
  },
});

export default CommentSheet;
