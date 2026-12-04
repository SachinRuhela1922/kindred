import * as Location from 'expo-location';
import { api } from './api';

/** Ask for permission and read the phone's position + city name → { lat, lng, city }. */
export async function getLocation() {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') throw new Error('Location permission was denied. You can enable it in your phone settings.');
  const pos = (await Location.getLastKnownPositionAsync({ maxAge: 10 * 60_000 })) || (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  const { latitude: lat, longitude: lng } = pos.coords;
  let city = '';
  try {
    const [place] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    city = place?.city || place?.subregion || place?.region || '';
  } catch {
    /* reverse geocoding is optional */
  }
  return { lat, lng, city };
}

/** Save a position to the profile (Discover distances use it). Returns the updated profile. */
export const saveLocation = ({ lat, lng, city }) => api('/me/location', { method: 'POST', body: { lat, lng, city } }).then((r) => r.profile);

/** Read + save in one go (profile must exist). */
export const shareLocation = async () => saveLocation(await getLocation());
