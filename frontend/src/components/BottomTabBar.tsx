import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { TabDefinition, TabKey } from '../auth/roleTabs';
import { useTheme } from '../theme/ThemeContext';
import { SPACING, TYPOGRAPHY } from '../theme/tokens';

interface BottomTabBarProps {
  tabs: [TabDefinition, TabDefinition, TabDefinition, TabDefinition];
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
}

/**
 * Minimalist 4-tab role-aware bottom navigation bar.
 * Strictly renders 4 equal tabs with zero floating buttons or extra CTAs.
 */
export function BottomTabBar({ tabs, activeTab, onSelectTab }: BottomTabBarProps) {
  const { colors } = useTheme();

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
        },
      ]}
    >
      {tabs.map((tab) => {
        const isActive = tab.key === activeTab;
        const tint = isActive ? colors.activeTab : colors.inactiveTab;

        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={tab.label}
            onPress={() => onSelectTab(tab.key)}
            style={({ pressed }) => [styles.tabButton, pressed && styles.tabPressed]}
          >
            <Ionicons name={isActive ? tab.activeIcon : tab.icon} size={22} color={tint} />
            <Text style={[TYPOGRAPHY.tabLabel, styles.label, { color: tint }]} numberOfLines={1}>
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.md,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: SPACING.xs,
  },
  tabPressed: {
    opacity: 0.7,
  },
  label: {
    textTransform: 'uppercase',
  },
});
