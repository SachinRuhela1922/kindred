import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { BadgeCheck, Ban, Eye, Flag, Lock, MapPin, PhoneCall, ShieldCheck, Users, Video, Wallet } from 'lucide-react-native';
import Gate from '../src/components/Gate';
import { Button, Header, Row, Screen, Section } from '../src/components/ui';
import { C, GRAD, R, T } from '../src/theme';

const TIPS = [
  [Lock, 'Protect your personal info', 'Never share your home address, bank details, OTPs or passwords — even with a match you trust.'],
  [Wallet, 'Never send money', 'If someone asks for money, gift cards or crypto for any reason, it is a scam. Report them.'],
  [Video, 'Video chat before you meet', 'A quick video call in the app helps confirm someone is who they say they are.'],
  [Users, 'Meet in public', 'For first dates, choose busy public places and tell a friend where you will be.'],
  [MapPin, 'Arrange your own transport', 'Stay in control of how you get to and from the date.'],
  [Eye, 'Trust your instincts', "If something feels off, it's okay to leave, unmatch or block at any time."],
];

function Safety() {
  return (
    <Screen>
      <Header back title="Safety center" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
        <LinearGradient colors={GRAD.green} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <ShieldCheck size={40} color={C.white} />
          <Text style={{ color: C.white, fontSize: 24, fontWeight: '900', marginTop: 10 }}>Your safety comes first</Text>
          <Text style={{ color: 'rgba(255,255,255,0.9)', marginTop: 4 }}>Kindred has tools to help you date with confidence.</Text>
        </LinearGradient>
        <Section title="Tools">
          <Row icon={BadgeCheck} iconColor={C.sky} iconBg={C.skySoft} title="Photo verification" subtitle="Get the blue badge" onPress={() => router.push('/verify')} />
          <Row icon={Lock} title="Privacy controls" subtitle="Hide age, distance, online status, go incognito" onPress={() => router.push('/settings')} />
          <Row icon={Ban} title="Block" subtitle="Blocked people can't see or message you" onPress={() => router.push('/settings')} />
          <Row icon={Flag} title="Report" subtitle="Report from any profile or chat — it's anonymous" chevron={false} />
        </Section>
        <Section title="Dating safety tips">
          <View style={{ padding: 16, gap: 16 }}>
            {TIPS.map(([Icon, title, text]) => (
              <View key={title} style={{ flexDirection: 'row', gap: 12 }}>
                <View style={styles.tipIcon}>
                  <Icon size={20} color={C.success} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '800', fontSize: 15 }}>{title}</Text>
                  <Text style={T.muted}>{text}</Text>
                </View>
              </View>
            ))}
          </View>
        </Section>
        <View style={styles.sos}>
          <PhoneCall size={20} color={C.danger} />
          <Text style={{ flex: 1, color: '#9f1239' }}>
            <Text style={{ fontWeight: '800' }}>In an emergency </Text>call your local emergency number (112 in India) right away.
          </Text>
        </View>
        <Button style={{ marginTop: 16 }} variant="outline" title="Contact our safety team" onPress={() => router.push('/help')} />
      </ScrollView>
    </Screen>
  );
}

export default function SafetyScreen() {
  return (
    <Gate need="profile">
      <Safety />
    </Gate>
  );
}

const styles = StyleSheet.create({
  hero: { padding: 22, borderRadius: R.xl },
  tipIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: C.successSoft, alignItems: 'center', justifyContent: 'center' },
  sos: { flexDirection: 'row', gap: 10, marginTop: 20, padding: 16, borderRadius: R.lg, backgroundColor: C.dangerSoft },
});
