import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useSharedValue } from 'react-native-reanimated';
import { router } from 'expo-router';
import { Bell, Heart, LocateFixed, Minus, Plus, RotateCcw, Search, SlidersHorizontal } from 'lucide-react-native';
import { api, mediaUrl } from '../../src/api';
import { Logo } from '../../src/components/Gate';
import { MatchModal } from '../../src/components/Profile';
import SwipeCard from '../../src/components/SwipeCard';
import { Button, Chip, Empty, IconButton, Loader, Screen, Sheet, SwitchRow } from '../../src/components/ui';
import { on } from '../../src/events';
import { INTERESTED_LABEL, LOOKING_FOR } from '../../src/format';
import { shareLocation } from '../../src/location';
import { useSession } from '../../src/session';
import { C, R, T } from '../../src/theme';

const DISTANCES = [5, 10, 25, 50, 100, 250, 500];

function Stepper({ label, value, onChange, min, max }) {
  return (
    <View style={{ flex: 1, gap: 8 }}>
      <Text style={[T.small, { fontWeight: '700' }]}>{label}</Text>
      <View style={styles.stepper}>
        <IconButton icon={Minus} size={34} bg={C.bg} onPress={() => onChange(Math.max(min, value - 1))} />
        <Text style={{ fontSize: 20, fontWeight: '800', minWidth: 36, textAlign: 'center' }}>{value}</Text>
        <IconButton icon={Plus} size={34} bg={C.bg} onPress={() => onChange(Math.min(max, value + 1))} />
      </View>
    </View>
  );
}

function Filters({ visible, onClose, onApply }) {
  const { profile, setProfile, toast } = useSession();
  const [f, setF] = useState(null);
  useEffect(() => {
    if (visible)
      setF((old) => ({
        ageMin: profile.prefs?.ageMin || 18,
        ageMax: profile.prefs?.ageMax || 60,
        distance: profile.prefs?.maxDistanceKm || 100,
        verifiedOnly: !!profile.prefs?.verifiedOnly,
        interestedIn: profile.interestedIn,
        onlineOnly: old?.onlineOnly || false,
        lookingFor: old?.lookingFor || '',
      }));
  }, [visible, profile]);
  if (!f) return null;
  const apply = async () => {
    try {
      const r = await api('/me/settings', { method: 'PATCH', body: { interestedIn: f.interestedIn, prefs: { ageMin: f.ageMin, ageMax: f.ageMax, maxDistanceKm: f.distance, verifiedOnly: f.verifiedOnly } } });
      setProfile(r.profile);
      onApply({ onlineOnly: f.onlineOnly, lookingFor: f.lookingFor });
      onClose();
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Discovery settings" footer={<Button style={{ marginTop: 14 }} size="lg" title="Show people" onPress={apply} />}>
      <Text style={styles.fLabel}>Show me</Text>
      <View style={styles.wrap}>
        {['female', 'male', 'everyone'].map((k) => (
          <Chip key={k} label={INTERESTED_LABEL[k]} selected={f.interestedIn === k} onPress={() => setF({ ...f, interestedIn: k })} />
        ))}
      </View>
      <Text style={styles.fLabel}>Age range</Text>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Stepper label="From" value={f.ageMin} min={18} max={f.ageMax} onChange={(ageMin) => setF({ ...f, ageMin })} />
        <Stepper label="To" value={f.ageMax} min={f.ageMin} max={100} onChange={(ageMax) => setF({ ...f, ageMax })} />
      </View>
      <Text style={styles.fLabel}>Maximum distance</Text>
      <View style={styles.wrap}>
        {DISTANCES.map((d) => (
          <Chip key={d} small label={`${d} km`} selected={f.distance === d} onPress={() => setF({ ...f, distance: d })} />
        ))}
      </View>
      <Text style={styles.fLabel}>Looking for</Text>
      <View style={styles.wrap}>
        <Chip small label="Anything" selected={!f.lookingFor} onPress={() => setF({ ...f, lookingFor: '' })} />
        {Object.entries(LOOKING_FOR).map(([k, v]) => (
          <Chip key={k} small label={`${v.emoji} ${v.label}`} selected={f.lookingFor === k} onPress={() => setF({ ...f, lookingFor: k })} />
        ))}
      </View>
      <View style={{ marginHorizontal: -14, marginTop: 10 }}>
        <SwitchRow title="Verified profiles only" subtitle="Only people with the blue badge" value={f.verifiedOnly} onChange={(verifiedOnly) => setF({ ...f, verifiedOnly })} />
        <SwitchRow title="Online now" subtitle="People active right now" value={f.onlineOnly} onChange={(onlineOnly) => setF({ ...f, onlineOnly })} />
      </View>
    </Sheet>
  );
}

export default function Discover() {
  const { profile, setProfile, notifUnread, toast } = useSession();
  const [deck, setDeck] = useState(null);
  const [box, setBox] = useState(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [extra, setExtra] = useState({ onlineOnly: false, lookingFor: '' });
  const [match, setMatch] = useState(null);
  const [locBusy, setLocBusy] = useState(false);
  const drag = useSharedValue(0); // how far the top card is dragged (0..1), drives the card below
  const topRef = useRef(null);
  const busy = useRef(false);
  const refilling = useRef(false);
  const swiped = useRef(new Set()); // emails swiped this session, so a refill never brings them back

  const query = useCallback(() => {
    const qs = new URLSearchParams();
    if (extra.onlineOnly) qs.set('onlineOnly', 'true');
    if (extra.lookingFor) qs.set('lookingFor', extra.lookingFor);
    return '/discover?' + qs.toString();
  }, [extra]);

  const load = useCallback(async () => {
    setDeck(null);
    swiped.current.clear(); // a refresh brings passed people back
    try {
      const r = await api(query());
      setDeck(r.profiles.map((p) => ({ ...p, _k: p.email })));
    } catch (err) {
      toast(err.message, 'error');
      setDeck([]);
    }
  }, [query, toast]);
  useEffect(() => {
    load();
  }, [load]);

  // Running low: fetch more in the background so the deck never stops
  useEffect(() => {
    if (!deck || deck.length > 4 || refilling.current) return;
    refilling.current = true;
    api(query())
      .then((r) =>
        setDeck((d) => {
          const have = new Set((d || []).map((x) => x.email));
          const fresh = r.profiles.filter((p) => !have.has(p.email) && !swiped.current.has(p.email)).map((p) => ({ ...p, _k: p.email }));
          return fresh.length ? [...(d || []), ...fresh] : d;
        })
      )
      .catch(() => {})
      .finally(() => (refilling.current = false));
  }, [deck, query]);

  // Download the next cards' photos before they reach the top
  useEffect(() => {
    const urls = (deck || []).slice(0, 5).flatMap((p) => p.photos.slice(0, 2).map((ph) => mediaUrl(ph.url)));
    if (urls.length) Image.prefetch(urls, 'memory-disk').catch(() => {});
  }, [deck]);

  /** Put a card back on top (failed swipe or rewind) with a fresh key so it re-mounts centred. */
  const putBack = (p) => {
    const _k = p.email + ':' + Date.now();
    setDeck((d) => [{ ...p, _k }, ...(d || []).filter((x) => x.email !== p.email)]);
  };

  const onSwipe = useCallback(
    async (p, action) => {
      swiped.current.add(p.email);
      setDeck((d) => d.filter((x) => x._k !== p._k));
      try {
        const r = await api('/swipe', { method: 'POST', body: { to: p.email, action } });
        if (r.matched && r.profile) setMatch(r.profile);
        else if (action === 'super') toast(`You Super Liked ${p.name} ⭐`, 'success');
      } catch (err) {
        swiped.current.delete(p.email);
        if (err.code === 'NO_SUPERLIKES' || err.status === 0) putBack(p); // no internet: keep the card
        toast(err.message, 'error');
      }
    },
    [toast]
  );

  // Like / Nope pressed on a full profile opened from this deck: throw that card the same way
  const deckRef = useRef(deck);
  deckRef.current = deck;
  useEffect(
    () =>
      on('deck:swipe', ({ email, action }) => {
        const d = deckRef.current || [];
        const p = d.find((x) => x.email === email);
        if (!p) return;
        // Wait for the profile screen to slide away, so the throw is visible
        if (d[0]?.email === email) setTimeout(() => topRef.current?.swipe(action), 280);
        else onSwipe(p, action);
      }),
    [onSwipe]
  );

  const enableLocation = async () => {
    setLocBusy(true);
    try {
      setProfile(await shareLocation());
      load();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setLocBusy(false);
    }
  };

  const visible = deck ? deck.slice(0, 2) : [];
  const top = visible[0];

  return (
    <Screen>
      <View style={styles.header}>
        <Logo size={26} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <IconButton icon={RotateCcw} size={38} onPress={load} />
          <IconButton icon={Search} size={38} onPress={() => router.push('/search')} />
          <IconButton icon={SlidersHorizontal} size={38} onPress={() => setFiltersOpen(true)} />
          <IconButton icon={Bell} size={38} badge={notifUnread > 0} onPress={() => router.push('/notifications')} />
        </View>
      </View>

      {!profile.hasLocation && (
        <Pressable onPress={enableLocation} style={styles.locBanner}>
          <LocateFixed size={18} color={C.primary} />
          <Text style={{ flex: 1, color: C.text, fontWeight: '600', fontSize: 13 }}>Share your location to see how far people are</Text>
          <Text style={{ color: C.primary, fontWeight: '800' }}>{locBusy ? '…' : 'Enable'}</Text>
        </Pressable>
      )}

      <View style={{ flex: 1, marginHorizontal: 10, marginTop: 4, marginBottom: 12 }} onLayout={(e) => setBox(e.nativeEvent.layout)}>
        {!deck || !box ? (
          <Loader style={{ marginTop: 120 }} />
        ) : !top ? (
          <Empty
            icon={Heart}
            title="You've seen everyone for now"
            text="Widen your filters or check back later — new people join every day."
            action={
              <View style={{ gap: 10 }}>
                <Button title="Adjust filters" icon={SlidersHorizontal} onPress={() => setFiltersOpen(true)} />
                <Button variant="outline" title="Refresh" icon={RotateCcw} onPress={load} />
              </View>
            }
          />
        ) : (
          visible
            .slice()
            .reverse()
            .map((p) => {
              const isTop = p._k === top._k;
              return <SwipeCard key={p._k} ref={isTop ? topRef : undefined} p={p} isTop={isTop} width={box.width} height={box.height} onSwipe={onSwipe} drag={drag} />;
            })
        )}
      </View>

      <Filters visible={filtersOpen} onClose={() => setFiltersOpen(false)} onApply={(x) => (setExtra(x), x.onlineOnly === extra.onlineOnly && x.lookingFor === extra.lookingFor && load())} />
      <MatchModal person={match} onClose={() => setMatch(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  locBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, marginHorizontal: 12, marginBottom: 6, padding: 12, borderRadius: R.md, backgroundColor: C.primarySoft },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: C.soft, borderRadius: R.full, padding: 5 },
  fLabel: { ...T.label, marginTop: 18, marginBottom: 10 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
