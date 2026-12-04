import { api } from './api';

/** Ask the browser for the current position and save it. Resolves to the updated profile. */
export function shareLocation() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location is not available in this browser'));
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const r = await api('/me/location', { method: 'POST', body: { lat: pos.coords.latitude, lng: pos.coords.longitude } });
          resolve(r.profile);
        } catch (err) {
          reject(err);
        }
      },
      (err) => reject(new Error(err.code === 1 ? 'Location permission was denied' : 'Could not get your location')),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 10 * 60_000 }
    );
  });
}
