"""
Unit tests for Issue 28: Social features UI with like animation and comment sheet.

Validates all Acceptance Criteria:
1. Like toggle with heart fill animation (LikeButton Animated.spring / fill animation)
2. Double-tap snap triggers floating heart (SnapCard double-tap detection + FloatingHeart)
3. Comment sheet slides up with list + input (CommentSheet Modal + slide animation + FlatList + TextInput)
4. Share opens native share sheet (ShareButton / Share.share + trackShare)
5. Bookmark toggles with animation (BookmarkButton Animated scale/translateY bounce)
6. Haptic feedback on like and bookmark (expo-haptics / triggerHaptic)
"""

import json
import os

FRONTEND_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "frontend")


def test_required_files_exist():
    """Verify all files specified in Issue 28 are created."""
    required_files = [
        os.path.join(FRONTEND_DIR, "components", "LikeButton.tsx"),
        os.path.join(FRONTEND_DIR, "components", "CommentSheet.tsx"),
        os.path.join(FRONTEND_DIR, "components", "ShareButton.tsx"),
        os.path.join(FRONTEND_DIR, "components", "BookmarkButton.tsx"),
        os.path.join(FRONTEND_DIR, "api", "interactions.ts"),
        os.path.join(FRONTEND_DIR, "hooks", "useInteractions.ts"),
    ]
    for path in required_files:
        assert os.path.exists(path), f"Missing required file: {path}"


def test_expo_haptics_dependency():
    """Verify expo-haptics is included in frontend/package.json."""
    pkg_path = os.path.join(FRONTEND_DIR, "package.json")
    with open(pkg_path, "r", encoding="utf-8") as f:
        pkg = json.load(f)

    deps = pkg.get("dependencies", {})
    assert "expo-haptics" in deps


def test_like_button_and_floating_heart_animation():
    """Verify LikeButton has heart fill animation, haptics, and FloatingHeart."""
    like_path = os.path.join(FRONTEND_DIR, "components", "LikeButton.tsx")
    with open(like_path, "r", encoding="utf-8") as f:
        code = f.read()

    assert "Animated.spring" in code
    assert "Animated.timing" in code
    assert "fillAnim" in code
    assert "scaleAnim" in code
    assert "heart-outline" in code
    assert 'name="heart"' in code
    assert "FloatingHeart" in code
    assert "triggerHaptic" in code


def test_double_tap_snap_triggers_floating_heart():
    """Verify SnapCard detects double-tap and triggers FloatingHeart + like."""
    card_path = os.path.join(FRONTEND_DIR, "components", "SnapCard.tsx")
    with open(card_path, "r", encoding="utf-8") as f:
        code = f.read()

    assert "DOUBLE_TAP_DELAY_MS" in code
    assert "lastTapRef" in code
    assert "FloatingHeart" in code
    assert "onDoubleTapLike" in code
    assert "triggerHaptic" in code


def test_comment_sheet_slides_up_with_list_and_input():
    """Verify CommentSheet uses slide animation, FlatList, TextInput, and submit."""
    sheet_path = os.path.join(FRONTEND_DIR, "components", "CommentSheet.tsx")
    with open(sheet_path, "r", encoding="utf-8") as f:
        code = f.read()

    assert "Modal" in code
    assert "slideAnim" in code
    assert "Animated.spring" in code
    assert "FlatList" in code
    assert "TextInput" in code
    assert "onSubmitComment" in code
    assert "onDeleteComment" in code
    assert "onLoadComments" in code


def test_share_button_native_share_sheet():
    """Verify ShareButton invokes React Native Share.share and tracks share events."""
    share_path = os.path.join(FRONTEND_DIR, "components", "ShareButton.tsx")
    with open(share_path, "r", encoding="utf-8") as f:
        code = f.read()

    assert "Share.share" in code
    assert "trackShare" in code
    assert "triggerHaptic" in code


def test_bookmark_button_animation_and_haptics():
    """Verify BookmarkButton has bounce animation and triggers haptic feedback."""
    bm_path = os.path.join(FRONTEND_DIR, "components", "BookmarkButton.tsx")
    with open(bm_path, "r", encoding="utf-8") as f:
        code = f.read()

    assert "Animated.spring" in code
    assert "scaleAnim" in code
    assert "translateYAnim" in code
    assert "bookmark-outline" in code
    assert "triggerHaptic" in code


def test_interactions_api_and_hook():
    """Verify interactions.ts and useInteractions.ts expose all endpoints & haptics."""
    api_path = os.path.join(FRONTEND_DIR, "api", "interactions.ts")
    with open(api_path, "r", encoding="utf-8") as f:
        api_code = f.read()

    assert "expo-haptics" in api_code
    assert "/like" in api_code
    assert "/bookmark" in api_code
    assert "/share" in api_code
    assert "/read" in api_code
    assert "/interactions" in api_code
    assert "/comments" in api_code

    hook_path = os.path.join(FRONTEND_DIR, "hooks", "useInteractions.ts")
    with open(hook_path, "r", encoding="utf-8") as f:
        hook_code = f.read()

    assert "toggleLike" in hook_code
    assert "triggerDoubleTapLike" in hook_code
    assert "toggleBookmark" in hook_code
    assert "shareArticle" in hook_code
    assert "loadComments" in hook_code
    assert "addComment" in hook_code
    assert "removeComment" in hook_code
    assert "Share.share" in hook_code


def test_feed_screen_and_interaction_bar_integration():
    """Verify FeedScreen & InteractionBar integrate CommentSheet, LikeButton, BookmarkButton, ShareButton."""
    bar_path = os.path.join(FRONTEND_DIR, "components", "InteractionBar.tsx")
    with open(bar_path, "r", encoding="utf-8") as f:
        bar_code = f.read()

    assert "LikeButton" in bar_code
    assert "BookmarkButton" in bar_code
    assert "ShareButton" in bar_code
    assert "onOpenComments" in bar_code

    feed_path = os.path.join(FRONTEND_DIR, "screens", "FeedScreen.tsx")
    with open(feed_path, "r", encoding="utf-8") as f:
        feed_code = f.read()

    assert "CommentSheet" in feed_code
    assert "useInteractions" in feed_code
    assert "doubleTapLike" in feed_code
    assert "handleOpenComments" in feed_code
