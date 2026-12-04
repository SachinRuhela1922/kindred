import { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { CheckCheck, Flame, Heart, Image as ImageIcon, MessageCircle, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Search, Video } from 'lucide-react-native';
import { api, mediaUrl } from '../../src/api';
import { useCalls } from '../../src/calls';
import { StoriesBar } from '../../src/components/Stories';
import { Avatar, Button, CountBadge, Empty, Header, IconButton, Input, Loader, Screen, Segmented, VerifiedBadge } from '../../src/components/ui';
import { duration, timeAgo } from '../../src/format';
import { prefetchChats } from '../../src/chatCache';
import { readOffline } from '../../src/offline';
import { useSession } from '../../src/session';
import { C, R, T } from '../../src/theme';

function preview(m, me) {
  if (!m) return null;
  const mine = m.from === me;
  if (m.type === 'image') return [ImageIcon, mine ? 'You sent a photo' : 'Sent a photo'];
  if (m.type === 'call') return [m.call?.kind === 'video' ? Video : Phone, m.call?.status === 'missed' ? 'Missed call' : `${m.call?.kind === 'video' ? 'Video' : 'Voice'} call`];
  return [null, (mine ? 'You: ' : '') + m.text];
}

function ConversationRow({ m, me, unread, online }) {
  const p = m.profile;
  const [Icon, text] = preview(m.last, me);
  return (
    <Pressable onPress={() => router.push('/chat/' + encodeURIComponent(p.email))} style={({ pressed }) => [styles.row, pressed && { backgroundColor: C.soft }]}>
      <Avatar uri={p.photos[0]?.url} name={p.name} size={60} online={online} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <Text style={[T.h3, { flexShrink: 1 }]} numberOfLines={1}>
            {p.name}
          </Text>
          {p.verified && <VerifiedBadge size={16} />}
          <Text style={[T.small, { marginLeft: 'auto' }]}>{timeAgo(m.last.createdAt)}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {m.last.from === me && m.last.readAt && <CheckCheck size={15} color={C.sky} />}
          {Icon && <Icon size={14} color={C.muted} />}
          <Text style={[T.muted, { flex: 1 }, unread > 0 && { color: C.text, fontWeight: '700' }]} numberOfLines={1}>
            {text}
          </Text>
          <CountBadge n={unread} />
        </View>
      </View>
    </Pressable>
  );
}

function CallRow({ c }) {
  const { startCall } = useCalls();
  const missed = c.status === 'missed' || c.status === 'rejected';
  const Dir = c.outgoing ? PhoneOutgoing : missed ? PhoneMissed : PhoneIncoming;
  return (
    <View style={styles.row}>
      <Avatar uri={c.with.photo} name={c.with.name} size={52} />
      <View style={{ flex: 1 }}>
        <Text style={[T.h3, !c.outgoing && missed && { color: C.danger }]}>{c.with.name}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
          <Dir size={14} color={missed ? C.danger : C.success} />
          <Text style={T.small}>
            {c.kind === 'video' ? 'Video' : 'Voice'} · {timeAgo(c.at)}
            {c.duration ? ` · ${duration(c.duration)}` : ''}
          </Text>
        </View>
      </View>
      <IconButton icon={c.kind === 'video' ? Video : Phone} size={42} bg={C.primarySoft} color={C.primary} onPress={() => startCall({ email: c.with.email, name: c.with.name, photo: c.with.photo }, c.kind)} />
    </View>
  );
}

export default function Chats() {
  const { email: me, unread, online, socket } = useSession();
  const [tab, setTab] = useState('messages');
  const [matches, setMatches] = useState(null);
  const [calls, setCalls] = useState(null);
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(
    () =>
      api('/matches').then((r) => {
        setMatches(r.matches);
        if (!r._offline) prefetchChats(r.matches);
      }),
    []
  );
  // Saved copy first, so the list never waits for the network
  useEffect(() => {
    readOffline('/matches').then((r) => r && setMatches((cur) => cur || r.matches));
    readOffline('/calls').then((r) => r && setCalls((cur) => cur || r.calls));
  }, []);
  useFocusEffect(
    useCallback(() => {
      load().catch(() => setMatches((cur) => cur || []));
      api('/calls')
        .then((r) => setCalls(r.calls))
        .catch(() => setCalls((cur) => cur || []));
    }, [load])
  );
  useEffect(() => {
    if (!socket) return;
    const h = () => load().catch(() => {});
    socket.on('message:new', h);
    socket.on('notify', h);
    socket.on('match:removed', h);
    return () => {
      socket.off('message:new', h);
      socket.off('notify', h);
      socket.off('match:removed', h);
    };
  }, [socket, load]);

  const needle = q.trim().toLowerCase();
  const filtered = (matches || []).filter((m) => !needle || m.profile.name.toLowerCase().includes(needle));
  const fresh = filtered.filter((m) => !m.last);
  const convos = filtered.filter((m) => m.last);
  const isOnline = (m) => m.online || online.has(m.profile.email);

  const refresh = async () => {
    setRefreshing(true);
    await load().catch(() => {});
    setRefreshing(false);
  };

  return (
    <Screen>
      <Header large title="Chats" />
      <Segmented
        style={{ marginHorizontal: 16, marginBottom: 8 }}
        value={tab}
        onChange={setTab}
        options={[
          ['messages', 'Messages', MessageCircle],
          ['calls', 'Calls', Phone],
        ]}
      />
      {tab === 'calls' ? (
        !calls ? (
          <Loader />
        ) : (
          <FlatList
            data={calls}
            keyExtractor={(c) => c.id}
            renderItem={({ item }) => <CallRow c={item} />}
            ListEmptyComponent={<Empty icon={Phone} title="No calls yet" text="Voice and video call your matches right from the chat." />}
            contentContainerStyle={{ paddingBottom: 30 }}
          />
        )
      ) : !matches ? (
        <Loader />
      ) : (
        <FlatList
          data={convos}
          keyExtractor={(m) => m.profile.email}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={C.primary} colors={[C.primary]} />}
          contentContainerStyle={{ paddingBottom: 30, flexGrow: 1 }}
          ListHeaderComponent={
            <View>
              <StoriesBar />
              {matches.length > 3 && <Input icon={Search} placeholder="Search matches" value={q} onChangeText={setQ} style={{ marginHorizontal: 16, marginTop: 10 }} />}
              {fresh.length > 0 && (
                <>
                  <Text style={[T.label, { marginHorizontal: 16, marginTop: 18, marginBottom: 10 }]}>New matches</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}>
                    {fresh.map((m) => (
                      <Pressable key={m.profile.email} onPress={() => router.push('/chat/' + encodeURIComponent(m.profile.email))} style={{ width: 92, gap: 6 }}>
                        <View style={styles.newMatch}>
                          <Image source={{ uri: mediaUrl(m.profile.photos[0]?.url) }} style={StyleSheet.absoluteFill} contentFit="cover" />
                          <LinearGradient colors={['transparent', 'rgba(0,0,0,0.5)']} style={StyleSheet.absoluteFill} />
                          {isOnline(m) && <View style={styles.dot} />}
                        </View>
                        <Text style={{ fontWeight: '700', fontSize: 13, textAlign: 'center' }} numberOfLines={1}>
                          {m.profile.name}
                        </Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </>
              )}
              {convos.length > 0 && <Text style={[T.label, { marginHorizontal: 16, marginTop: 20, marginBottom: 4 }]}>Messages</Text>}
            </View>
          }
          ListEmptyComponent={
            fresh.length ? (
              <Text style={[T.muted, { textAlign: 'center', marginTop: 30, paddingHorizontal: 30 }]}>Tap a new match above to send the first message 👋</Text>
            ) : (
              <Empty icon={Heart} title="No matches yet" text="When you and someone both like each other, you can chat and call here." action={<Button title="Start swiping" icon={Flame} onPress={() => router.push('/discover')} />} />
            )
          }
          renderItem={({ item }) => <ConversationRow m={item} me={me} unread={unread[item.profile.email] || 0} online={isOnline(item)} />}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16, paddingVertical: 10 },
  newMatch: { width: 92, height: 124, borderRadius: R.md, overflow: 'hidden', backgroundColor: C.soft2 },
  dot: { position: 'absolute', right: 8, bottom: 8, width: 14, height: 14, borderRadius: 7, backgroundColor: C.online, borderWidth: 2, borderColor: C.white },
});
