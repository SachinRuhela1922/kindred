import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../src/api';
import Gate from '../src/components/Gate';
import { AboutFields, BasicsFields, emptyProfile, InterestFields, PhotoGrid, PromptFields, toPayload, WorkFields } from '../src/components/ProfileFields';
import { Button, IconButton, Progress, Screen } from '../src/components/ui';
import { saveLocation } from '../src/location';
import { useSession } from '../src/session';
import { C, T } from '../src/theme';

const STEPS = [
  { title: "Let's start with the basics", sub: 'This is how you will appear on Kindred.' },
  { title: 'Add your best photos', sub: 'Smile! Clear photos of your face work best.' },
  { title: 'Tell people about you', sub: 'What are you looking for?' },
  { title: 'What are you into?', sub: 'Pick interests to match with like-minded people.' },
  { title: 'A little more about you', sub: 'Optional — but profiles with details get more likes.' },
];

function Setup() {
  const { setProfile, logout, toast } = useSession();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [f, setF] = useState(emptyProfile);
  const [busy, setBusy] = useState(false);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));

  const valid = [
    f.name.trim() && Number(f.age) >= 18 && Number(f.age) <= 100 && f.gender && f.interestedIn,
    f.photos.length >= 1,
    true,
    true,
    true,
  ][step];
  const hint = ['Add your name, an age of 18+ and your gender', 'Add at least one photo'][step];

  const finish = async () => {
    setBusy(true);
    try {
      const r = await api('/me', { method: 'PUT', body: toPayload(f) });
      let p = r.profile;
      if (f.coords) p = (await saveLocation(f.coords).catch(() => null)) || p;
      setProfile(p);
      toast('Your profile is live 🎉', 'success');
      router.replace('/discover');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 10 }}>
        <IconButton icon={ArrowLeft} size={40} onPress={() => (step ? setStep(step - 1) : logout())} />
        <Progress value={((step + 1) / STEPS.length) * 100} style={{ flex: 1 }} />
        <Text style={[T.small, { fontWeight: '700' }]}>
          {step + 1}/{STEPS.length}
        </Text>
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text style={T.h1}>{STEPS[step].title}</Text>
          <Text style={[T.muted, { marginTop: 6, marginBottom: 24 }]}>{STEPS[step].sub}</Text>
          {step === 0 && <BasicsFields f={f} set={set} />}
          {step === 1 && <PhotoGrid photos={f.photos} onChange={(photos) => set({ photos })} />}
          {step === 2 && <AboutFields f={f} set={set} />}
          {step === 3 && <InterestFields f={f} set={set} />}
          {step === 4 && (
            <View style={{ gap: 24 }}>
              <WorkFields f={f} set={set} />
              <PromptFields f={f} set={set} />
            </View>
          )}
        </ScrollView>
        <View style={{ padding: 20, paddingBottom: insets.bottom + 16, borderTopWidth: 1, borderTopColor: C.border, gap: 8 }}>
          {!valid && <Text style={[T.small, { textAlign: 'center' }]}>{hint}</Text>}
          {step < STEPS.length - 1 ? (
            <Button size="lg" title="Continue" icon={ArrowRight} disabled={!valid} onPress={() => setStep(step + 1)} />
          ) : (
            <Button size="lg" title="Start matching" icon={Check} loading={busy} onPress={finish} />
          )}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

export default function SetupScreen() {
  return (
    <Gate need="setup">
      <Setup />
    </Gate>
  );
}
