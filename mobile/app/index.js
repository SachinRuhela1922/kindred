import { Redirect } from 'expo-router';
import Gate from '../src/components/Gate';

export default function Index() {
  return (
    <Gate need="profile">
      <Redirect href="/discover" />
    </Gate>
  );
}
