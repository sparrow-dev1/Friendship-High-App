import type { Ionicons } from '@expo/vector-icons';

export type AppRole =
  | 'HEAD'
  | 'DEPUTY_HEAD'
  | 'BURSAR'
  | 'ACCOUNTS_CLERK'
  | 'SENIOR_MASTER'
  | 'HOD'
  | 'TEACHER'
  | 'RECEPTIONIST'
  | 'PARENT'
  | 'STUDENT';

export type TabKey =
  | 'HOME'
  | 'SETTINGS'
  | 'FILES'
  | 'APPROVALS'
  | 'AI'
  | 'FEES'
  | 'RECEIPTS'
  | 'REVIEW'
  | 'ATTENDANCE'
  | 'MARKS'
  | 'REGISTER'
  | 'ENROL'
  | 'ASSIST'
  | 'REPORTS'
  | 'PORTAL_FEES';

export type IoniconName = keyof typeof Ionicons.glyphMap;

export interface TabDefinition {
  key: TabKey;
  label: string;
  icon: IoniconName;
  activeIcon: IoniconName;
}

const ROLE_PRIORITY: AppRole[] = [
  'HEAD',
  'DEPUTY_HEAD',
  'BURSAR',
  'ACCOUNTS_CLERK',
  'SENIOR_MASTER',
  'HOD',
  'TEACHER',
  'RECEPTIONIST',
  'PARENT',
  'STUDENT',
];

const HOME_TAB: TabDefinition = {
  key: 'HOME',
  label: 'HOME',
  icon: 'home-outline',
  activeIcon: 'home',
};

const SETTINGS_TAB: TabDefinition = {
  key: 'SETTINGS',
  label: 'SETTINGS',
  icon: 'settings-outline',
  activeIcon: 'settings',
};

/**
 * Strips Spring Security's optional "ROLE_" prefix and resolves the user's primary role.
 */
export function resolvePrimaryRole(roles: string[]): AppRole {
  const normalized = roles.map((r) => r.trim().toUpperCase().replace(/^ROLE_/, ''));
  for (const candidate of ROLE_PRIORITY) {
    if (normalized.includes(candidate)) {
      return candidate;
    }
  }
  return 'STUDENT';
}

/**
 * Strict 4-tab role-based navigation matrix:
 * Tab 1 is ALWAYS HOME, Tab 4 is ALWAYS SETTINGS.
 * Tabs 2 and 3 strictly enforce RBAC UI isolation.
 */
export function getTabsForRole(role: AppRole): [TabDefinition, TabDefinition, TabDefinition, TabDefinition] {
  switch (role) {
    case 'HEAD':
    case 'DEPUTY_HEAD':
      return [
        HOME_TAB,
        {
          key: 'FILES',
          label: 'FILES',
          icon: 'folder-outline',
          activeIcon: 'folder',
        },
        {
          key: 'AI',
          label: 'AI',
          icon: 'sparkles-outline',
          activeIcon: 'sparkles',
        },
        SETTINGS_TAB,
      ];

    case 'BURSAR':
    case 'ACCOUNTS_CLERK':
      return [
        HOME_TAB,
        {
          key: 'FEES',
          label: 'FEES',
          icon: 'card-outline',
          activeIcon: 'card',
        },
        {
          key: 'RECEIPTS',
          label: 'RECEIPTS',
          icon: 'receipt-outline',
          activeIcon: 'receipt',
        },
        SETTINGS_TAB,
      ];

    case 'SENIOR_MASTER':
    case 'HOD':
      return [
        HOME_TAB,
        {
          key: 'REVIEW',
          label: 'REVIEW',
          icon: 'clipboard-outline',
          activeIcon: 'clipboard',
        },
        {
          key: 'ATTENDANCE',
          label: 'ATTENDANCE',
          icon: 'calendar-outline',
          activeIcon: 'calendar',
        },
        SETTINGS_TAB,
      ];

    case 'TEACHER':
      return [
        HOME_TAB,
        {
          key: 'MARKS',
          label: 'MARKS',
          icon: 'create-outline',
          activeIcon: 'create',
        },
        {
          key: 'REGISTER',
          label: 'REGISTER',
          icon: 'people-outline',
          activeIcon: 'people',
        },
        SETTINGS_TAB,
      ];

    case 'RECEPTIONIST':
      return [
        HOME_TAB,
        {
          key: 'ENROL',
          label: 'ENROL',
          icon: 'scan-outline',
          activeIcon: 'scan',
        },
        {
          key: 'ASSIST',
          label: 'ASSIST',
          icon: 'chatbubble-ellipses-outline',
          activeIcon: 'chatbubble-ellipses',
        },
        SETTINGS_TAB,
      ];

    case 'PARENT':
    case 'STUDENT':
      return [
        HOME_TAB,
        {
          key: 'REPORTS',
          label: 'REPORTS',
          icon: 'document-text-outline',
          activeIcon: 'document-text',
        },
        {
          key: 'PORTAL_FEES',
          label: 'FEES',
          icon: 'wallet-outline',
          activeIcon: 'wallet',
        },
        SETTINGS_TAB,
      ];
  }
}

export function formatRoleLabel(role: AppRole): string {
  return role
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}
