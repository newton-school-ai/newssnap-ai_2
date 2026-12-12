/**
 * NewsSnap AI - Language Picker Screen
 * Modal screen allowing the user to switch their primary news language.
 */

import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { LanguagePicker } from '../components/LanguagePicker';
import { useTheme } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';

export const LanguagePickerScreen: React.FC = () => {
  const { colors, spacing } = useTheme();
  const { language, setLanguage } = useLanguage();
  const navigation = useNavigation();

  const handleSelectLanguage = async (code: string) => {
    await setLanguage(code);
    navigation.goBack();
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background, padding: spacing.lg }]}>
      <Text style={[styles.subtitle, { color: colors.textSecondary, marginBottom: spacing.md }]}>
        Choose your primary reading language
      </Text>

      <LanguagePicker
        selectedLanguage={language}
        onSelectLanguage={handleSelectLanguage}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
  },
});

export default LanguagePickerScreen;
