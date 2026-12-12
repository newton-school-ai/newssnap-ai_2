/**
 * NewsSnap AI - Unit Tests for Social Features UI & Interactions (Issue 28)
 */

import {
  formatInteractionCount,
  validateCommentText,
} from '../hooks/useInteractions';
import { CommentItem } from '../api/interactions';

describe('Social Features & Interactions Helpers', () => {
  test('formatInteractionCount formats numbers cleanly', () => {
    expect(formatInteractionCount(0)).toBe('0');
    expect(formatInteractionCount(-5)).toBe('0');
    expect(formatInteractionCount(42)).toBe('42');
    expect(formatInteractionCount(999)).toBe('999');
    expect(formatInteractionCount(1250)).toBe('1.3k');
    expect(formatInteractionCount(15400)).toBe('15.4k');
    expect(formatInteractionCount(1500000)).toBe('1.5M');
  });

  test('validateCommentText rejects empty or oversized comments', () => {
    expect(validateCommentText('')).toEqual({
      valid: false,
      error: 'Comment cannot be empty',
    });
    expect(validateCommentText('   \n  ')).toEqual({
      valid: false,
      error: 'Comment cannot be empty',
    });

    const longText = 'a'.repeat(1001);
    expect(validateCommentText(longText)).toEqual({
      valid: false,
      error: 'Comment cannot exceed 1000 characters',
    });

    expect(validateCommentText('Great reporting by NewsSnap!')).toEqual({
      valid: true,
    });
  });

  test('CommentItem structure supports API schema fields', () => {
    const comment: CommentItem = {
      id: 'cmt-1',
      article_id: 'art-1',
      user_id: 'usr-1',
      user_name: 'Yash',
      content: 'Very informative summary!',
      created_at: '2026-12-01T10:00:00Z',
    };

    expect(comment.id).toBe('cmt-1');
    expect(comment.user_name).toBe('Yash');
    expect(comment.content).toBe('Very informative summary!');
  });
});

