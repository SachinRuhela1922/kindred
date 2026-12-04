import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Eye, Heart, Lightbulb, MessageCircle, Sparkles, Star, Users } from 'lucide-react-native';
import Gate from '../src/components/Gate';
import { api } from '../src/api';
import { Avatar, Button, Chip, Header, Loader, Progress, Screen } from '../src/components/ui';
import { C, GRAD, R, T } from '../src/theme';

function Bars({ series, colors }) {
  const max = Math.max(1, ...series.map((s) => s.n));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 110, gap: 2 }}>
      {series.map((s) => (
        <View key={s.day} style={{ flex: 1, height: '100%', justifyContent: 'flex-end' }}>
          {s.n ? <LinearGradient colors={colors} style={{ height: `${Math.max(4, (s.n / max) * 100)}%`, borderTopLeftRadius: 4, borderTopRightRadius: 4 }} /> : <View style={{ height: 3, backgroundColor: C.soft2, borderRadius: 2 }} />}
        </View>
      ))}
    </View>
  );
}

function Insights() {
  const [days, setDays] = useState(30);
  const [d, setD] = useState(null);
  useEffect(() => {
    setD(null);
    api('/insights?days=' + days)
      .then(setD)
      .catch(() => {});
  }, [days]);

  const stats = d && [
    [Eye, C.sky, d.totals.views, 'Profile views'],
    [Heart, C.primary, d.totals.likesReceived, 'Likes received'],
    [Sparkles, C.gold, d.totals.matches, 'Matches'],
    [Star, C.sky, d.totals.superLikesReceived, 'Super Likes'],
    [MessageCircle, C.success, d.totals.messagesReceived, 'Messages in'],
    [Users, C.violet, d.totals.uniqueViewers, 'Unique viewers'],
  ];
  return (
    <Screen>
      <Header back title="Insights" subtitle="How your profile is doing" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {[7, 30, 90].map((n) => (
            <Chip key={n} small label={`${n} days`} selected={days === n} onPress={() => setDays(n)} />
          ))}
        </View>
        {!d ? (
          <Loader />
        ) : (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {stats.map(([Icon, color, n, label]) => (
                <View key={label} style={styles.stat}>
                  <Icon size={20} color={color} />
                  <Text style={{ fontSize: 24, fontWeight: '900', marginTop: 6 }}>{n}</Text>
                  <Text style={T.small}>{label}</Text>
                </View>
              ))}
            </View>
            {[
              ['Profile views', d.series.views, GRAD.sky],
              ['Likes received', d.series.likes, GRAD.brand],
              ['New matches', d.series.matches, GRAD.gold],
            ].map(([title, s, colors]) => (
              <View key={title} style={styles.box}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 14 }}>
                  <Text style={T.h3}>{title}</Text>
                  <Text style={T.muted}>{s.reduce((a, b) => a + b.n, 0)} total</Text>
                </View>
                <Bars series={s} colors={colors} />
              </View>
            ))}
            <View style={styles.box}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
                <Text style={T.h3}>Who viewed you</Text>
              </View>
              {d.viewers.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
                  {d.viewers.map((v) => (
                    <Pressable key={v.email} onPress={() => router.push('/u/' + encodeURIComponent(v.email))} style={{ alignItems: 'center', width: 70, gap: 4 }}>
                      <Avatar uri={v.photos[0]?.url} name={v.name} size={60} />
                      <Text style={{ fontSize: 12, fontWeight: '600' }} numberOfLines={1}>
                        {v.name}
                      </Text>
                    </Pressable>
                  ))}
                </ScrollView>
              ) : (
                <Text style={T.muted}>No views in this period yet.</Text>
              )}
            </View>
            <View style={styles.box}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 }}>
                <Text style={T.h3}>Profile strength</Text>
                <Text style={{ fontWeight: '900', color: C.primary }}>{d.profileStrength}%</Text>
              </View>
              <Progress value={d.profileStrength} />
              {d.tips.map((t) => (
                <View key={t} style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                  <Lightbulb size={18} color={C.gold} />
                  <Text style={[T.body, { flex: 1 }]}>{t}</Text>
                </View>
              ))}
              <Button style={{ marginTop: 16 }} variant="outline" title="Improve my profile" onPress={() => router.push('/edit')} />
            </View>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

export default function InsightsScreen() {
  return (
    <Gate need="profile">
      <Insights />
    </Gate>
  );
}

const styles = StyleSheet.create({
  stat: { width: '31.5%', flexGrow: 1, padding: 14, borderRadius: R.lg, borderWidth: 1, borderColor: C.border },
  box: { padding: 18, borderRadius: R.lg, borderWidth: 1, borderColor: C.border },
});
