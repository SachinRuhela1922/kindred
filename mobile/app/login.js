import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect } from 'expo-router';
import { Eye, EyeOff, Heart, Lock, Mail, MessageCircle, ShieldCheck, Sparkles } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authApi, EMAIL_RE, normEmail } from '../src/api';
import { Logo } from '../src/components/Gate';
import { Button, IconButton, Input } from '../src/components/ui';
import { useSession } from '../src/session';
import { C, GRAD, R, T } from '../src/theme';

const TITLES = {
  login: ['Welcome back', 'Log in to keep the sparks flying.'],
  signup: ['Create account', 'It takes less than a minute.'],
};

export default function Login() {
  const { email: signedIn, profile, login, loading, toast } = useSession();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (signedIn && !loading) return <Redirect href={profile ? '/discover' : '/setup'} />;

  const e = normEmail(email);
  const pwOk = password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
  const go = (m) => {
    setMode(m);
    setError('');
  };
  const run = async (fn) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    if (!EMAIL_RE.test(e)) return setError('Enter a valid email address');
    if (mode === 'signup' && !pwOk) return setError('Password needs 8+ characters with a letter and a number');
    if (mode === 'login' && !password) return setError('Enter your password');
    return run(async () => {
      const r = await authApi(mode === 'login' ? '/login' : '/signup', { email: e, password });
      if (mode === 'signup') toast('Welcome to Kindred!', 'success');
      await login(r.token, r.email);
    });
  };

  const [title, sub] = TITLES[mode];

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <LinearGradient colors={GRAD.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.hero, { paddingTop: insets.top + 24 }]}>
        <Logo size={34} light />
        <Text style={styles.heroTitle}>Find people who{'\n'}get you.</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          {[
            [Heart, 'Match'],
            [MessageCircle, 'Chat'],
            [ShieldCheck, 'Verified'],
          ].map(([Icon, label]) => (
            <View key={label} style={styles.heroPill}>
              <Icon size={14} color={C.white} />
              <Text style={{ color: C.white, fontWeight: '700', fontSize: 13 }}>{label}</Text>
            </View>
          ))}
        </View>
      </LinearGradient>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, marginTop: -28 }}>
        <ScrollView contentContainerStyle={[styles.card, { paddingBottom: insets.bottom + 30 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.tabs}>
            {['login', 'signup'].map((m) => (
              <Pressable key={m} onPress={() => go(m)} style={[styles.tab, mode === m && styles.tabOn]}>
                <Text style={{ fontWeight: '800', color: mode === m ? C.text : C.muted }}>{m === 'login' ? 'Log in' : 'Sign up'}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={T.h2}>{title}</Text>
          <Text style={[T.muted, { marginTop: 4, marginBottom: 22 }]}>{sub}</Text>

          <View style={{ gap: 14 }}>
            <Input icon={Mail} placeholder="Email address" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
            <Input
              icon={Lock}
              placeholder="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!show}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
              hint={mode === 'signup' ? 'At least 8 characters, with a letter and a number' : undefined}
              right={<IconButton icon={show ? EyeOff : Eye} size={32} bg="transparent" color={C.muted} onPress={() => setShow(!show)} />}
            />
          </View>

          {!!error && <Text style={styles.error}>{error}</Text>}

          <Button
            style={{ marginTop: 22 }}
            size="lg"
            icon={mode === 'signup' ? Sparkles : undefined}
            title={mode === 'login' ? 'Log in' : 'Create account'}
            loading={busy}
            onPress={submit}
          />
          <Text style={[T.small, { textAlign: 'center', marginTop: 18 }]}>By continuing you agree to our Terms and confirm you are 18 or older.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { paddingHorizontal: 26, paddingBottom: 56 },
  heroTitle: { color: C.white, fontSize: 34, fontWeight: '900', letterSpacing: -1, marginTop: 26, lineHeight: 40 },
  heroPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: R.full },
  card: { backgroundColor: C.bg, borderTopLeftRadius: 30, borderTopRightRadius: 30, padding: 24, flexGrow: 1 },
  tabs: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: R.full, padding: 4, marginBottom: 22 },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: R.full },
  tabOn: { backgroundColor: C.bg, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  error: { color: C.danger, backgroundColor: C.dangerSoft, padding: 12, borderRadius: R.md, marginTop: 16, fontWeight: '600', overflow: 'hidden' },
});
