/**
 * NewsSnap AI - Language Picker Component
 * Displays supported regional languages on a 4px grid with quiet hairline selection states.
 */

import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useLanguage, LanguageOption } from '../context/LanguageContext';
import { colors, typography, spacing, borderRadius } from '../theme';

interface LanguagePickerProps {
  selectedLanguage?: string;
  onSelectLanguage?: (code: string) => void;
  onLanguageSelected?: (code: string) => void;
}

export const LanguagePicker: React.FC<LanguagePickerProps> = ({
  selectedLanguage,
  onSelectLanguage,
  onLanguageSelected,
}) => {
  const { language, availableLanguages, setLanguage } = useLanguage();
  const activeCode = selectedLanguage || language;

  const handleSelect = async (code: string) => {
    if (onSelectLanguage) {
      onSelectLanguage(code);
      return;
    }
    await setLanguage(code);
    if (onLanguageSelected) {
      onLanguageSelected(code);
    }
  };

  const renderItem = ({ item }: { item: LanguageOption }) => {
    const isSelected = item.code === activeCode;

    return (
      <TouchableOpacity
        style={[styles.itemCard, isSelected && styles.itemCardSelected]}
        onPress={() => handleSelect(item.code)}
        activeOpacity={0.75}
      >
        <View style={styles.textContainer}>
          <Text style={[styles.nativeName, isSelected && styles.textSelected]}>
            {item.nativeName}
          </Text>
          <Text style={styles.englishName}>
            {item.name}
          </Text>
        </View>

        {isSelected && (
          <Ionicons name="checkmark" size={18} color={colors.accent} />
        )}
      </TouchableOpacity>
    );
  };

  return (
    <FlatList
      data={availableLanguages}
      keyExtractor={(item) => item.code}
      renderItem={renderItem}
      contentContainerStyle={styles.listContainer}
      showsVerticalScrollIndicator={false}
    />
  );
};

const styles = StyleSheet.create({
  listContainer: {
    paddingVertical: spacing.sm,
  },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.base,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  itemCardSelected: {
    backgroundColor: colors.surface,
    borderColor: colors.textPrimary,
  },
  textContainer: {
    flex: 1,
    gap: 2,
  },
  nativeName: {
    fontSize: typography.fontSizes.md,
    fontWeight: typography.fontWeights.medium,
    color: colors.textPrimary,
  },
  englishName: {
    fontSize: typography.fontSizes.sm,
    color: colors.textSecondary,
  },
  textSelected: {
    fontWeight: typography.fontWeights.semiBold,
  },
});

export default LanguagePicker;
