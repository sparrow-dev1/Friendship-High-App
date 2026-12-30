export type ThemeMode = 'light' | 'dark';

export const DEFAULT_PRIMARY_COLOR = '#DC2626';

export const SCHOOL_THEME_PRESETS: ReadonlyArray<{ hex: string; label: string }> = [
  { hex: '#DC2626', label: 'Red' },
  { hex: '#1D4ED8', label: 'Blue' },
  { hex: '#059669', label: 'Green' },
  { hex: '#7C3AED', label: 'Purple' },
  { hex: '#D97706', label: 'Amber' },
  { hex: '#0F766E', label: 'Teal' },
];

export interface ThemeColors {
  background: string;
  card: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  primaryColor: string;
  primaryTintBg: string;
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

export function isValidHexColor(value?: string | null): boolean {
  if (!value) return false;
  return /^#[0-9A-Fa-f]{6}$/.test(value.trim());
}

export function normalizeHexColor(value?: string | null): string {
  if (!value) return DEFAULT_PRIMARY_COLOR;
  const trimmed = value.trim();
  return /^#[0-9A-Fa-f]{6}$/.test(trimmed)
    ? trimmed.toUpperCase()
    : DEFAULT_PRIMARY_COLOR;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = normalizeHexColor(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getContrastTextColor(hex: string): string {
  const clean = normalizeHexColor(hex).slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 190 ? '#111827' : '#FFFFFF';
}

export const LIGHT_COLORS: ThemeColors = {
  background: '#FFFFFF',
  card: '#F8F9FA',
  border: '#E5E7EB',
  textPrimary: '#111827',
  textSecondary: '#6B7280',
  primaryColor: DEFAULT_PRIMARY_COLOR,
  primaryTintBg: 'rgba(220, 38, 38, 0.12)',
  primaryButtonBg: DEFAULT_PRIMARY_COLOR,
  primaryButtonText: '#FFFFFF',
  activeTab: DEFAULT_PRIMARY_COLOR,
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
  primaryColor: DEFAULT_PRIMARY_COLOR,
  primaryTintBg: 'rgba(220, 38, 38, 0.22)',
  primaryButtonBg: DEFAULT_PRIMARY_COLOR,
  primaryButtonText: '#FFFFFF',
  activeTab: DEFAULT_PRIMARY_COLOR,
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

export function buildThemeColors(mode: ThemeMode, rawPrimaryColor?: string | null): ThemeColors {
  const primaryColor = normalizeHexColor(rawPrimaryColor);
  const onPrimary = getContrastTextColor(primaryColor);
  const base = mode === 'dark' ? DARK_COLORS : LIGHT_COLORS;
  return {
    ...base,
    primaryColor,
    primaryTintBg: hexToRgba(primaryColor, mode === 'dark' ? 0.22 : 0.12),
    primaryButtonBg: primaryColor,
    primaryButtonText: onPrimary,
    activeTab: primaryColor,
  };
}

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
