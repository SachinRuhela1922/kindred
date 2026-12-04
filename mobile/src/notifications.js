import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { api } from './api';

const IS_EXPO_GO = Constants.executionEnvironment === 'storeClient';
const supported = Platform.OS !== 'web';

if (supported) {
  // How a notification is shown while the app is open (we only schedule ones worth showing)
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

let ready = null;
/** Ask permission once + create the Android channel. Returns true if allowed. */
export function setupNotifications() {
  if (!supported) return Promise.resolve(false);
  if (ready) return ready;
  ready = (async () => {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Messages, matches & calls',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 200, 120, 200],
        lightColor: '#f4386b',
      });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    return status === 'granted';
  })().catch((err) => {
    console.warn('[notify] setup failed', err?.message);
    ready = null;
    return false;
  });
  return ready;
}

/** Show a notification on this phone right now (works in Expo Go too). */
export async function showLocal(title, body, data = {}) {
  if (!supported || !(await setupNotifications())) return;
  await Notifications.scheduleNotificationAsync({
    content: { title, body: String(body || '').slice(0, 180), data, sound: 'default' },
    trigger: null,
  }).catch((err) => console.warn('[notify] show failed', err?.message));
}

export const appInForeground = () => AppState.currentState === 'active';

/**
 * Remote push (app fully closed) needs an Expo push token. That only works in a
 * development/production build with an EAS projectId — not in Expo Go.
 * Returns the token it registered, or null.
 */
export async function registerPushToken() {
  if (!supported || IS_EXPO_GO || !Device.isDevice) return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return null;
  try {
    if (!(await setupNotifications())) return null;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await api('/auth/push-token', { method: 'POST', body: { token } });
    return token;
  } catch (err) {
    console.warn('[notify] push token failed', err?.message);
    return null;
  }
}

export async function unregisterPushToken(token) {
  if (!token) return;
  await api('/auth/push-token', { method: 'DELETE', body: { token } }).catch(() => {});
}

/** Calls onOpen(data) when the user taps a notification (also the one that launched the app). */
export function onNotificationTap(onOpen) {
  if (!supported) return () => {};
  const sub = Notifications.addNotificationResponseReceivedListener((r) => onOpen(r.notification.request.content.data || {}));
  Notifications.getLastNotificationResponseAsync()
    .then((r) => r && onOpen(r.notification.request.content.data || {}))
    .catch(() => {});
  return () => sub.remove();
}
