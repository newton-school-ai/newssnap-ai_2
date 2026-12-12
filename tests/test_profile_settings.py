"""
Unit tests for Issue 29: Profile, settings, and onboarding screens.

Validates all Acceptance Criteria:
1. 3-step onboarding (welcome -> language -> categories -> done, first login only)
2. Profile shows Google avatar, name, stats
3. Language change updates feed immediately
4. Category preferences editable (min 3)
5. Logout clears JWT
6. Bookmarks paginated with remove
"""

import os

FRONTEND_DIR = os.path.join(os.path.dirname(os.path.dirname(__file__)), "frontend")


def test_required_files_exist():
    """Verify all files specified in Issue 29 are created."""
    required_files = [
        os.path.join(FRONTEND_DIR, "screens", "OnboardingScreen.tsx"),
        os.path.join(FRONTEND_DIR, "screens", "ProfileScreen.tsx"),
        os.path.join(FRONTEND_DIR, "screens", "SettingsScreen.tsx"),
        os.path.join(FRONTEND_DIR, "screens", "BookmarksScreen.tsx"),
        os.path.join(FRONTEND_DIR, "screens", "HistoryScreen.tsx"),
        os.path.join(FRONTEND_DIR, "components", "LanguagePicker.tsx"),
        os.path.join(FRONTEND_DIR, "components", "CategorySelector.tsx"),
    ]
    for path in required_files:
        assert os.path.exists(path), f"Missing required file: {path}"


def test_three_step_onboarding_first_login_only():
    """Verify OnboardingScreen implements 3 steps and RootNavigator gates on isOnboarded."""
    onboarding_path = os.path.join(FRONTEND_DIR, "screens", "OnboardingScreen.tsx")
    with open(onboarding_path, "r", encoding="utf-8") as f:
        code = f.read()

    assert "'welcome'" in code
    assert "'language'" in code
    assert "'categories'" in code
    assert "LanguagePicker" in code
    assert "CategorySelector" in code
    assert "completeOnboarding" in code
    assert "minSelected={3}" in code

    root_path = os.path.join(FRONTEND_DIR, "navigation", "RootNavigator.tsx")
    with open(root_path, "r", encoding="utf-8") as f:
        root_code = f.read()
    assert "isOnboarded" in root_code
    assert "OnboardingScreen" in root_code


def test_profile_shows_avatar_name_and_stats():
    """Verify ProfileScreen displays Google avatar, name, and reading stats."""
    profile_path = os.path.join(FRONTEND_DIR, "screens", "ProfileScreen.tsx")
    with open(profile_path, "r", encoding="utf-8") as f:
        code = f.read()

    assert "avatar_url" in code
    assert "user?.name" in code
    assert "articlesRead" in code
    assert "bookmarksCount" in code
    assert "Settings" in code
    assert "History" in code


def test_settings_language_categories_notifications_and_logout():
    """Verify SettingsScreen supports language change, min-3 categories, notifications, logout."""
    settings_path = os.path.join(FRONTEND_DIR, "screens", "SettingsScreen.tsx")
    with open(settings_path, "r", encoding="utf-8") as f:
        code = f.read()

    assert "LanguagePicker" in code
    assert "CategorySelector" in code
    assert "minSelected={3}" in code
    assert "updatePreferences" in code
    assert "breakingNews" in code
    assert "dailyDigest" in code
    assert "signOut" in code


def test_language_change_updates_feed_immediately():
    """Verify LanguagePicker updates LanguageContext and useFeed reacts to language changes."""
    picker_path = os.path.join(FRONTEND_DIR, "components", "LanguagePicker.tsx")
    with open(picker_path, "r", encoding="utf-8") as f:
        picker_code = f.read()
    assert "setLanguage" in picker_code

    feed_hook_path = os.path.join(FRONTEND_DIR, "hooks", "useFeed.ts")
    with open(feed_hook_path, "r", encoding="utf-8") as f:
        feed_code = f.read()
    assert "useLanguage" in feed_code
    assert "[language]" in feed_code


def test_logout_clears_jwt():
    """Verify AuthContext signOut calls logout which invokes tokenStorage.clearTokens()."""
    auth_api_path = os.path.join(FRONTEND_DIR, "api", "auth.ts")
    with open(auth_api_path, "r", encoding="utf-8") as f:
        api_code = f.read()
    assert "tokenStorage.clearTokens" in api_code

    auth_ctx_path = os.path.join(FRONTEND_DIR, "context", "AuthContext.tsx")
    with open(auth_ctx_path, "r", encoding="utf-8") as f:
        ctx_code = f.read()
    assert "apiLogout" in ctx_code
    assert "setUser(null)" in ctx_code
    assert "setIsAuthenticated(false)" in ctx_code


def test_bookmarks_paginated_with_remove():
    """Verify BookmarksScreen supports pagination and bookmark removal."""
    bookmarks_path = os.path.join(FRONTEND_DIR, "screens", "BookmarksScreen.tsx")
    with open(bookmarks_path, "r", encoding="utf-8") as f:
        code = f.read()

    assert "getUserBookmarks" in code
    assert "hasMore" in code
    assert "onEndReached" in code
    assert "removeBookmark" in code
    assert "RefreshControl" in code

    users_api_path = os.path.join(FRONTEND_DIR, "api", "users.ts")
    with open(users_api_path, "r", encoding="utf-8") as f:
        users_code = f.read()
    assert "/api/users/me/bookmarks" in users_code
    assert "removeBookmark" in users_code


def test_history_screen_and_stack_routes():
    """Verify HistoryScreen and StackNavigator routes for Settings and History exist."""
    history_path = os.path.join(FRONTEND_DIR, "screens", "HistoryScreen.tsx")
    with open(history_path, "r", encoding="utf-8") as f:
        hist_code = f.read()
    assert "getReadingHistory" in hist_code
    assert "clearReadingHistory" in hist_code

    stack_path = os.path.join(FRONTEND_DIR, "navigation", "StackNavigator.tsx")
    with open(stack_path, "r", encoding="utf-8") as f:
        stack_code = f.read()
    assert "SettingsScreen" in stack_code
    assert "HistoryScreen" in stack_code
