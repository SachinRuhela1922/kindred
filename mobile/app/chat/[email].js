import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ban, Check, CheckCheck, ChevronLeft, Clock, Flag, HeartCrack, ImagePlus, MoreVertical, Phone, PhoneMissed, SendHorizontal, User, Video } from 'lucide-react-native';
import Animated, { useAnimatedKeyboard, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, mediaUrl, uploadPhoto } from '../../src/api';
import { useCalls } from '../../src/calls';
import Gate from '../../src/components/Gate';
import { blockPerson, ReportSheet } from '../../src/components/Profile';
import { ActionSheet, Avatar, Chip, IconButton, Loader, Screen, VerifiedBadge, tap } from '../../src/components/ui';
import { dayLabel, duration, ICEBREAKERS, lastSeenText, timeShort } from '../../src/format';
import { peekOffline, readOffline, saveOffline } from '../../src/offline';
import { useSession } from '../../src/session';
import { C, GRAD, R, T } from '../../src/theme';

const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

/** Messages still waiting to be sent go on top (list is newest first). */
function withOutbox(list, box) {
  const have = new Set(list.map((m) => m.clientId).filter(Boolean));
  const waiting = box.filter((m) => !have.has(m.clientId)).reverse();
  return [...waiting, ...list.filter((m) => !waiting.some((w) => w.id === m.id))];
}

/** Server's latest page + anything that arrived over the socket meanwhile + older ones already on screen. */
function mergeMessages(shown, server) {
  if (!server.length) return server;
  const ids = new Set(server.map((m) => m.id));
  const real = shown.filter((m) => !ids.has(m.id) && !String(m.id).startsWith('tmp-'));
  const newer = real.filter((m) => m.createdAt > server[0].createdAt);
  // Keep older ones only if the two lists overlap, otherwise there'd be a hole in the history
  const overlaps = shown.some((m) => ids.has(m.id));
  const older = overlaps ? real.filter((m) => m.createdAt < server.at(-1).createdAt) : [];
  const failed = shown.filter((m) => m.failed);
  return [...failed, ...newer, ...server, ...older];
}

function Bubble({ m, mine, showSeen }) {
  if (m.type === 'call') {
    const missed = m.call?.status === 'missed' || m.call?.status === 'rejected';
    const Icon = missed ? PhoneMissed : m.call?.kind === 'video' ? Video : Phone;
    return (
      <View style={styles.callPill}>
        <Icon size={15} color={missed ? C.danger : C.muted} />
        <Text style={{ color: missed ? C.danger : C.muted, fontWeight: '600', fontSize: 13 }}>
          {missed ? 'Missed' : ''} {m.call?.kind === 'video' ? 'video' : 'voice'} call{m.call?.duration ? ` · ${duration(m.call.duration)}` : ''} · {timeShort(m.createdAt)}
        </Text>
      </View>
    );
  }
  const Tick = m.pending ? Clock : m.readAt ? CheckCheck : m.failed ? null : Check;
  const content = (
    <>
      {m.media?.url && <Image source={{ uri: mediaUrl(m.media.url) }} style={styles.photo} contentFit="cover" transition={150} />}
      {!!m.text && <Text style={[styles.msgText, mine && { color: C.white }]}>{m.text}</Text>}
      <View style={styles.meta}>
        <Text style={[styles.time, mine && { color: 'rgba(255,255,255,0.8)' }]}>{m.failed ? 'Not sent' : timeShort(m.createdAt)}</Text>
        {mine && Tick && <Tick size={14} color={m.readAt ? '#bae6fd' : 'rgba(255,255,255,0.85)'} />}
      </View>
    </>
  );
  return (
    <View style={{ alignItems: mine ? 'flex-end' : 'flex-start', paddingHorizontal: 12, marginVertical: 2 }}>
      {mine ? (
        <LinearGradient colors={m.failed ? [C.danger, C.danger] : GRAD.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.bubble, styles.mine, m.media?.url && !m.text && styles.photoBubble]}>
          {content}
        </LinearGradient>
      ) : (
        <View style={[styles.bubble, styles.theirs, m.media?.url && !m.text && styles.photoBubble]}>{content}</View>
      )}
      {showSeen && <Text style={[T.small, { marginTop: 3, marginRight: 4 }]}>Seen</Text>}
    </View>
  );
}

function Chat() {
  const { email: rawEmail } = useLocalSearchParams();
  const other = decodeURIComponent(String(rawEmail)).toLowerCase();
  const { email: me, socket, online, setOpenChat, markRead, refreshCounts, toast } = useSession();
  const { startCall } = useCalls();
  const insets = useSafeAreaInsets();
  // What's saved on the phone, read once before the first frame
  const [saved0] = useState(() => {
    const profilePath = '/profiles/' + encodeURIComponent(other);
    const p = peekOffline(profilePath) || { profile: peekOffline('/matches')?.matches.find((m) => m.profile.email === other)?.profile };
    const chat = peekOffline('/messages?with=' + encodeURIComponent(other));
    const box = peekOffline('outbox:' + other);
    return { person: p.profile || null, relation: p.relation || null, msgs: chat ? withOutbox(chat.messages.slice().reverse(), Array.isArray(box) ? box : []) : null, hasMore: !!chat?.hasMore };
  });
  const [person, setPerson] = useState(saved0.person);
  const [relation, setRelation] = useState(saved0.relation);
  const [msgs, setMsgs] = useState(saved0.msgs); // newest first (inverted list)
  const [hasMore, setHasMore] = useState(saved0.hasMore);
  // Lift the composer by exactly the keyboard's height (KeyboardAvoidingView left it floating on Android)
  const keyboard = useAnimatedKeyboard({ isStatusBarTranslucentAndroid: true, isNavigationBarTranslucentAndroid: true });
  const bottomInset = insets.bottom;
  const keyboardStyle = useAnimatedStyle(() => ({ paddingBottom: keyboard.height.value > 0 ? Math.max(keyboard.height.value - bottomInset + 8, 0) : 0 }), [bottomInset]);
  const [loadingMore, setLoadingMore] = useState(false);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const typingSent = useRef(false);
  const typingTimer = useRef(null);
  const theirTypingTimer = useRef(null);
  const msgsPath = '/messages?with=' + encodeURIComponent(other);
  const outboxKey = 'outbox:' + other;
  // Messages written without internet wait here (saved on the phone) until the socket is back
  const outbox = useRef([]);
  const inFlight = useRef(new Set());
  const [outboxReady, setOutboxReady] = useState(false);

  // Show what's saved on the phone straight away, then refresh from the server in the background
  useEffect(() => {
    let alive = true;
    const profilePath = '/profiles/' + encodeURIComponent(other);
    let fresh = false;
    const showPerson = (r) => {
      setPerson(r.profile);
      if (r.relation) setRelation(r.relation);
    };
    readOffline(profilePath).then(async (saved) => {
      // Never opened this profile before: the matches list already has the name and photo
      const known = saved || { profile: (await readOffline('/matches'))?.matches.find((m) => m.profile.email === other)?.profile };
      if (alive && !fresh && known.profile) showPerson(known);
    });
    api(profilePath)
      .then((r) => {
        fresh = true;
        if (alive) showPerson(r);
      })
      .catch((err) => alive && toast(err.message, 'error'));

    (async () => {
      const [saved, box] = await Promise.all([readOffline(msgsPath), readOffline(outboxKey)]);
      if (!alive) return;
      outbox.current = Array.isArray(box) ? box : [];
      if (saved) {
        setMsgs(withOutbox(saved.messages.slice().reverse(), outbox.current));
        setHasMore(!!saved.hasMore);
      }
      setOutboxReady(true);
      const r = await api(msgsPath).catch(() => null);
      if (!alive) return;
      if (!r || r._offline) return setMsgs((l) => l || withOutbox([], outbox.current));
      const list = r.messages.slice().reverse();
      setMsgs((l) => withOutbox(mergeMessages(l || [], list), outbox.current));
      setHasMore(!!r.hasMore);
    })();
    return () => {
      alive = false;
    };
  }, [other, toast, msgsPath, outboxKey]);

  // Keep the latest messages saved on the phone, so this chat opens without internet
  useEffect(() => {
    if (!msgs) return;
    const t = setTimeout(() => {
      const sent = msgs.filter((m) => !m.pending && !m.failed && !String(m.id).startsWith('tmp-'));
      saveOffline(msgsPath, { messages: sent.slice(0, 60).reverse(), hasMore: hasMore || sent.length > 60 });
    }, 400);
    return () => clearTimeout(t);
  }, [msgs, hasMore, msgsPath]);

  const saveOutbox = useCallback(() => saveOffline(outboxKey, outbox.current), [outboxKey]);
  const dropFromOutbox = useCallback(
    (clientId) => {
      outbox.current = outbox.current.filter((m) => m.clientId !== clientId);
      saveOutbox();
    },
    [saveOutbox]
  );

  /** Send one waiting message over the socket; it stays queued until the server confirms. */
  const deliver = useCallback(
    (m) => {
      if (!socket?.connected || inFlight.current.has(m.clientId)) return;
      inFlight.current.add(m.clientId);
      socket.timeout(15000).emit('message:send', { to: other, text: m.text, media: m.media, clientId: m.clientId }, (err, r) => {
        inFlight.current.delete(m.clientId);
        if (err) return; // no answer (connection dropped) → stays queued, retried on reconnect
        dropFromOutbox(m.clientId);
        if (r?.ok) setMsgs((l) => l && (l.some((x) => x.id === r.message.id) ? l.filter((x) => x.clientId !== m.clientId || x.id === r.message.id) : l.map((x) => (x.clientId === m.clientId ? r.message : x))));
        else {
          setMsgs((l) => l?.map((x) => (x.clientId === m.clientId ? { ...x, pending: false, failed: true } : x)));
          toast(r?.error || 'Message not sent', 'error');
        }
      });
    },
    [socket, other, dropFromOutbox, toast]
  );

  // Back online (or chat opened while online) → send everything that's waiting
  useEffect(() => {
    if (!socket || !outboxReady) return;
    const flush = () => outbox.current.forEach(deliver);
    flush();
    socket.on('connect', flush);
    return () => socket.off('connect', flush);
  }, [socket, outboxReady, deliver]);

  const markSeen = useCallback(() => {
    socket?.emit('message:read', { with: other });
    markRead(other);
  }, [socket, other, markRead]);

  useFocusEffect(
    useCallback(() => {
      setOpenChat(other);
      markSeen();
      return () => {
        setOpenChat(null);
        refreshCounts();
      };
    }, [other, setOpenChat, markSeen, refreshCounts])
  );

  useEffect(() => {
    if (!socket) return;
    const onNew = (m) => {
      const mineMsg = m.from === me && m.to === other;
      if (!mineMsg && !(m.from === other && m.to === me)) return;
      setMsgs((l) => {
        if (!l) return l;
        if (l.some((x) => x.id === m.id)) return l;
        if (mineMsg && m.clientId && l.some((x) => x.clientId === m.clientId)) return l.map((x) => (x.clientId === m.clientId ? m : x));
        return [m, ...l];
      });
      if (!mineMsg) {
        setTyping(false);
        markSeen();
      }
    };
    const onRead = ({ by, at }) => by === other && setMsgs((l) => l?.map((x) => (x.from === me && !x.readAt ? { ...x, readAt: at } : x)));
    const onTyping = ({ from, typing: t }) => {
      if (from !== other) return;
      setTyping(t);
      clearTimeout(theirTypingTimer.current);
      if (t) theirTypingTimer.current = setTimeout(() => setTyping(false), 5000);
    };
    const onRemoved = ({ email }) => email === other && setRelation((r) => ({ ...r, status: 'none' }));
    socket.on('message:new', onNew);
    socket.on('message:read', onRead);
    socket.on('typing', onTyping);
    socket.on('match:removed', onRemoved);
    return () => {
      socket.off('message:new', onNew);
      socket.off('message:read', onRead);
      socket.off('typing', onTyping);
      socket.off('match:removed', onRemoved);
    };
  }, [socket, me, other, markSeen]);

  const loadOlder = async () => {
    if (!hasMore || loadingMore || !msgs?.length) return;
    setLoadingMore(true);
    try {
      const r = await api(`/messages?with=${encodeURIComponent(other)}&before=${encodeURIComponent(msgs.at(-1).createdAt)}`);
      setMsgs((l) => [...l, ...r.messages.slice().reverse()]);
      setHasMore(r.hasMore);
    } finally {
      setLoadingMore(false);
    }
  };

  const emitTyping = (v) => {
    if (typingSent.current === v) return;
    typingSent.current = v;
    socket?.emit('typing', { to: other, typing: v });
  };
  const onChangeText = (t) => {
    setText(t);
    emitTyping(!!t);
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => emitTyping(false), 2500);
  };

  const send = (body) => {
    const clientId = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const temp = { id: 'tmp-' + clientId, clientId, from: me, to: other, type: body.media ? 'image' : 'text', text: body.text || '', media: body.media || null, createdAt: new Date().toISOString(), pending: true };
    setMsgs((l) => [temp, ...(l || [])]);
    tap();
    outbox.current = [...outbox.current, temp];
    saveOutbox();
    if (socket?.connected) deliver(temp);
    else toast("You're offline — it'll be sent when you're back online");
  };
  const sendText = (t = text) => {
    const v = t.trim();
    if (!v) return;
    setText('');
    emitTyping(false);
    send({ text: v });
  };
  const sendPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (res.canceled) return;
    setUploading(true);
    try {
      const up = await uploadPhoto(res.assets[0]);
      send({ media: up });
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const unmatch = async () => {
    await api('/matches/' + encodeURIComponent(other), { method: 'DELETE' }).catch(() => {});
    toast(`You unmatched ${person?.name || ''}`);
    router.back();
  };
  const block = async () => {
    try {
      await blockPerson(person, toast);
      router.back();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const isOnline = online.has(other) || person?.online;
  const status = typing ? 'typing…' : isOnline ? 'Online' : lastSeenText(person?.lastSeen);
  const matched = relation?.status === 'matched';
  const lastMineIdx = msgs?.findIndex((m) => m.from === me && m.type !== 'call');
  const callPeer = person && { email: person.email, name: person.name, photo: person.photos[0]?.url };

  return (
    <Screen>
      <View style={styles.header}>
        <IconButton icon={ChevronLeft} bg="transparent" iconSize={28} onPress={() => (router.canGoBack() ? router.back() : router.replace('/chats'))} />
        <Pressable onPress={() => router.push('/u/' + encodeURIComponent(other))} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
          <Avatar uri={person?.photos[0]?.url} name={person?.name || '?'} size={42} online={isOnline} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Text style={T.h3} numberOfLines={1}>
                {person?.name || ' '}
              </Text>
              {person?.verified && <VerifiedBadge size={16} />}
            </View>
            {!!status && <Text style={[T.small, (typing || isOnline) && { color: typing ? C.primary : C.success, fontWeight: '600' }]}>{status}</Text>}
          </View>
        </Pressable>
        {matched && (
          <>
            <IconButton icon={Phone} size={40} bg={C.primarySoft} color={C.primary} onPress={() => startCall(callPeer, 'audio')} />
            <IconButton icon={Video} size={40} bg={C.primarySoft} color={C.primary} onPress={() => startCall(callPeer, 'video')} />
          </>
        )}
        <IconButton icon={MoreVertical} size={40} bg="transparent" onPress={() => setMenu(true)} />
      </View>

      <Animated.View style={[{ flex: 1 }, keyboardStyle]}>
        {!msgs || (!person && !msgs.length) ? (
          <Loader />
        ) : (
          <FlatList
            inverted
            data={msgs}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ paddingVertical: 12, flexGrow: 1 }}
            onEndReached={loadOlder}
            onEndReachedThreshold={0.3}
            keyboardShouldPersistTaps="handled"
            ListFooterComponent={loadingMore ? <ActivityIndicator color={C.primary} style={{ margin: 10 }} /> : null}
            ListEmptyComponent={
              !person ? null : <View style={{ alignItems: 'center', padding: 30, gap: 12, transform: [{ scaleY: -1 }] }}>
                <Avatar uri={person.photos[0]?.url} name={person.name} size={110} ring />
                <Text style={[T.h2, { textAlign: 'center' }]}>You matched with {person.name}!</Text>
                <Text style={[T.muted, { textAlign: 'center' }]}>Say hi — break the ice with one of these:</Text>
                <View style={{ gap: 8, alignSelf: 'stretch', marginTop: 6 }}>
                  {ICEBREAKERS.map((t) => (
                    <Chip key={t} label={t} onPress={() => sendText(t)} />
                  ))}
                </View>
              </View>
            }
            renderItem={({ item, index }) => {
              const older = msgs[index + 1];
              const showDay = !older || !sameDay(older.createdAt, item.createdAt);
              const mine = item.from === me;
              return (
                <View>
                  {showDay && <Text style={styles.day}>{dayLabel(item.createdAt)}</Text>}
                  <Bubble m={item} mine={mine} showSeen={mine && index === lastMineIdx && !!item.readAt} />
                </View>
              );
            }}
          />
        )}
        {typing && (
          <View style={styles.typing}>
            <Text style={{ color: C.muted, fontWeight: '600' }}>{person?.name} is typing…</Text>
          </View>
        )}
        {relation && !matched ? (
          <View style={[styles.closed, { paddingBottom: insets.bottom + 14 }]}>
            <HeartCrack size={18} color={C.muted} />
            <Text style={T.muted}>You're no longer matched with {person?.name}.</Text>
          </View>
        ) : (
          <View style={[styles.composer, { paddingBottom: Math.max(insets.bottom, 10) }]}>
            <IconButton icon={uploading ? Clock : ImagePlus} size={42} color={C.primary} bg={C.primarySoft} onPress={uploading ? undefined : sendPhoto} />
            <View style={styles.inputWrap}>
              <TextInput value={text} onChangeText={onChangeText} placeholder="Type a message…" placeholderTextColor={C.faint} multiline maxLength={2000} style={styles.input} />
            </View>
            <Pressable onPress={() => sendText()} disabled={!text.trim()}>
              <LinearGradient colors={text.trim() ? GRAD.brand : [C.soft2, C.soft2]} style={styles.sendBtn}>
                <SendHorizontal size={20} color={text.trim() ? C.white : C.faint} />
              </LinearGradient>
            </Pressable>
          </View>
        )}
      </Animated.View>

      <ActionSheet
        visible={menu}
        onClose={() => setMenu(false)}
        actions={[
          { icon: User, title: 'View profile', onPress: () => router.push('/u/' + encodeURIComponent(other)) },
          matched && { icon: HeartCrack, title: 'Unmatch', onPress: unmatch, danger: true },
          { icon: Ban, title: 'Block', onPress: block, danger: true },
          { icon: Flag, title: 'Report', onPress: () => setReporting(true), danger: true },
        ]}
      />
      {reporting && person && <ReportSheet person={person} onClose={() => setReporting(false)} onDone={(blocked) => blocked && router.back()} />}
    </Screen>
  );
}

export default function ChatScreen() {
  return (
    <Gate need="profile">
      <Chat />
    </Gate>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: C.border },
  bubble: { maxWidth: '78%', borderRadius: 22, paddingHorizontal: 14, paddingVertical: 9 },
  mine: { borderBottomRightRadius: 6 },
  theirs: { backgroundColor: C.soft, borderBottomLeftRadius: 6 },
  photoBubble: { padding: 4 },
  photo: { width: 220, height: 260, borderRadius: 18 },
  msgText: { fontSize: 16, color: C.text, lineHeight: 21 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-end', marginTop: 2, paddingHorizontal: 4 },
  time: { fontSize: 11, color: C.muted },
  callPill: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.soft, borderRadius: R.full, paddingHorizontal: 14, paddingVertical: 7, marginVertical: 8 },
  day: { alignSelf: 'center', fontSize: 12, fontWeight: '700', color: C.muted, marginVertical: 12 },
  typing: { paddingHorizontal: 18, paddingVertical: 4 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.bg },
  inputWrap: { flex: 1, backgroundColor: C.soft, borderRadius: 22, paddingHorizontal: 16, minHeight: 44, justifyContent: 'center' },
  input: { fontSize: 16, color: C.text, maxHeight: 120, paddingVertical: Platform.OS === 'ios' ? 11 : 8 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  closed: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingTop: 14, borderTopWidth: 1, borderTopColor: C.border },
});
