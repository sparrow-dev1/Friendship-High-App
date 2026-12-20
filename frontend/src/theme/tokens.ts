export type ThemeMode = 'light' | 'dark';

export interface ThemeColors {
  background: string;
  card: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  primaryButtonBg: string;
  primaryButtonText: string;
  activeTab: string;
  inactiveTab: string;
  error: string;
  errorBg: string;
  warningBg: string;
  warningText: string;
  successText: string;
  successBg: string;
  skeleton: string;
  inputBg: string;
  pillBg: string;
  pillText: string;
}

export const LIGHT_COLORS: ThemeColors = {
  background: '#FFFFFF',
  card: '#F8F9FA',
  border: '#E5E7EB',
  textPrimary: '#111827',
  textSecondary: '#6B7280',
  primaryButtonBg: '#DC2626',
  primaryButtonText: '#FFFFFF',
  activeTab: '#DC2626',
  inactiveTab: '#6B7280',
  error: '#DC2626',
  errorBg: '#FEF2F2',
  warningBg: '#FFFBEB',
  warningText: '#92400E',
  successText: '#065F46',
  successBg: '#ECFDF5',
  skeleton: '#E5E7EB',
  inputBg: '#FFFFFF',
  pillBg: '#F3F4F6',
  pillText: '#374151',
};

export const DARK_COLORS: ThemeColors = {
  background: '#0D0D0D',
  card: '#1A1A1A',
  border: '#2A2A2A',
  textPrimary: '#FFFFFF',
  textSecondary: '#A1A1AA',
  primaryButtonBg: '#FFFFFF',
  primaryButtonText: '#0D0D0D',
  activeTab: '#FFFFFF',
  inactiveTab: '#A1A1AA',
  error: '#DC2626',
  errorBg: '#2A1215',
  warningBg: '#27200D',
  warningText: '#FCD34D',
  successText: '#6EE7B7',
  successBg: '#0D261F',
  skeleton: '#2A2A2A',
  inputBg: '#141414',
  pillBg: '#262626',
  pillText: '#E4E4E7',
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  full: 999,
} as const;

export const TYPOGRAPHY = {
  pageTitle: {
    fontSize: 22,
    fontWeight: '700' as const,
    letterSpacing: -0.3,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '600' as const,
  },
  metricValue: {
    fontSize: 26,
    fontWeight: '700' as const,
    letterSpacing: -0.5,
  },
  body: {
    fontSize: 14,
    fontWeight: '400' as const,
    lineHeight: 20,
  },
  caption: {
    fontSize: 12,
    fontWeight: '500' as const,
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '600' as const,
    letterSpacing: 0.4,
  },
} as const;
