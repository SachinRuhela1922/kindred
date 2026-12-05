import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect } from 'expo-router';
import { ArrowLeft, Eye, EyeOff, Heart, Lock, Mail, MessageCircle, ShieldCheck, Sparkles } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { authApi, EMAIL_RE, normEmail } from '../src/api';
import { Logo } from '../src/components/Gate';
import { Button, IconButton, Input } from '../src/components/ui';
import { useSession } from '../src/session';
import { C, GRAD, R, T } from '../src/theme';

function OtpBoxes({ value, onChange, onDone }) {
  const ref = useRef(null);
  return (
    <Pressable onPress={() => ref.current?.focus()} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
      {Array.from({ length: 6 }).map((_, i) => {
        const active = i === value.length;
        return (
          <View key={i} style={[styles.otpBox, active && { borderColor: C.primary, backgroundColor: C.bg }, !!value[i] && { borderColor: C.text }]}>
            <Text style={{ fontSize: 24, fontWeight: '800', color: C.text }}>{value[i] || ''}</Text>
          </View>
        );
      })}
      <TextInput
        ref={ref}
        value={value}
        autoFocus
        onChangeText={(t) => {
          const d = t.replace(/\D/g, '').slice(0, 6);
          onChange(d);
          if (d.length === 6) onDone?.(d);
        }}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={6}
        style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }}
      />
    </Pressable>
  );
}

const TITLES = {
  login: ['Welcome back', 'Log in to keep the sparks flying.'],
  signup: ['Create account', 'It takes less than a minute.'],
  verify: ['Verify your email', 'Enter the 6-digit code we sent to'],
  forgot: ['Forgot password?', "Enter your email and we'll send you a reset code."],
  reset: ['New password', 'Enter the code we sent to'],
};

export default function Login() {
  const { email: signedIn, profile, login, loading, toast } = useSession();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [purpose, setPurpose] = useState('signup');

  useEffect(() => {
    if (!cooldown) return;
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  if (signedIn && !loading) return <Redirect href={profile ? '/discover' : '/setup'} />;

  const e = normEmail(email);
  const pwOk = password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
  const go = (m) => {
    setMode(m);
    setError('');
    setCode('');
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
    if (mode === 'login')
      return run(async () => {
        try {
          const r = await authApi('/login', { email: e, password });
          await login(r.token, r.email);
        } catch (err) {
          if (err.code !== 'NEED_VERIFY') throw err;
          setPurpose('signup');
          go('verify');
          setCooldown(60);
          toast('Check your inbox for a verification code');
        }
      });
    if (mode === 'signup') {
      if (!pwOk) return setError('Password needs 8+ characters with a letter and a number');
      return run(async () => {
        await authApi('/signup', { email: e, password });
        setPurpose('signup');
        go('verify');
        setCooldown(60);
      });
    }
    if (mode === 'forgot')
      return run(async () => {
        await authApi('/forgot', { email: e });
        setPurpose('reset');
        setPassword('');
        go('reset');
        setCooldown(60);
      });
  };

  const verify = (c = code) => {
    if (c.length !== 6) return setError('Enter the 6-digit code');
    if (mode === 'reset' && !pwOk) return setError('Password needs 8+ characters with a letter and a number');
    run(async () => {
      const r = mode === 'reset' ? await authApi('/reset', { email: e, code: c, password }) : await authApi('/verify', { email: e, code: c });
      toast(mode === 'reset' ? 'Password updated' : 'Email verified — welcome!', 'success');
      await login(r.token, r.email);
    });
  };
  const resend = () =>
    run(async () => {
      await authApi('/resend', { email: e, purpose });
      setCooldown(60);
      toast('A new code is on its way', 'success');
    });

  const [title, sub] = TITLES[mode];
  const codeStep = mode === 'verify' || mode === 'reset';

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
          {mode !== 'login' && mode !== 'signup' && <IconButton icon={ArrowLeft} size={40} onPress={() => go('login')} style={{ marginBottom: 6 }} />}
          {(mode === 'login' || mode === 'signup') && (
            <View style={styles.tabs}>
              {['login', 'signup'].map((m) => (
                <Pressable key={m} onPress={() => go(m)} style={[styles.tab, mode === m && styles.tabOn]}>
                  <Text style={{ fontWeight: '800', color: mode === m ? C.text : C.muted }}>{m === 'login' ? 'Log in' : 'Sign up'}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <Text style={T.h2}>{title}</Text>
          <Text style={[T.muted, { marginTop: 4, marginBottom: 22 }]}>
            {sub}
            {codeStep && <Text style={{ fontWeight: '700', color: C.text }}> {e}</Text>}
          </Text>

          {!codeStep && (
            <View style={{ gap: 14 }}>
              <Input icon={Mail} placeholder="Email address" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="emailAddress" />
              {mode !== 'forgot' && (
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
              )}
              {mode === 'login' && (
                <Text onPress={() => go('forgot')} style={{ color: C.primary, fontWeight: '700', alignSelf: 'flex-end' }}>
                  Forgot password?
                </Text>
              )}
            </View>
          )}

          {codeStep && (
            <View style={{ gap: 16 }}>
              <OtpBoxes value={code} onChange={setCode} onDone={mode === 'verify' ? verify : undefined} />
              {mode === 'reset' && <Input icon={Lock} placeholder="New password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" hint="At least 8 characters, with a letter and a number" />}
              <Text style={[T.small, { textAlign: 'center' }]}>Can't find the email? Check your Spam folder too.</Text>
              <Text style={[T.muted, { textAlign: 'center' }]}>
                Didn't get it?{' '}
                {cooldown ? (
                  <Text style={{ fontWeight: '700' }}>Resend in {cooldown}s</Text>
                ) : (
                  <Text onPress={resend} style={{ color: C.primary, fontWeight: '800' }}>
                    Resend code
                  </Text>
                )}
              </Text>
            </View>
          )}

          {!!error && <Text style={styles.error}>{error}</Text>}

          <Button
            style={{ marginTop: 22 }}
            size="lg"
            icon={mode === 'signup' ? Sparkles : undefined}
            title={{ login: 'Log in', signup: 'Create account', forgot: 'Send reset code', verify: 'Verify', reset: 'Update password' }[mode]}
            loading={busy}
            onPress={codeStep ? () => verify() : submit}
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
  otpBox: { flex: 1, height: 58, borderRadius: R.md, borderWidth: 1.5, borderColor: C.border, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  error: { color: C.danger, backgroundColor: C.dangerSoft, padding: 12, borderRadius: R.md, marginTop: 16, fontWeight: '600', overflow: 'hidden' },
});
