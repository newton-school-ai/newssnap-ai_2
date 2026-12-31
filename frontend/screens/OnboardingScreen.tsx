/**
 * NewsSnap AI - 3-Step Onboarding Screen (Issue 29)
 * Displayed on first login only:
 * Step 1: Welcome
 * Step 2: Preferred news language (LanguagePicker)
 * Step 3: Topic selection with minimum 3 categories (CategorySelector) -> Done
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import LanguagePicker from '../components/LanguagePicker';
import CategorySelector from '../components/CategorySelector';
import Button from '../components/Button';
import { colors, typography, spacing, borderRadius } from '../theme';

export type OnboardingStep = 'welcome' | 'language' | 'categories';

const STEPS: OnboardingStep[] = ['welcome', 'language', 'categories'];

export const OnboardingScreen: React.FC = () => {
  const { completeOnboarding, isLoading } = useAuth();
  const { language, setLanguage, t } = useLanguage();

  const [stepIndex, setStepIndex] = useState<number>(0);
  const [selectedLanguage, setSelectedLanguage] = useState<string>(language || 'en');
  const [selectedCategories, setSelectedCategories] = useState<string[]>([
    'technology',
    'national',
    'business',
  ]);
  const [submitting, setSubmitting] = useState(false);

  const currentStep = STEPS[stepIndex];

  const handleLanguageSelect = async (code: string) => {
    setSelectedLanguage(code);
    await setLanguage(code);
  };

  const handleNext = () => {
    if (stepIndex < STEPS.length - 1) {
      setStepIndex(stepIndex + 1);
    }
  };

  const handleBack = () => {
    if (stepIndex > 0) {
      setStepIndex(stepIndex - 1);
    }
  };

  const handleFinish = async () => {
    if (selectedCategories.length < 3) {
      Alert.alert(
        'Select topics',
        'Choose at least 3 topics so we can tailor your first edition'
      );
      return;
    }

    setSubmitting(true);
    try {
      await completeOnboarding({
        primary_language: selectedLanguage,
        categories: selectedCategories,
      });
    } catch {
      Alert.alert('Could not save preferences', 'Please try again');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Step Progress Header */}
      <View style={styles.progressHeader}>
        <View style={styles.progressTopRow}>
          {stepIndex > 0 ? (
            <TouchableOpacity
              onPress={handleBack}
              style={styles.backBtn}
              accessibilityLabel="Previous step"
            >
              <Ionicons name="chevron-back" size={18} color={colors.textPrimary} />
              <Text style={styles.backText}>Back</Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.backPlaceholder} />
          )}

          <Text style={styles.stepIndicator}>
            Step {stepIndex + 1} of {STEPS.length}
          </Text>
        </View>

        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${((stepIndex + 1) / STEPS.length) * 100}%` },
            ]}
          />
        </View>
      </View>

      {/* Step Content */}
      <View style={styles.body}>
        {currentStep === 'welcome' && (
          <View style={styles.welcomeContainer}>
            <View style={styles.editionRow}>
              <View style={styles.accentDot} />
              <Text style={styles.editionText}>First edition setup</Text>
            </View>
            <Text style={styles.title}>
              {t('onboardingTitle', 'Your morning briefing, distilled')}
            </Text>
            <Text style={styles.subtitle}>
              Read verified sixty-word news cards in your preferred language, tuned around the topics you follow
            </Text>

            <View style={styles.overviewCard}>
              <View style={styles.overviewRow}>
                <View style={styles.iconBox}>
                  <Ionicons name="language-outline" size={18} color={colors.textSecondary} />
                </View>
                <Text style={styles.overviewText}>Pick a primary language for your feed</Text>
              </View>
              <View style={styles.hairline} />
              <View style={styles.overviewRow}>
                <View style={styles.iconBox}>
                  <Ionicons name="albums-outline" size={18} color={colors.textSecondary} />
                </View>
                <Text style={styles.overviewText}>Choose at least three news topics</Text>
              </View>
              <View style={styles.hairline} />
              <View style={styles.overviewRow}>
                <View style={styles.iconBox}>
                  <Ionicons name="swap-vertical-outline" size={18} color={colors.textSecondary} />
                </View>
                <Text style={styles.overviewText}>Swipe vertically through daily stories</Text>
              </View>
            </View>
          </View>
        )}

        {currentStep === 'language' && (
          <View style={styles.stepContainer}>
            <Text style={styles.title}>Reading language</Text>
            <Text style={styles.subtitle}>
              Stories and interface labels update immediately when you switch languages
            </Text>
            <View style={styles.pickerWrapper}>
              <LanguagePicker
                selectedLanguage={selectedLanguage}
                onSelectLanguage={handleLanguageSelect}
              />
            </View>
          </View>
        )}

        {currentStep === 'categories' && (
          <ScrollView
            style={styles.stepScroll}
            contentContainerStyle={styles.categoriesScrollContent}
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.title}>Choose your topics</Text>
            <Text style={styles.subtitle}>
              Select at least 3 topics to seed your personalized feed
            </Text>
            <View style={styles.selectorWrapper}>
              <CategorySelector
                selectedCategories={selectedCategories}
                onChange={setSelectedCategories}
                minSelected={3}
                title="Available topics"
              />
            </View>
          </ScrollView>
        )}
      </View>

      {/* Bottom Primary Action */}
      <View style={styles.bottomBar}>
        {currentStep === 'categories' ? (
          <Button
            title={t('continue', 'Start reading')}
            onPress={handleFinish}
            loading={submitting || isLoading}
            disabled={selectedCategories.length < 3}
            style={styles.actionBtn}
          />
        ) : (
          <Button
            title="Continue"
            onPress={handleNext}
            style={styles.actionBtn}
          />
        )}
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  progressHeader: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.base,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  progressTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  backText: {
    fontSize: typography.fontSizes.sm,
    color: colors.textPrimary,
    fontWeight: typography.fontWeights.medium,
  },
  backPlaceholder: {
    width: 48,
  },
  stepIndicator: {
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    height: 4,
    backgroundColor: colors.cardAlt,
    borderRadius: borderRadius.xs,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.accent,
  },
  body: {
    flex: 1,
  },
  welcomeContainer: {
    flex: 1,
    padding: spacing.xl,
    justifyContent: 'center',
  },
  editionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  accentDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  editionText: {
    fontSize: typography.fontSizes.xs,
    color: colors.textSecondary,
    fontWeight: typography.fontWeights.medium,
  },
  stepContainer: {
    flex: 1,
    padding: spacing.xl,
  },
  stepScroll: {
    flex: 1,
  },
  categoriesScrollContent: {
    padding: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  title: {
    fontSize: typography.fontSizes.xl,
    fontWeight: typography.fontWeights.semiBold,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  subtitle: {
    fontSize: typography.fontSizes.base,
    color: colors.textSecondary,
    lineHeight: 22,
    marginBottom: spacing.lg,
  },
  overviewCard: {
    backgroundColor: colors.card,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.divider,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.xs,
  },
  overviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  hairline: {
    height: 1,
    backgroundColor: colors.divider,
  },
  iconBox: {
    width: 24,
    alignItems: 'center',
    marginRight: spacing.sm,
  },
  overviewText: {
    flex: 1,
    fontSize: typography.fontSizes.sm,
    color: colors.textPrimary,
  },
  pickerWrapper: {
    flex: 1,
  },
  selectorWrapper: {
    marginTop: spacing.xs,
  },
  bottomBar: {
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    padding: spacing.base,
  },
  actionBtn: {
    width: '100%',
  },
});

export default OnboardingScreen;
