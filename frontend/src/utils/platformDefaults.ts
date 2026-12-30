import appConfig from '../../app.json';
import {
  DEFAULT_PRIMARY_COLOR,
  isValidHexColor,
  normalizeHexColor,
} from '../theme/tokens';
import { getStoredItem, setStoredItem } from './storage';

export const DEFAULT_GEOFENCE_RADIUS_METERS = 150;

const PLATFORM_DEFAULTS_STORAGE_KEY = 'fhs_platform_onboarding_defaults';

export interface PlatformDefaults {
  defaultGeofenceRadiusMeters: number;
  defaultPrimaryColor: string;
}

export const FALLBACK_PLATFORM_DEFAULTS: PlatformDefaults = {
  defaultGeofenceRadiusMeters: DEFAULT_GEOFENCE_RADIUS_METERS,
  defaultPrimaryColor: DEFAULT_PRIMARY_COLOR,
};

export async function loadPlatformDefaults(): Promise<PlatformDefaults> {
  try {
    const raw = await getStoredItem(PLATFORM_DEFAULTS_STORAGE_KEY);
    if (!raw) {
      return FALLBACK_PLATFORM_DEFAULTS;
    }
    const parsed = JSON.parse(raw) as Partial<PlatformDefaults>;
    const radius =
      typeof parsed.defaultGeofenceRadiusMeters === 'number' &&
      Number.isFinite(parsed.defaultGeofenceRadiusMeters) &&
      parsed.defaultGeofenceRadiusMeters >= 10 &&
      parsed.defaultGeofenceRadiusMeters <= 10000
        ? Math.round(parsed.defaultGeofenceRadiusMeters)
        : DEFAULT_GEOFENCE_RADIUS_METERS;
    const color =
      typeof parsed.defaultPrimaryColor === 'string' && isValidHexColor(parsed.defaultPrimaryColor)
        ? normalizeHexColor(parsed.defaultPrimaryColor)
        : DEFAULT_PRIMARY_COLOR;
    return {
      defaultGeofenceRadiusMeters: radius,
      defaultPrimaryColor: color,
    };
  } catch {
    return FALLBACK_PLATFORM_DEFAULTS;
  }
}

export async function savePlatformDefaults(defaults: PlatformDefaults): Promise<PlatformDefaults> {
  const normalized: PlatformDefaults = {
    defaultGeofenceRadiusMeters:
      Number.isFinite(defaults.defaultGeofenceRadiusMeters) &&
      defaults.defaultGeofenceRadiusMeters >= 10 &&
      defaults.defaultGeofenceRadiusMeters <= 10000
        ? Math.round(defaults.defaultGeofenceRadiusMeters)
        : DEFAULT_GEOFENCE_RADIUS_METERS,
    defaultPrimaryColor: isValidHexColor(defaults.defaultPrimaryColor)
      ? normalizeHexColor(defaults.defaultPrimaryColor)
      : DEFAULT_PRIMARY_COLOR,
  };
  await setStoredItem(PLATFORM_DEFAULTS_STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

interface NativeExponentConstants {
  expoConfig?: { version?: string };
  manifest2?: { extra?: { expoClient?: { version?: string } } };
}

/**
 * Reads app version from runtime Expo constants (when present) or app.json,
 * combined with the active EAS / Expo build profile.
 */
export function getAppVersionMetadata(): { version: string; buildProfile: string } {
  const runtimeConstants = (
    globalThis as unknown as {
      expo?: { modules?: { ExponentConstants?: NativeExponentConstants } };
    }
  ).expo?.modules?.ExponentConstants;

  const version =
    runtimeConstants?.expoConfig?.version ||
    runtimeConstants?.manifest2?.extra?.expoClient?.version ||
    appConfig.expo.version ||
    '1.0.0';

  const rawProfile = process.env.EXPO_PUBLIC_BUILD_PROFILE;
  const buildProfile =
    rawProfile && rawProfile.trim().length > 0
      ? rawProfile.trim()
      : __DEV__
        ? 'development'
        : 'production';

  return { version, buildProfile };
}
