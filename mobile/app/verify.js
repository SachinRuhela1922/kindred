import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { BadgeCheck, Camera, Clock, RefreshCw, XCircle } from 'lucide-react-native';
import { api, uploadPhoto } from '../src/api';
import Gate from '../src/components/Gate';
import { Button, Header, Screen } from '../src/components/ui';
import { useSession } from '../src/session';
import { C, R, T } from '../src/theme';

const POSES = ['✌️ Peace sign next to your face', '👍 Thumbs up', '🖐️ Open hand next to your cheek', '☝️ Point at your chin'];

function Verify() {
  const { profile, setProfile, toast } = useSession();
  const [pose] = useState(() => POSES[Math.floor(Math.random() * POSES.length)]);
  const [shot, setShot] = useState(null);
  const [busy, setBusy] = useState(false);
  const status = profile.verification?.status || 'none';

  const take = async () => {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) return toast('Allow camera access to take a selfie', 'error');
    const res = await ImagePicker.launchCameraAsync({ cameraType: ImagePicker.CameraType.front, quality: 0.85 });
    if (!res.canceled) setShot(res.assets[0]);
  };
  const submit = async () => {
    setBusy(true);
    try {
      const up = await uploadPhoto(shot);
      const r = await api('/me/verification', { method: 'POST', body: { selfie: up } });
      setProfile(r.profile);
      setShot(null);
      toast('Selfie submitted — we usually review within a few hours', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header back title="Photo verification" />
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40, gap: 18 }}>
        {status === 'approved' ? (
          <View style={styles.center}>
            <BadgeCheck size={96} color={C.white} fill={C.sky} />
            <Text style={T.h1}>You're verified!</Text>
            <Text style={[T.muted, { textAlign: 'center' }]}>Your profile shows the blue badge, so people know you're really you.</Text>
          </View>
        ) : status === 'pending' ? (
          <View style={styles.center}>
            <View style={[styles.circle, { backgroundColor: C.goldSoft }]}>
              <Clock size={48} color={C.gold} />
            </View>
            <Text style={T.h1}>In review</Text>
            <Text style={[T.muted, { textAlign: 'center' }]}>We're comparing your selfie with your profile photos. You'll get a notification when it's done.</Text>
          </View>
        ) : (
          <>
            {status === 'rejected' && (
              <View style={styles.rejected}>
                <XCircle size={20} color={C.danger} />
                <Text style={{ flex: 1, color: '#9f1239' }}>
                  <Text style={{ fontWeight: '800' }}>Your last selfie wasn't approved. </Text>
                  {profile.verification?.note || 'Make sure your face is clearly visible and matches your photos.'}
                </Text>
              </View>
            )}
            <View style={styles.hero}>
              <BadgeCheck size={52} color={C.white} fill={C.sky} />
              <Text style={T.h2}>Get the blue badge</Text>
              <Text style={[T.muted, { textAlign: 'center' }]}>Take a selfie copying this pose. Only our safety team sees it.</Text>
              <View style={styles.pose}>
                <Text style={{ fontSize: 18, fontWeight: '800', textAlign: 'center' }}>{pose}</Text>
              </View>
            </View>
            {shot ? (
              <>
                <Image source={{ uri: shot.uri }} style={styles.preview} contentFit="cover" />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button style={{ flex: 1 }} variant="outline" icon={RefreshCw} title="Retake" onPress={take} />
                  <Button style={{ flex: 1 }} title="Submit" loading={busy} onPress={submit} />
                </View>
              </>
            ) : (
              <Button size="lg" icon={Camera} title="Take selfie" onPress={take} />
            )}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

export default function VerifyScreen() {
  return (
    <Gate need="profile">
      <Verify />
    </Gate>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', gap: 12, paddingVertical: 50 },
  circle: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  rejected: { flexDirection: 'row', gap: 10, backgroundColor: C.dangerSoft, padding: 14, borderRadius: R.md },
  hero: { alignItems: 'center', gap: 8, padding: 20, borderRadius: R.xl, backgroundColor: C.primarySoft },
  pose: { backgroundColor: C.bg, borderRadius: R.md, padding: 16, alignSelf: 'stretch', marginTop: 8 },
  preview: { height: 420, borderRadius: R.xl, backgroundColor: C.soft },
});
