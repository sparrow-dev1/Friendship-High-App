import type { Ionicons } from '@expo/vector-icons';

export type AppRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'HEAD'
  | 'DEPUTY_HEAD'
  | 'DEPUTY'
  | 'ACCOUNTANT'
  | 'BURSAR'
  | 'ACCOUNTS_CLERK'
  | 'SENIOR_MASTER'
  | 'SENIOR_TEACHER'
  | 'SENIOR_WOMAN'
  | 'HOD'
  | 'TEACHER'
  | 'RECEPTIONIST'
  | 'PARENT'
  | 'STUDENT';

export type TabKey =
  | 'HOME'
  | 'SETTINGS'
  | 'ADMIN_REQUESTS'
  | 'ADMIN_USERS'
  | 'MANAGE_SCHOOL'
  | 'FILES'
  | 'APPROVALS'
  | 'AI'
  | 'PAYMENTS'
  | 'FEES'
  | 'RECEIPTS'
  | 'REVIEW'
  | 'ATTENDANCE'
  | 'TIMETABLE'
  | 'MANAGE_CLASSES'
  | 'MY_CLASS'
  | 'PROGRESS'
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
  'SUPER_ADMIN',
  'ADMIN',
  'HEAD',
  'DEPUTY_HEAD',
  'DEPUTY',
  'ACCOUNTANT',
  'BURSAR',
  'ACCOUNTS_CLERK',
  'SENIOR_MASTER',
  'SENIOR_TEACHER',
  'SENIOR_WOMAN',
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
    case 'SUPER_ADMIN':
    case 'ADMIN':
      return [
        HOME_TAB,
        {
          key: 'ADMIN_REQUESTS',
          label: 'REQUESTS',
          icon: 'mail-unread-outline',
          activeIcon: 'mail-unread',
        },
        {
          key: 'ADMIN_USERS',
          label: 'USERS',
          icon: 'people-outline',
          activeIcon: 'people',
        },
        SETTINGS_TAB,
      ];

    case 'HEAD':
    case 'DEPUTY_HEAD':
    case 'DEPUTY':
      return [
        HOME_TAB,
        {
          key: 'MANAGE_SCHOOL',
          label: 'MANAGE SCHOOL',
          icon: 'school-outline',
          activeIcon: 'school',
        },
        {
          key: 'FILES',
          label: 'FILES',
          icon: 'folder-outline',
          activeIcon: 'folder',
        },
        SETTINGS_TAB,
      ];

    case 'ACCOUNTANT':
    case 'BURSAR':
    case 'ACCOUNTS_CLERK':
      return [
        HOME_TAB,
        {
          key: 'PAYMENTS',
          label: 'PAYMENTS',
          icon: 'card-outline',
          activeIcon: 'card',
        },
        {
          key: 'AI',
          label: 'AI',
          icon: 'sparkles-outline',
          activeIcon: 'sparkles',
        },
        SETTINGS_TAB,
      ];

    case 'SENIOR_MASTER':
    case 'SENIOR_TEACHER':
    case 'SENIOR_WOMAN':
      return [
        HOME_TAB,
        {
          key: 'MANAGE_CLASSES',
          label: 'MANAGE CLASSES',
          icon: 'school-outline',
          activeIcon: 'school',
        },
        {
          key: 'MY_CLASS',
          label: 'MY CLASS',
          icon: 'book-outline',
          activeIcon: 'book',
        },
        SETTINGS_TAB,
      ];

    case 'HOD':
    case 'TEACHER':
      return [
        HOME_TAB,
        {
          key: 'TIMETABLE',
          label: 'TIMETABLE',
          icon: 'calendar-outline',
          activeIcon: 'calendar',
        },
        {
          key: 'MARKS',
          label: 'MARKS',
          icon: 'create-outline',
          activeIcon: 'create',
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
          key: 'PORTAL_FEES',
          label: 'FEES',
          icon: 'wallet-outline',
          activeIcon: 'wallet',
        },
        {
          key: 'AI',
          label: 'AI',
          icon: 'sparkles-outline',
          activeIcon: 'sparkles',
        },
        SETTINGS_TAB,
      ];
  }
}

export function isSuperAdminRole(role?: AppRole | string | null): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN';
}

export function isHeadOrDeputyRole(role?: AppRole | string | null): boolean {
  return role === 'HEAD' || role === 'DEPUTY_HEAD' || role === 'DEPUTY';
}

export function isHeadRole(role?: AppRole | string | null): boolean {
  return role === 'HEAD';
}

export function formatRoleLabel(role: AppRole): string {
  if (role === 'SUPER_ADMIN') {
    return 'Super Admin';
  }
  if (role === 'ADMIN') {
    return 'System Admin';
  }
  if (role === 'BURSAR' || role === 'ACCOUNTANT') {
    return 'Accountant';
  }
  return role
    .split('_')
    .map((part) => part.charAt(0) + part.slice(1).toLowerCase())
    .join(' ');
}
