import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import * as Updates from 'expo-updates';

/**
 * Over-the-air updates (EAS Update). The installed app checks for a newer version
 * when it starts and whenever you come back to it, downloads it in the background,
 * and restarts into it — no new APK needed for code / design changes.
 * Does nothing in Expo Go / development.
 */
export function useAutoUpdate() {
  const busy = useRef(false);
  const lastCheck = useRef(0);

  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;

    const run = async () => {
      // At most once a minute, one at a time
      if (busy.current || Date.now() - lastCheck.current < 60_000) return;
      busy.current = true;
      lastCheck.current = Date.now();
      try {
        const check = await Updates.checkForUpdateAsync();
        if (!check.isAvailable) return;
        const res = await Updates.fetchUpdateAsync();
        if (res.isNew) await Updates.reloadAsync();
      } catch {
        // offline or the update server can't be reached: try again next time
      } finally {
        busy.current = false;
      }
    };

    run();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && run());
    return () => sub.remove();
  }, []);
}
