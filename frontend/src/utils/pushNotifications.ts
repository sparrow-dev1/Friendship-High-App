import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import appConfig from '../../app.json';
import { notificationsApi } from '../api/endpoints';

let handlerConfigured = false;

export function configureForegroundNotifications(): void {
  if (handlerConfigured || Platform.OS === 'web') {
    return;
  }
  handlerConfigured = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}

/**
 * Requests notification permission on iOS/Android, obtains the Expo Push Token,
 * and registers it with the Spring Boot backend for real phone push delivery.
 */
export async function registerDevicePushToken(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return null;
  }
  try {
    configureForegroundNotifications();

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'School Alerts & Reminders',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
      });
    }

    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId = appConfig.expo.extra?.eas?.projectId;
    const tokenRes = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined
    );
    const token = tokenRes.data;
    if (token) {
      await notificationsApi.registerPushToken(token);
      return token;
    }
    return null;
  } catch {
    return null;
  }
}
