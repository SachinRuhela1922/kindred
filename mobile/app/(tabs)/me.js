import { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { BadgeCheck, BarChart3, Bell, Bookmark, Eye, Headphones, Heart, Pencil, Settings, ShieldCheck, Star, Zap } from 'lucide-react-native';
import { api } from '../../src/api';
import { Avatar, Button, CountBadge, IconButton, Press, Progress, Row, Screen, Section, VerifiedBadge } from '../../src/components/ui';
import { useSession } from '../../src/session';
import { C, GRAD, R, T } from '../../src/theme';

function strength(p) {
  const checks = [p.photos.length >= 1, p.photos.length >= 3, p.photos.length >= 5, !!p.bio, p.bio?.length > 60, p.interests.length >= 3, !!p.lookingFor, !!(p.jobTitle || p.company), !!p.school, p.prompts.length >= 1, p.prompts.length >= 2, p.verified, !!p.hasLocation, !!p.height];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

export default function Me() {
  const { profile: p, setProfile, notifUnread, likesCount, toast } = useSession();
  const [now, setNow] = useState(Date.now());
  const [boosting, setBoosting] = useState(false);
  const [quota, setQuota] = useState(null);
  useFocusEffect(
    useCallback(() => {
      api('/quota')
        .then(setQuota)
        .catch(() => {});
    }, [])
  );
  const score = strength(p);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const boosted = p.boostUntil && new Date(p.boostUntil) > now;
  const readyAt = !boosted && p.boostReadyAt && new Date(p.boostReadyAt) > now ? new Date(p.boostReadyAt) : null;
  const boost = async () => {
    setBoosting(true);
    try {
      const r = await api('/boost', { method: 'POST' });
      setProfile(r.profile);
      toast("Boost on ⚡ You're shown first for 30 minutes", 'success');
    } catch (err) {
      toast(err.message);
    } finally {
      setBoosting(false);
    }
  };
  const vStatus = p.verification?.status;

  return (
    <Screen>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
          <IconButton icon={Bell} size={42} badge={notifUnread > 0} onPress={() => router.push('/notifications')} />
          <IconButton icon={Settings} size={42} onPress={() => router.push('/settings')} />
        </View>
        <View style={{ alignItems: 'center', gap: 8, marginTop: -6 }}>
          <Press onPress={() => router.push('/u/' + encodeURIComponent(p.email))} scale={0.97}>
            <Avatar uri={p.photos[0]?.url} name={p.name} size={124} ring />
            <View style={styles.editFab}>
              <Pencil size={16} color={C.white} />
            </View>
          </Press>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
            <Text style={T.h2}>
              {p.name}, {p.age}
            </Text>
            {p.verified && <VerifiedBadge size={22} />}
          </View>
          <Text style={T.muted}>{p.city || 'Add your city'}</Text>
        </View>

        <View style={styles.strength}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
            <Text style={{ fontWeight: '800' }}>Profile strength</Text>
            <Text style={{ fontWeight: '900', color: C.primary }}>{score}%</Text>
          </View>
          <Progress value={score} />
          <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
            <Button style={{ flex: 1 }} size="sm" icon={Pencil} title="Edit profile" onPress={() => router.push('/edit')} />
            <Button style={{ flex: 1 }} size="sm" variant="outline" icon={Eye} title="Preview" onPress={() => router.push('/u/' + encodeURIComponent(p.email))} />
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          {[
            [Star, C.sky, quota?.supersLeft ?? '–', 'Super Likes today', () => router.push('/discover')],
            [Heart, C.primary, likesCount, 'Likes you', () => router.push('/likes')],
            [Zap, C.violet, boosted ? 'ON' : readyAt ? '⏳' : '1', boosted ? 'Boost active' : 'Free Boost', () => router.push('/discover')],
          ].map(([Icon, color, n, label, go]) => (
            <Press key={label} onPress={go} style={styles.stat}>
              <Icon size={22} color={color} fill={color} />
              <Text style={{ fontSize: 20, fontWeight: '900', marginTop: 4 }}>{n}</Text>
              <Text style={T.small}>{label}</Text>
            </Press>
          ))}
        </View>

        <LinearGradient colors={GRAD.violet} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.boost}>
          <View style={styles.boostIcon}>
            <Zap size={24} color={C.violet} fill={C.violet} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: C.white, fontSize: 17, fontWeight: '900' }}>{boosted ? "You're boosted ⚡" : 'Boost your profile'}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.88)', fontSize: 13 }}>
              {boosted
                ? `Shown first in Discover · ${Math.max(1, Math.round((new Date(p.boostUntil) - now) / 60000))} min left`
                : readyAt
                  ? `Next free Boost at ${readyAt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`
                  : 'Be seen first for 30 minutes — free'}
            </Text>
          </View>
          {!boosted && !readyAt && <Button full={false} size="sm" variant="outline" title="Boost" loading={boosting} onPress={boost} style={{ backgroundColor: C.white, borderColor: C.white }} textStyle={{ color: C.violet }} />}
        </LinearGradient>

        <Section>
          <Row
            icon={BadgeCheck}
            iconColor={C.sky}
            iconBg={C.skySoft}
            title={p.verified ? 'Verified' : vStatus === 'pending' ? 'Verification in review' : 'Get verified'}
            subtitle={p.verified ? 'You have the blue badge' : 'Prove it is really you with a selfie'}
            onPress={() => router.push('/verify')}
          />
          <Row icon={BarChart3} iconColor={C.violet} iconBg={C.violetSoft} title="Insights" subtitle="Views, likes and matches" onPress={() => router.push('/insights')} />
          <Row icon={Bookmark} iconColor={C.primary} iconBg={C.primarySoft} title="Favorites" subtitle="Profiles you saved" onPress={() => router.push('/favorites')} />
          <Row icon={Bell} iconColor={C.gold} iconBg={C.goldSoft} title="Notifications" right={<CountBadge n={notifUnread} />} onPress={() => router.push('/notifications')} />
        </Section>
        <Section>
          <Row icon={ShieldCheck} iconColor={C.success} iconBg={C.successSoft} title="Safety center" onPress={() => router.push('/safety')} />
          <Row icon={Headphones} title="Help & feedback" onPress={() => router.push('/help')} />
          <Row icon={Settings} title="Settings" onPress={() => router.push('/settings')} />
        </Section>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  editFab: { position: 'absolute', right: 4, bottom: 4, width: 36, height: 36, borderRadius: 18, backgroundColor: C.primary, borderWidth: 3, borderColor: C.bg, alignItems: 'center', justifyContent: 'center' },
  strength: { marginTop: 20, padding: 16, borderRadius: R.lg, backgroundColor: C.soft },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 14, borderRadius: R.lg, borderWidth: 1, borderColor: C.border },
  boost: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: R.lg, marginTop: 14 },
  boostIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
});
