import { useEffect, useRef } from 'react';
import { Animated, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect } from 'expo-router';
import { Flame, Ban, WifiOff } from 'lucide-react-native';
import { API_URL } from '../api';
import { useSession } from '../session';
import { Button, Screen } from './ui';
import { C, GRAD, T } from '../theme';

export function Logo({ size = 28, light }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <LinearGradient colors={light ? ['#fff', '#fff'] : GRAD.brand} style={{ width: size * 1.25, height: size * 1.25, borderRadius: size * 0.4, alignItems: 'center', justifyContent: 'center' }}>
        <Flame size={size * 0.8} color={light ? C.primary : C.white} fill={light ? C.primary : C.white} />
      </LinearGradient>
      <Text style={{ fontSize: size, fontWeight: '900', letterSpacing: -1, color: light ? C.white : C.text }}>kindred</Text>
    </View>
  );
}

export function Splash() {
  const v = useRef(new Animated.Value(0.85)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1.05, duration: 600, useNativeDriver: true }), Animated.timing(v, { toValue: 0.9, duration: 600, useNativeDriver: true })]));
    a.start();
    return () => a.stop();
  }, [v]);
  return (
    <LinearGradient colors={GRAD.brand} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ transform: [{ scale: v }] }}>
        <Flame size={84} color={C.white} fill={C.white} />
      </Animated.View>
    </LinearGradient>
  );
}

function Message({ icon: Icon, title, text, actions }) {
  return (
    <Screen style={{ justifyContent: 'center', padding: 28, gap: 14 }}>
      <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: C.primarySoft, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
        <Icon size={36} color={C.primary} />
      </View>
      <Text style={[T.h2, { textAlign: 'center' }]}>{title}</Text>
      <Text style={[T.muted, { textAlign: 'center', marginBottom: 10 }]}>{text}</Text>
      {actions}
    </Screen>
  );
}

/**
 * Decides what the user may see:
 *  need="profile" → logged in with a finished profile (main app)
 *  need="setup"   → logged in, no profile yet
 */
export default function Gate({ need, children }) {
  const { email, profile, loading, blocked, netError, retry, logout } = useSession();

  if (!email && !loading) return <Redirect href="/login" />;
  if (loading) return <Splash />;
  if (blocked)
    return (
      <Message
        icon={Ban}
        title={blocked === 'deleted' ? 'Account deleted' : 'Account suspended'}
        text={blocked === 'deleted' ? 'This account has been deleted.' : 'Your account was suspended for breaking our community guidelines. Contact support if you think this is a mistake.'}
        actions={<Button title="Log out" variant="outline" onPress={logout} />}
      />
    );
  if (netError)
    return (
      <Message
        icon={WifiOff}
        title="Can't reach Kindred"
        text={`Server: ${API_URL}\n\nMake sure the backend is running and your phone and computer are on the same Wi-Fi.`}
        actions={
          <View style={{ gap: 10 }}>
            <Button title="Try again" onPress={retry} />
            <Button title="Log out" variant="outline" onPress={logout} />
          </View>
        }
      />
    );
  if (need === 'profile' && !profile) return <Redirect href="/setup" />;
  if (need === 'setup' && profile) return <Redirect href="/discover" />;
  return children;
}
