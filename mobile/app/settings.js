import { useEffect, useState } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Bell, CalendarClock, CheckCheck, EyeOff, Heart, LocateFixed, LogOut, MapPin, MessageCircle, PauseCircle, Phone, ShieldCheck, SlidersHorizontal, Trash2, UserX, Wifi } from 'lucide-react-native';
import Constants from 'expo-constants';
import { api } from '../src/api';
import Gate from '../src/components/Gate';
import { Avatar, Button, Header, Row, Screen, Section, Sheet, SwitchRow } from '../src/components/ui';
import { INTERESTED_LABEL, timeAgo } from '../src/format';
import { shareLocation } from '../src/location';
import { useSession } from '../src/session';
import { C, T } from '../src/theme';

function Settings() {
  const { profile: p, setProfile, logout, toast } = useSession();
  const [blocked, setBlocked] = useState(null);
  const [showBlocked, setShowBlocked] = useState(false);
  const [locBusy, setLocBusy] = useState(false);
  const privacy = p.privacy || {};
  const notif = p.notifPrefs || {};

  useEffect(() => {
    if (showBlocked)
      api('/blocks')
        .then((r) => setBlocked(r.blocked))
        .catch(() => setBlocked([]));
  }, [showBlocked]);

  const patch = async (body) => {
    try {
      const r = await api('/me/settings', { method: 'PATCH', body });
      setProfile(r.profile);
    } catch (err) {
      toast(err.message, 'error');
    }
  };
  const setPrivacy = (k) => (v) => patch({ privacy: { [k]: v } });
  const setNotif = (k) => (v) => patch({ notifPrefs: { [k]: v } });

  const updateLocation = async () => {
    setLocBusy(true);
    try {
      setProfile(await shareLocation());
      toast('Location updated', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setLocBusy(false);
    }
  };
  const unblock = async (b) => {
    await api('/blocks/' + encodeURIComponent(b.email), { method: 'DELETE' }).catch(() => {});
    setBlocked((l) => l.filter((x) => x.email !== b.email));
    toast(`${b.name} unblocked`);
  };
  const deleteAccount = () =>
    Alert.alert('Delete your account?', 'This permanently deletes your profile, photos, matches and messages. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api('/me', { method: 'DELETE' });
            await logout();
          } catch (err) {
            toast(err.message, 'error');
          }
        },
      },
    ]);

  return (
    <Screen>
      <Header back title="Settings" />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 50 }}>
        <Section title="Discovery" style={{ marginTop: 4 }}>
          <Row icon={SlidersHorizontal} title="Show me" subtitle={`${INTERESTED_LABEL[p.interestedIn]} · ${p.prefs?.ageMin || 18}–${p.prefs?.ageMax || 60} · up to ${p.prefs?.maxDistanceKm || 100} km`} onPress={() => router.push('/discover')} />
          <Row icon={MapPin} title="Location" subtitle={p.hasLocation ? `${p.city || 'Shared'} · tap to update` : 'Not shared — distances are hidden'} right={locBusy ? <Text style={T.small}>…</Text> : <LocateFixed size={18} color={C.primary} />} chevron={false} onPress={updateLocation} />
          <SwitchRow icon={PauseCircle} title="Pause my profile" subtitle="Hide me from Discover. Matches can still chat." value={privacy.paused} onChange={setPrivacy('paused')} />
        </Section>

        <Section title="Privacy">
          <SwitchRow icon={EyeOff} title="Incognito mode" subtitle="Only people you like can see you" value={privacy.incognito} onChange={setPrivacy('incognito')} />
          <SwitchRow icon={Wifi} title="Show online status" value={privacy.showOnline !== false} onChange={setPrivacy('showOnline')} />
          <SwitchRow icon={CheckCheck} title="Read receipts" subtitle="Let matches see when you've read messages" value={privacy.readReceipts !== false} onChange={setPrivacy('readReceipts')} />
          <SwitchRow icon={CalendarClock} title="Hide my age" value={privacy.hideAge} onChange={setPrivacy('hideAge')} />
          <SwitchRow icon={MapPin} title="Hide my distance" value={privacy.hideDistance} onChange={setPrivacy('hideDistance')} />
        </Section>

        <Section title="Notifications">
          <SwitchRow icon={MessageCircle} title="Messages" value={notif.messages !== false} onChange={setNotif('messages')} />
          <SwitchRow icon={Heart} title="Matches" value={notif.matches !== false} onChange={setNotif('matches')} />
          <SwitchRow icon={Bell} title="Likes" value={notif.likes !== false} onChange={setNotif('likes')} />
          <SwitchRow icon={Phone} title="Calls" value={notif.calls !== false} onChange={setNotif('calls')} />
        </Section>

        <Section title="Account">
          <Row icon={UserX} title="Blocked people" onPress={() => setShowBlocked(true)} />
          <Row icon={ShieldCheck} title="Safety center" onPress={() => router.push('/safety')} />
          <Row icon={LogOut} title="Log out" chevron={false} onPress={logout} />
          <Row icon={Trash2} title="Delete account" danger chevron={false} onPress={deleteAccount} />
        </Section>
        <Text style={[T.small, { textAlign: 'center', marginTop: 24 }]}>
          Kindred {Constants.expoConfig?.version} · {p.email}
        </Text>
      </ScrollView>

      <Sheet visible={showBlocked} onClose={() => setShowBlocked(false)} title="Blocked people">
        {blocked?.length === 0 && <Text style={T.muted}>You haven't blocked anyone.</Text>}
        {blocked?.map((b) => (
          <View key={b.email} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
            <Avatar uri={b.photo} name={b.name} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={T.h3}>{b.name}</Text>
              <Text style={T.small}>Blocked {timeAgo(b.at)}</Text>
            </View>
            <Button full={false} size="sm" variant="outline" title="Unblock" onPress={() => unblock(b)} />
          </View>
        ))}
      </Sheet>
    </Screen>
  );
}

export default function SettingsScreen() {
  return (
    <Gate need="profile">
      <Settings />
    </Gate>
  );
}
