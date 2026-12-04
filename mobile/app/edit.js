import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../src/api';
import Gate from '../src/components/Gate';
import { AboutFields, BasicsFields, InterestFields, Label, PhotoGrid, PromptFields, toForm, toPayload, WorkFields } from '../src/components/ProfileFields';
import { Button, Header, Screen } from '../src/components/ui';
import { saveLocation } from '../src/location';
import { useSession } from '../src/session';
import { C } from '../src/theme';

function Edit() {
  const { profile, setProfile, toast } = useSession();
  const insets = useSafeAreaInsets();
  const [f, setF] = useState(() => toForm(profile));
  const [busy, setBusy] = useState(false);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));

  const save = async () => {
    setBusy(true);
    try {
      const r = await api('/me', { method: 'PUT', body: toPayload(f) });
      let p = r.profile;
      if (f.coords) p = (await saveLocation(f.coords).catch(() => null)) || p;
      setProfile(p);
      toast('Profile saved', 'success');
      router.back();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const block = { gap: 14, paddingVertical: 20, borderBottomWidth: 1, borderBottomColor: C.border };
  return (
    <Screen>
      <Header back title="Edit profile" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
          <View style={block}>
            <Label>Photos</Label>
            <PhotoGrid photos={f.photos} onChange={(photos) => set({ photos })} />
          </View>
          <View style={block}>
            <BasicsFields f={f} set={set} />
          </View>
          <View style={block}>
            <AboutFields f={f} set={set} />
          </View>
          <View style={block}>
            <PromptFields f={f} set={set} />
          </View>
          <View style={block}>
            <InterestFields f={f} set={set} />
          </View>
          <View style={[block, { borderBottomWidth: 0 }]}>
            <Label>Work & education</Label>
            <WorkFields f={f} set={set} />
          </View>
        </ScrollView>
        <View style={{ padding: 16, paddingBottom: insets.bottom + 12, borderTopWidth: 1, borderTopColor: C.border }}>
          <Button size="lg" title="Save changes" loading={busy} disabled={!f.photos.length} onPress={save} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

export default function EditScreen() {
  return (
    <Gate need="profile">
      <Edit />
    </Gate>
  );
}
