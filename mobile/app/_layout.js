import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { CallProvider } from '../src/calls';
import { SessionProvider } from '../src/session';
import { C } from '../src/theme';
import { useAutoUpdate } from '../src/updater';

export default function RootLayout() {
  useAutoUpdate();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SessionProvider>
          <CallProvider>
            <StatusBar style="dark" />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: 'ios_from_right', gestureEnabled: true, fullScreenGestureEnabled: true }}>
              <Stack.Screen name="index" options={{ animation: 'none' }} />
              <Stack.Screen name="login" options={{ animation: 'fade' }} />
              <Stack.Screen name="setup" options={{ animation: 'fade' }} />
              <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
              <Stack.Screen name="u/[email]" options={{ animation: 'fade_from_bottom' }} />
              <Stack.Screen name="notifications" options={{ animation: 'fade_from_bottom' }} />
            </Stack>
          </CallProvider>
        </SessionProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
