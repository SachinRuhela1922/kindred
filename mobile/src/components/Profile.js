import { useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Ban, Briefcase, GraduationCap, Heart, MapPin, MessageCircle, Quote, Ruler, Sparkles } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { api, mediaUrl } from '../api';
import { LOOKING_FOR, REPORT_REASONS } from '../format';
import { useSession } from '../session';
import { C, R, T } from '../theme';
import { Avatar, Button, Chip, Input, Pill, Sheet, SwitchRow, VerifiedBadge, tap } from './ui';

/** Photos with tap-left / tap-right navigation and progress bars on top. */
export function PhotoCarousel({ photos, height, radius = 0, children, onIndex }) {
  const [i, setI] = useState(0);
  const list = photos?.length ? photos : [{ url: null }];
  useEffect(() => setI(0), [photos]);
  // Warm the cache so tapping to the next photo is instant
  useEffect(() => {
    const urls = (photos || []).slice(1).map((ph) => mediaUrl(ph.url)).filter(Boolean);
    if (urls.length) Image.prefetch(urls, 'memory-disk').catch(() => {});
  }, [photos]);
  const go = (d) => {
    const n = Math.max(0, Math.min(list.length - 1, i + d));
    if (n !== i) {
      tap();
      setI(n);
      onIndex?.(n);
    }
  };
  return (
    <View style={{ height, borderRadius: radius, overflow: 'hidden', backgroundColor: C.soft2 }}>
      {list[i].url && <Image source={{ uri: mediaUrl(list[i].url) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={100} cachePolicy="memory-disk" priority="high" />}
      {list.length > 1 && (
        <View style={styles.bars}>
          {list.map((_, j) => (
            <View key={j} style={[styles.bar, j === i && { backgroundColor: C.white }]} />
          ))}
        </View>
      )}
      <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
        <Pressable style={{ flex: 1 }} onPress={() => go(-1)} />
        <Pressable style={{ flex: 1 }} onPress={() => go(1)} />
      </View>
      {children}
    </View>
  );
}

export function CompatRing({ score, size = 64, light }) {
  const r = (size - 8) / 2;
  const len = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={light ? 'rgba(255,255,255,0.3)' : C.soft2} strokeWidth={6} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={light ? C.white : C.primary} strokeWidth={6} fill="none" strokeDasharray={`${(len * score) / 100} ${len}`} strokeLinecap="round" rotation={-90} origin={`${size / 2}, ${size / 2}`} />
      </Svg>
      <Text style={{ fontWeight: '900', fontSize: size * 0.26, color: light ? C.white : C.text }}>{score}%</Text>
    </View>
  );
}

/** Everything below the photos on a full profile. */
export function ProfileBody({ p }) {
  const shared = new Set(p.sharedInterests || []);
  const lf = LOOKING_FOR[p.lookingFor];
  const details = [
    p.distanceKm != null && [MapPin, `${p.distanceKm} km away`],
    p.city && [MapPin, p.city],
    (p.jobTitle || p.company) && [Briefcase, [p.jobTitle, p.company].filter(Boolean).join(' at ')],
    p.school && [GraduationCap, p.school],
    p.height && [Ruler, `${p.height} cm`],
  ].filter(Boolean);
  const photos = p.photos || [];
  return (
    <View style={{ gap: 14 }}>
      {lf && (
        <View style={[styles.box, { backgroundColor: C.primarySoft, borderColor: C.primarySoft }]}>
          <Text style={[T.label, { color: C.primary }]}>Looking for</Text>
          <Text style={{ fontSize: 18, fontWeight: '800', color: C.text, marginTop: 4 }}>
            {lf.emoji} {lf.label}
          </Text>
        </View>
      )}
      {!!p.bio && (
        <View style={styles.box}>
          <Text style={T.label}>About me</Text>
          <Text style={[T.body, { marginTop: 6, fontSize: 16, lineHeight: 23 }]}>{p.bio}</Text>
        </View>
      )}
      {details.length > 0 && (
        <View style={[styles.box, { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }]}>
          {details.map(([Icon, label]) => (
            <Pill key={label} icon={Icon} label={label} />
          ))}
        </View>
      )}
      {(p.prompts || []).map((pr, idx) => (
        <View key={pr.q} style={styles.box}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: C.muted }}>{pr.q}</Text>
          <Text style={{ fontSize: 22, fontWeight: '800', color: C.text, marginTop: 6, lineHeight: 28 }}>{pr.a}</Text>
          {photos[idx + 1] && <Image source={{ uri: mediaUrl(photos[idx + 1].url) }} style={{ height: 380, borderRadius: R.lg, marginTop: 14 }} contentFit="cover" />}
          <Quote size={18} color={C.primary} style={{ position: 'absolute', right: 16, top: 16, opacity: 0.4 }} />
        </View>
      ))}
      {p.interests?.length > 0 && (
        <View style={styles.box}>
          <Text style={[T.label, { marginBottom: 10 }]}>Interests</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {p.interests.map((t) => (
              <Pill key={t} label={t} highlight={shared.has(t)} icon={shared.has(t) ? Sparkles : undefined} />
            ))}
          </View>
        </View>
      )}
      {photos.slice((p.prompts?.length || 0) + 1).map((ph) => (
        <Image key={ph.url} source={{ uri: mediaUrl(ph.url) }} style={{ height: 440, borderRadius: R.lg }} contentFit="cover" />
      ))}
    </View>
  );
}

export function NameLine({ p, light, size = 28 }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      <Text style={{ fontSize: size, fontWeight: '900', color: light ? C.white : C.text, letterSpacing: -0.5 }}>
        {p.name}
        {p.age != null && <Text style={{ fontWeight: '500' }}>{`, ${p.age}`}</Text>}
      </Text>
      {p.verified && <VerifiedBadge size={size * 0.8} />}
    </View>
  );
}

/** "It's a match!" celebration. */
export function MatchModal({ person, onClose }) {
  const { profile } = useSession();
  const insets = useSafeAreaInsets();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (person) {
      a.setValue(0);
      Animated.spring(a, { toValue: 1, useNativeDriver: true, bounciness: 12, speed: 6 }).start();
    }
  }, [person, a]);
  if (!person) return null;
  const tilt = (deg, dx) => ({ transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [dx * 4, dx] }) }, { rotate: deg }, { scale: a }] });
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <LinearGradient colors={['rgba(253,38,122,0.96)', 'rgba(255,96,54,0.96)']} style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, paddingBottom: insets.bottom + 28 }}>
        <Animated.Text style={[styles.matchTitle, { opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [2, 1] }) }] }]}>It's a{'\n'}Match!</Animated.Text>
        <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: 16, marginTop: 10, textAlign: 'center' }}>You and {person.name} liked each other.</Text>
        <View style={{ flexDirection: 'row', marginVertical: 40, height: 190 }}>
          <Animated.View style={tilt('-8deg', -12)}>
            <Image source={{ uri: mediaUrl(profile.photos[0]?.url) }} style={styles.matchPhoto} contentFit="cover" />
          </Animated.View>
          <Animated.View style={[tilt('8deg', 12), { marginLeft: -24 }]}>
            <Image source={{ uri: mediaUrl(person.photos?.[0]?.url) }} style={styles.matchPhoto} contentFit="cover" />
          </Animated.View>
          <View style={styles.matchHeart}>
            <Heart size={26} color={C.primary} fill={C.primary} />
          </View>
        </View>
        <View style={{ alignSelf: 'stretch', gap: 12 }}>
          <Button
            variant="outline"
            size="lg"
            icon={MessageCircle}
            title="Send a message"
            style={{ backgroundColor: C.white, borderColor: C.white }}
            onPress={() => {
              onClose();
              router.push('/chat/' + encodeURIComponent(person.email));
            }}
          />
          <Button variant="ghost" size="lg" title="Keep swiping" textStyle={{ color: C.white }} onPress={onClose} />
        </View>
      </LinearGradient>
    </Modal>
  );
}

export function ReportSheet({ person, onClose, onDone }) {
  const { toast } = useSession();
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [busy, setBusy] = useState(false);
  if (!person) return null;
  const send = async () => {
    setBusy(true);
    try {
      await api('/reports', { method: 'POST', body: { email: person.email, reason, details, block: alsoBlock } });
      toast('Thanks — our team will review this report', 'success');
      onClose();
      onDone?.(alsoBlock);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet visible onClose={onClose} title={`Report ${person.name}`}>
      <Text style={[T.muted, { marginBottom: 14 }]}>Your report is anonymous. What's wrong?</Text>
      <View style={{ gap: 8 }}>
        {Object.entries(REPORT_REASONS).map(([k, label]) => (
          <Chip key={k} label={label} selected={reason === k} onPress={() => setReason(k)} />
        ))}
      </View>
      <Input style={{ marginTop: 16 }} placeholder="Add details (optional)" value={details} onChangeText={setDetails} multiline maxLength={1000} />
      <View style={{ marginHorizontal: -14, marginVertical: 6 }}>
        <SwitchRow icon={Ban} title={`Also block ${person.name}`} value={alsoBlock} onChange={setAlsoBlock} />
      </View>
      <Button variant="danger" title="Send report" disabled={!reason} loading={busy} onPress={send} />
    </Sheet>
  );
}

export async function blockPerson(person, toast) {
  await api('/blocks', { method: 'POST', body: { email: person.email } });
  toast(`${person.name} is blocked`, 'success');
}

export function PersonRow({ p, right, onPress, subtitle }) {
  return (
    <Pressable onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
      <Avatar uri={p.photos?.[0]?.url || p.photo} name={p.name} size={52} online={p.online} />
      <View style={{ flex: 1 }}>
        <Text style={T.h3}>{p.name}</Text>
        {!!subtitle && <Text style={T.small}>{subtitle}</Text>}
      </View>
      {right}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bars: { position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row', gap: 4, zIndex: 2 },
  bar: { flex: 1, height: 3.5, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.4)' },
  box: { borderRadius: R.lg, borderWidth: 1, borderColor: C.border, padding: 18, backgroundColor: C.bg },
  matchTitle: { color: C.white, fontSize: 58, fontWeight: '900', fontStyle: 'italic', textAlign: 'center', letterSpacing: -2, lineHeight: 60 },
  matchPhoto: { width: 140, height: 190, borderRadius: 24, borderWidth: 4, borderColor: C.white },
  matchHeart: { position: 'absolute', alignSelf: 'center', left: 116 - 22 + 10, bottom: -22, width: 52, height: 52, borderRadius: 26, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center' },
});
