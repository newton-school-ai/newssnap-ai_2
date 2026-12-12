/**
 * NewsSnap AI - Login Screen
 * Editorial sign-in screen with Google OAuth and quick demo access.
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import Button from '../components/Button';
import { colors, typography, spacing, borderRadius } from '../theme';

export const LoginScreen: React.FC = () => {
  const { signInWithGoogle, devSignIn, isLoading } = useAuth();
  const { t } = useLanguage();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [devLoading, setDevLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleDevSignIn = async () => {
    setDevLoading(true);
    try {
      await devSignIn('demo.reader@newssnap.ai', 'Yash Raghubanshi');
    } finally {
      setDevLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
      <View style={styles.content}>
        {/* Editorial Masthead */}
        <View style={styles.brandContainer}>
          <View style={styles.editionRow}>
            <View style={styles.accentDot} />
            <Text style={styles.editionLabel}>Daily Edition</Text>
          </View>
          <Text style={styles.appName}>NewsSnap</Text>
          <Text style={styles.tagline}>
            Sixty-word news briefings across 12 Indian languages
          </Text>
        </View>

        {/* Quiet Editorial Overview Card */}
        <View style={styles.featureList}>
          <View style={styles.featureItem}>
            <View style={styles.iconBox}>
              <Ionicons name="newspaper-outline" size={18} color={colors.textSecondary} />
            </View>
            <Text style={styles.featureText}>Curated from verified Indian newsrooms</Text>
          </View>
          <View style={styles.hairline} />
          <View style={styles.featureItem}>
            <View style={styles.iconBox}>
              <Ionicons name="language-outline" size={18} color={colors.textSecondary} />
            </View>
            <Text style={styles.featureText}>Read seamlessly in 12 regional scripts</Text>
          </View>
          <View style={styles.hairline} />
          <View style={styles.featureItem}>
            <View style={styles.iconBox}>
              <Ionicons name="layers-outline" size={18} color={colors.textSecondary} />
            </View>
            <Text style={styles.featureText}>Vertical card feed tuned to your interests</Text>
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionsContainer}>
          <Button
            title={t('signInWithGoogle', 'Continue with Google')}
            variant="primary"
            onPress={handleGoogleSignIn}
            loading={googleLoading}
            disabled={isLoading}
            icon={<Ionicons name="logo-google" size={18} color={colors.textInverse} style={{ marginRight: spacing.sm }} />}
          />

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>or</Text>
            <View style={styles.dividerLine} />
          </View>

          <Button
            title={t('devSignIn', 'Continue as guest')}
            variant="outline"
            onPress={handleDevSignIn}
            loading={devLoading}
            disabled={isLoading}
          />
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    justifyContent: 'space-between',
    paddingVertical: spacing.xxl,
  },
  brandContainer: {
    marginTop: spacing.xl,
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
  editionLabel: {
    fontSize: typography.fontSizes.xs,
    fontWeight: typography.fontWeights.medium,
    color: colors.textSecondary,
  },
  appName: {
    fontSize: typography.fontSizes.hero,
    fontWeight: typography.fontWeights.semiBold,
    color: colors.textPrimary,
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: typography.fontSizes.base,
    color: colors.textSecondary,
    marginTop: spacing.sm,
    lineHeight: 22,
  },
  featureList: {
    backgroundColor: colors.card,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  featureItem: {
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
  featureText: {
    flex: 1,
    fontSize: typography.fontSizes.sm,
    color: colors.textPrimary,
    fontWeight: typography.fontWeights.regular,
  },
  actionsContainer: {
    marginBottom: spacing.base,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: spacing.base,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.divider,
  },
  dividerText: {
    fontSize: typography.fontSizes.xs,
    color: colors.textMuted,
    marginHorizontal: spacing.md,
  },
});

export default LoginScreen;
