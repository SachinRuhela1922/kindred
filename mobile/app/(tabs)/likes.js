import { memo, useCallback, useEffect, useState } from 'react';
import { RefreshControl, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import Animated, { FadeIn, ZoomIn, ZoomOut } from 'react-native-reanimated';
import { Heart, MapPin, Send, Sparkles, Star, X } from 'lucide-react-native';
import { api, mediaUrl } from '../../src/api';
import { MatchModal } from '../../src/components/Profile';
import { Button, Empty, Header, Loader, Press, Screen, Segmented, VerifiedBadge, tap } from '../../src/components/ui';
import { timeAgo } from '../../src/format';
import { useSession } from '../../src/session';
import { C, GRAD, R, shadow } from '../../src/theme';

const Tile = memo(function Tile({ item, width, onAct, sent }) {
  const p = item.profile;
  return (
    <Animated.View entering={ZoomIn.springify().damping(16)} exiting={ZoomOut.duration(180)} style={{ width }}>
      <Press haptic={false} scale={0.97} onPress={() => router.push('/u/' + encodeURIComponent(p.email))} style={[styles.tile, { height: width * 1.4 }]}>
        <Image source={{ uri: mediaUrl(p.photos[0]?.url, 540) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} recyclingKey={p.email} />
        <LinearGradient colors={['rgba(0,0,0,0.25)', 'transparent', 'transparent', 'rgba(0,0,0,0.85)']} locations={[0, 0.2, 0.5, 1]} style={StyleSheet.absoluteFill} />
        <View style={styles.topRow}>
          {item.super ? (
            <View style={[styles.chip, { backgroundColor: C.sky }]}>
              <Star size={11} color={C.white} fill={C.white} />
              <Text style={styles.chipText}>{sent ? 'Super Liked' : 'Super Like'}</Text>
            </View>
          ) : p.compatibility != null ? (
            <View style={[styles.chip, { backgroundColor: 'rgba(255,255,255,0.92)' }]}>
              <Sparkles size={11} color={C.primary} />
              <Text style={[styles.chipText, { color: C.primary }]}>{p.compatibility}%</Text>
            </View>
          ) : (
            <View />
          )}
          {p.online && <View style={styles.dot} />}
        </View>
        <View style={styles.info}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text style={styles.name} numberOfLines={1}>
              {p.name}
              {p.age != null && <Text style={{ fontWeight: '500' }}>{`, ${p.age}`}</Text>}
            </Text>
            {p.verified && <VerifiedBadge size={15} />}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            {p.distanceKm != null && <MapPin size={11} color="rgba(255,255,255,0.8)" />}
            <Text style={styles.sub} numberOfLines={1}>
              {p.distanceKm != null ? `${p.distanceKm} km · ` : ''}
              {timeAgo(item.at)}
            </Text>
          </View>
        </View>
      </Press>
      {!sent && (
        <View style={styles.actions}>
          <Press onPress={() => onAct(item, 'pass')} scale={0.85} style={[styles.round, { backgroundColor: C.bg }]}>
            <X size={20} color="#ff4458" strokeWidth={3} />
          </Press>
          <Press onPress={() => onAct(item, 'like')} scale={0.85} style={styles.round}>
            <LinearGradient colors={GRAD.brand} style={[StyleSheet.absoluteFill, { borderRadius: 22 }]} />
            <Heart size={20} color={C.white} fill={C.white} />
          </Press>
        </View>
      )}
    </Animated.View>
  );
});

export default function Likes() {
  const { setLikesCount, toast, socket } = useSession();
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState('in');
  const [data, setData] = useState(null);
  const [sent, setSent] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [match, setMatch] = useState(null);
  const tileW = (width - 16 * 2 - 12) / 2;

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([api('/likes'), api('/likes/sent')]);
    setData(a);
    setSent(b.items);
    setLikesCount(a.count);
  }, [setLikesCount]);
  useFocusEffect(
    useCallback(() => {
      load().catch(() => setData((d) => d || { count: 0, items: [] }));
    }, [load])
  );

  // Live updates: new likes slide in, rewound likes and new matches slide out
  useEffect(() => {
    if (!socket) return;
    const drop = (email) => setData((d) => (d ? { ...d, items: d.items.filter((x) => x.profile.email !== email), count: d.items.filter((x) => x.profile.email !== email).length } : d));
    const onLike = (l) => {
      if (!l.profile) return;
      setData((d) => {
        if (!d) return d;
        const items = [{ super: l.super, at: l.at, profile: l.profile }, ...d.items.filter((x) => x.profile.email !== l.profile.email)];
        return { ...d, items, count: items.length };
      });
    };
    const onRemoved = ({ email }) => drop(email);
    const onMatch = ({ profile }) => {
      if (!profile) return;
      drop(profile.email);
      setSent((s) => s?.filter((x) => x.profile.email !== profile.email));
    };
    socket.on('like:new', onLike);
    socket.on('like:removed', onRemoved);
    socket.on('match:new', onMatch);
    return () => {
      socket.off('like:new', onLike);
      socket.off('like:removed', onRemoved);
      socket.off('match:new', onMatch);
    };
  }, [socket]);

  const act = useCallback(
    async (item, action) => {
      const email = item.profile.email;
      tap();
      setData((d) => ({ ...d, count: d.count - 1, items: d.items.filter((x) => x.profile.email !== email) }));
      setLikesCount((c) => Math.max(0, c - 1));
      try {
        const r = await api('/swipe', { method: 'POST', body: { to: email, action } });
        if (r.matched && r.profile) setMatch(r.profile);
      } catch (err) {
        toast(err.message, 'error');
        load().catch(() => {});
      }
    },
    [load, setLikesCount, toast]
  );

  const list = tab === 'in' ? data?.items : sent;
  const supers = data?.items.filter((x) => x.super).length || 0;

  return (
    <Screen>
      <Header large title="Likes" subtitle={data ? (data.count ? `${data.count} ${data.count === 1 ? 'person likes' : 'people like'} you` : 'Your likes live here') : ' '} />
      <Segmented
        style={{ marginHorizontal: 16, marginBottom: 12 }}
        value={tab}
        onChange={setTab}
        options={[
          ['in', `Likes you${data?.count ? ` · ${data.count}` : ''}`, Heart],
          ['sent', 'You liked', Send],
        ]}
      />
      {!data ? (
        <Loader />
      ) : (
        <Animated.FlatList
          key={tab}
          data={list}
          keyExtractor={(x) => x.profile.email}
          numColumns={2}
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 14, paddingBottom: 30, flexGrow: 1 }}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => (setRefreshing(true), await load().catch(() => {}), setRefreshing(false))} tintColor={C.primary} colors={[C.primary]} />}
          ListHeaderComponent={
            tab === 'in' && data.count > 0 ? (
              <Animated.View entering={FadeIn}>
                <LinearGradient colors={GRAD.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
                  <View style={styles.heroIcon}>
                    <Heart size={22} color={C.primary} fill={C.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: C.white, fontWeight: '900', fontSize: 16 }}>Like them back to match</Text>
                    <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: 13 }}>{supers ? `${supers} Super Like${supers === 1 ? '' : 's'} waiting ⭐` : "It's an instant match — then start chatting"}</Text>
                  </View>
                </LinearGradient>
              </Animated.View>
            ) : null
          }
          ListEmptyComponent={
            tab === 'in' ? (
              <Empty icon={Heart} title="No likes yet" text="Add more photos and answer a prompt — people who like you will show up here instantly." action={<Button variant="outline" title="Improve my profile" onPress={() => router.push('/edit')} />} />
            ) : (
              <Empty icon={Send} title="You haven't liked anyone yet" text="Profiles you like show up here until you match." action={<Button title="Start swiping" onPress={() => router.push('/discover')} />} />
            )
          }
          renderItem={({ item }) => <Tile item={item} width={tileW} sent={tab === 'sent'} onAct={act} />}
        />
      )}
      <MatchModal person={match} onClose={() => setMatch(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: R.lg, overflow: 'hidden', backgroundColor: C.soft2 },
  topRow: { position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: R.full },
  chipText: { color: C.white, fontWeight: '800', fontSize: 11 },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: C.online, borderWidth: 2, borderColor: C.white },
  info: { position: 'absolute', left: 12, right: 12, bottom: 30 },
  name: { color: C.white, fontWeight: '800', fontSize: 16, flexShrink: 1 },
  sub: { color: 'rgba(255,255,255,0.8)', fontSize: 12, flexShrink: 1 },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 14, marginTop: -22 },
  round: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', ...shadow },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: R.lg, marginBottom: 2 },
  heroIcon: { width: 42, height: 42, borderRadius: 21, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
});
