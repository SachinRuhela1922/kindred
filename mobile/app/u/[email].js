import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Ban, Bookmark, ChevronLeft, Flag, Heart, MessageCircle, MoreHorizontal, Star, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '../../src/api';
import { emit } from '../../src/events';
import Gate from '../../src/components/Gate';
import { blockPerson, CompatRing, MatchModal, NameLine, PhotoCarousel, ProfileBody, ReportSheet } from '../../src/components/Profile';
import { ActionSheet, Button, IconButton, Loader, Press, Screen, tap } from '../../src/components/ui';
import { lastSeenText } from '../../src/format';
import { useSession } from '../../src/session';
import { C, GRAD, R, shadow, T } from '../../src/theme';

function ProfileView() {
  const { email: raw, from } = useLocalSearchParams();
  const fromDeck = from === 'deck';
  const email = decodeURIComponent(String(raw)).toLowerCase();
  const { email: me, online, toast } = useSession();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [p, setP] = useState(null);
  const [rel, setRel] = useState(null);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [match, setMatch] = useState(null);

  useEffect(() => {
    api('/profiles/' + encodeURIComponent(email))
      .then((r) => {
        setP(r.profile);
        setRel(r.relation);
      })
      .catch((err) => {
        toast(err.message, 'error');
        router.back();
      });
  }, [email, toast]);

  if (!p) return <Loader style={{ marginTop: 200 }} />;
  const self = email === me;
  const matched = rel?.status === 'matched';

  const swipe = async (action) => {
    tap();
    if (fromDeck) {
      // Discover throws the card and saves the swipe (and shows the match screen)
      router.back();
      emit('deck:swipe', { email, action });
      return;
    }
    try {
      const r = await api('/swipe', { method: 'POST', body: { to: email, action } });
      if (r.matched && r.profile) setMatch(r.profile);
      else {
        toast(action === 'pass' ? 'Passed' : action === 'super' ? `Super Like sent to ${p.name} ⭐` : `You liked ${p.name}`, action === 'pass' ? 'info' : 'success');
        router.back();
      }
      setRel((x) => ({ ...x, status: action === 'pass' ? 'passed' : 'liked' }));
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  const toggleFav = async () => {
    tap();
    const fav = !rel.favorite;
    setRel({ ...rel, favorite: fav });
    try {
      if (fav) await api('/favorites', { method: 'POST', body: { email } });
      else await api('/favorites/' + encodeURIComponent(email), { method: 'DELETE' });
      toast(fav ? 'Saved to favorites' : 'Removed from favorites');
    } catch (err) {
      setRel({ ...rel, favorite: !fav });
      toast(err.message, 'error');
    }
  };
  const block = async () => {
    try {
      await blockPerson(p, toast);
      router.back();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const isOnline = p.online || online.has(email);
  return (
    <Screen edges={[]}>
      <ScrollView contentContainerStyle={{ paddingBottom: 130 }} showsVerticalScrollIndicator={false}>
        <PhotoCarousel photos={p.photos} height={height * 0.62}>
          <LinearGradient colors={['rgba(0,0,0,0.35)', 'transparent']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 120 }} pointerEvents="none" />
          <LinearGradient colors={['transparent', 'rgba(0,0,0,0.8)']} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 180 }} pointerEvents="none" />
          <View style={styles.photoInfo} pointerEvents="none">
            <NameLine p={p} light size={32} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
              {isOnline ? (
                <View style={styles.onlineTag}>
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.white }} />
                  <Text style={{ color: C.white, fontWeight: '800', fontSize: 12 }}>Active now</Text>
                </View>
              ) : (
                !!p.lastSeen && <Text style={{ color: 'rgba(255,255,255,0.85)', fontWeight: '600' }}>{lastSeenText(p.lastSeen)}</Text>
              )}
            </View>
          </View>
        </PhotoCarousel>
        <View style={[styles.topBar, { top: insets.top + 8 }]}>
          <IconButton icon={ChevronLeft} size={42} bg="rgba(0,0,0,0.35)" color={C.white} iconSize={26} onPress={() => router.back()} />
          {!self && (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <IconButton icon={Bookmark} size={42} bg="rgba(0,0,0,0.35)" color={C.white} fill={rel?.favorite ? C.white : undefined} onPress={toggleFav} />
              <IconButton icon={MoreHorizontal} size={42} bg="rgba(0,0,0,0.35)" color={C.white} onPress={() => setMenu(true)} />
            </View>
          )}
        </View>

        <View style={{ padding: 16, gap: 14 }}>
          {rel?.superLikedYou && (
            <View style={[styles.banner, { backgroundColor: C.skySoft }]}>
              <Star size={20} color={C.sky} fill={C.sky} />
              <Text style={{ flex: 1, fontWeight: '700', color: '#0369a1' }}>{p.name} Super Liked you! Like back to match instantly.</Text>
            </View>
          )}
          {!self && p.compatibility != null && (
            <View style={[styles.banner, { backgroundColor: C.primarySoft }]}>
              <CompatRing score={p.compatibility} size={58} />
              <View style={{ flex: 1 }}>
                <Text style={[T.h3]}>Compatibility</Text>
                <Text style={T.muted}>{p.sharedInterests?.length ? `You both like ${p.sharedInterests.slice(0, 3).join(', ')}` : 'Based on what you are both looking for'}</Text>
              </View>
            </View>
          )}
          <ProfileBody p={p} />
          {!self && (
            <View style={{ gap: 4, marginTop: 10 }}>
              <Button variant="ghost" icon={Ban} title={`Block ${p.name}`} onPress={block} />
              <Button variant="ghost" icon={Flag} title={`Report ${p.name}`} textStyle={{ color: C.danger }} onPress={() => setReporting(true)} />
            </View>
          )}
        </View>
      </ScrollView>

      {!self && (
        <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]}>
          {matched ? (
            <Button size="lg" icon={MessageCircle} title={`Message ${p.name}`} onPress={() => router.push('/chat/' + encodeURIComponent(email))} />
          ) : rel?.status === 'liked' ? (
            <Text style={[T.muted, { textAlign: 'center', fontWeight: '700' }]}>You liked {p.name} — you'll match if they like you back 💛</Text>
          ) : (
            <View style={styles.choices}>
              <Press onPress={() => swipe('pass')} scale={0.85} haptic={false} style={[styles.round, styles.nope]}>
                <X size={32} color="#ff4458" strokeWidth={3.2} />
              </Press>
              <Text style={styles.hint} numberOfLines={2}>
                Like {p.name}? If they like you back, it's a match.
              </Text>
              <Press onPress={() => swipe('like')} scale={0.85} haptic={false}>
                <LinearGradient colors={GRAD.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.round}>
                  <Heart size={32} color={C.white} fill={C.white} />
                </LinearGradient>
              </Press>
            </View>
          )}
        </View>
      )}

      <ActionSheet
        visible={menu}
        onClose={() => setMenu(false)}
        actions={[
          { icon: Bookmark, title: rel?.favorite ? 'Remove from favorites' : 'Save to favorites', onPress: toggleFav },
          { icon: Ban, title: 'Block', onPress: block, danger: true },
          { icon: Flag, title: 'Report', onPress: () => setReporting(true), danger: true },
        ]}
      />
      {reporting && <ReportSheet person={p} onClose={() => setReporting(false)} onDone={(b) => b && router.back()} />}
      <MatchModal
        person={match}
        onClose={() => {
          setMatch(null);
          setRel((x) => ({ ...x, status: 'matched' }));
        }}
      />
    </Screen>
  );
}

export default function ProfileScreen() {
  return (
    <Gate need="profile">
      <ProfileView />
    </Gate>
  );
}

const styles = StyleSheet.create({
  photoInfo: { position: 'absolute', left: 18, right: 18, bottom: 18 },
  onlineTag: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(34,197,94,0.9)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: R.full },
  topBar: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', justifyContent: 'space-between' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: R.lg },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 14, backgroundColor: 'rgba(255,255,255,0.96)', borderTopWidth: 1, borderTopColor: C.border },
  choices: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  hint: { flex: 1, textAlign: 'center', color: C.muted, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  round: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', ...shadow },
  nope: { backgroundColor: C.bg, borderWidth: 1, borderColor: C.border },
});
