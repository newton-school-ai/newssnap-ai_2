/**
 * NewsSnap AI - Native Stack Navigator
 * Manages push/pop transitions for Tab Navigator, Detail, Settings, History, and Modal screens.
 */

import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { RootStackParamList } from './types';
import TabNavigator from './TabNavigator';
import ArticleDetailScreen from '../screens/ArticleDetailScreen';
import LanguagePickerScreen from '../screens/LanguagePickerScreen';
import SettingsScreen from '../screens/SettingsScreen';
import HistoryScreen from '../screens/HistoryScreen';
import NotificationsScreen from '../screens/NotificationsScreen';
import { colors, typography } from '../theme';

const Stack = createNativeStackNavigator<RootStackParamList>();

export const StackNavigator: React.FC = () => {
  return (
    <Stack.Navigator
      initialRouteName="MainTabs"
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.background,
        },
        headerTitleStyle: {
          fontSize: typography.fontSizes.md,
          fontWeight: typography.fontWeights.semiBold,
          color: colors.textPrimary,
        },
        headerTintColor: colors.textPrimary,
        headerShadowVisible: false,
        contentStyle: {
          backgroundColor: colors.background,
        },
      }}
    >
      <Stack.Screen
        name="MainTabs"
        component={TabNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="ArticleDetail"
        component={ArticleDetailScreen}
        options={({ route }) => ({
          title: route.params.title || 'Story',
          headerBackTitle: 'Back',
        })}
      />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          title: 'Settings',
          headerBackTitle: 'Profile',
        }}
      />
      <Stack.Screen
        name="History"
        component={HistoryScreen}
        options={{
          title: 'Reading history',
          headerBackTitle: 'Profile',
        }}
      />
      <Stack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{
          title: 'Notifications',
          headerBackTitle: 'Profile',
        }}
      />
      <Stack.Screen
        name="LanguagePicker"
        component={LanguagePickerScreen}
        options={{
          title: 'Reading language',
          presentation: 'modal',
        }}
      />
    </Stack.Navigator>
  );
};

export default StackNavigator;
