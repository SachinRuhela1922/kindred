import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Eye, Plus, Trash2, X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, mediaUrl, uploadPhoto, uploadVideo } from '../api';
import { timeAgo } from '../format';
import { useSession } from '../session';
import { C, T } from '../theme';
import { Avatar, Button, IconButton, Input, Press, Sheet } from './ui';

const IMAGE_MS = 5000;

function StoryVideo({ url, paused, onReady }) {
  const player = useVideoPlayer(mediaUrl(url), (p) => {
    p.loop = false;
  });
  useEffect(() => {
    paused ? player.pause() : player.play();
  }, [player, paused]);
  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status }) => status === 'readyToPlay' && onReady(Math.max(3000, Math.round((player.duration || 5) * 1000))));
    return () => sub.remove();
  }, [player, onReady]);
  return <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />;
}

/** Full-screen viewer for all groups, starting at `start`. */
export function StoryViewer({ groups, start, onClose, onChanged }) {
  const insets = useSafeAreaInsets();
  const { toast } = useSession();
  const [g, setG] = useState(start);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [length, setLength] = useState(IMAGE_MS);
  const [viewers, setViewers] = useState(null);
  const progress = useRef(new Animated.Value(0)).current;
  const group = groups[g];
  const story = group?.stories[i];

  const next = useCallback(() => {
    if (i < group.stories.length - 1) setI(i + 1);
    else if (g < groups.length - 1) {
      setG(g + 1);
      setI(0);
    } else onClose();
  }, [i, g, group, groups.length, onClose]);
  const prev = () => {
    if (i > 0) setI(i - 1);
    else if (g > 0) {
      setG(g - 1);
      setI(0);
    }
  };

  useEffect(() => {
    if (!story) return;
    setLength(story.kind === 'video' ? 0 : IMAGE_MS);
    if (!group.mine && !story.seen) api(`/stories/${story.id}/view`, { method: 'POST' }).catch(() => {});
  }, [story, group]);

  useEffect(() => {
    progress.setValue(0);
  }, [g, i, progress]);
  useEffect(() => {
    if (!length || paused || viewers) return;
    const cur = progress.__getValue();
    const anim = Animated.timing(progress, { toValue: 1, duration: length * (1 - cur), useNativeDriver: false });
    anim.start(({ finished }) => finished && next());
    return () => anim.stop();
  }, [length, paused, viewers, progress, next, g, i]);

  if (!story) return null;
  const showViewers = async () => {
    setPaused(true);
    const r = await api(`/stories/${story.id}/viewers`).catch(() => ({ viewers: [] }));
    setViewers(r.viewers);
  };
  const remove = async () => {
    await api('/stories/' + story.id, { method: 'DELETE' }).catch(() => {});
    toast('Story deleted');
    onChanged?.();
    onClose();
  };

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {story.kind === 'video' ? (
          <StoryVideo key={story.id} url={story.url} paused={paused || !!viewers} onReady={setLength} />
        ) : (
          <Image source={{ uri: mediaUrl(story.url) }} style={StyleSheet.absoluteFill} contentFit="cover" />
        )}
        <View style={[StyleSheet.absoluteFill, { flexDirection: 'row' }]}>
          <Pressable style={{ flex: 1 }} onPress={prev} onLongPress={() => setPaused(true)} onPressOut={() => setPaused(false)} />
          <Pressable style={{ flex: 2 }} onPress={next} onLongPress={() => setPaused(true)} onPressOut={() => setPaused(false)} />
        </View>
        <View style={[styles.top, { paddingTop: insets.top + 8 }]}>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {group.stories.map((s, j) => (
              <View key={s.id} style={styles.track}>
                <Animated.View style={[styles.fill, { width: j < i ? '100%' : j > i ? '0%' : progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
              </View>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 12 }}>
            <Avatar uri={group.user.photo} name={group.user.name} size={36} />
            <Text style={{ color: C.white, fontWeight: '800', fontSize: 15 }}>{group.mine ? 'Your story' : group.user.name}</Text>
            <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13, flex: 1 }}>{timeAgo(story.createdAt)}</Text>
            <IconButton icon={X} size={38} bg="transparent" color={C.white} onPress={onClose} />
          </View>
        </View>
        {!!story.caption && (
          <View style={[styles.captionBox, { bottom: insets.bottom + (group.mine ? 90 : 40) }]}>
            <Text style={{ color: C.white, fontSize: 16, textAlign: 'center' }}>{story.caption}</Text>
          </View>
        )}
        {group.mine && (
          <View style={[styles.mineBar, { paddingBottom: insets.bottom + 16 }]}>
            <Press onPress={showViewers} style={styles.mineBtn}>
              <Eye size={20} color={C.white} />
              <Text style={{ color: C.white, fontWeight: '700' }}>{story.viewCount || 0} views</Text>
            </Press>
            <Press onPress={remove} style={styles.mineBtn}>
              <Trash2 size={20} color={C.white} />
              <Text style={{ color: C.white, fontWeight: '700' }}>Delete</Text>
            </Press>
          </View>
        )}
        <Sheet
          visible={!!viewers}
          onClose={() => {
            setViewers(null);
            setPaused(false);
          }}
          title="Viewed by"
        >
          {viewers?.length === 0 && <Text style={T.muted}>No views yet.</Text>}
          {viewers?.map((v) => (
            <View key={v.email} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
              <Avatar uri={v.photo} name={v.name} size={44} />
              <Text style={T.h3}>{v.name}</Text>
            </View>
          ))}
        </Sheet>
      </View>
    </Modal>
  );
}

/** Pick a photo/video, add a caption, post it for 24h. */
export function useStoryComposer(onPosted) {
  const { toast } = useSession();
  const [asset, setAsset] = useState(null);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const open = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], videoMaxDuration: 30, quality: 0.85 });
    if (!res.canceled) {
      setCaption('');
      setAsset(res.assets[0]);
    }
  };
  const post = async () => {
    setBusy(true);
    try {
      const isVideo = asset.type === 'video';
      const up = isVideo ? await uploadVideo(asset) : await uploadPhoto(asset);
      await api('/stories', { method: 'POST', body: { kind: isVideo ? 'video' : 'image', media: { url: up.url, publicId: up.publicId }, caption } });
      setAsset(null);
      toast('Story posted — visible for 24 hours', 'success');
      onPosted?.();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };
  const sheet = (
    <Sheet visible={!!asset} onClose={() => !busy && setAsset(null)} title="New story">
      {asset && <Image source={{ uri: asset.uri }} style={{ height: 320, borderRadius: 20, backgroundColor: C.soft }} contentFit="cover" />}
      <Input style={{ marginTop: 14 }} placeholder="Add a caption (optional)" value={caption} onChangeText={setCaption} maxLength={200} />
      <Text style={[T.small, { marginTop: 8 }]}>Your matches and people who saved you can see it for 24 hours.</Text>
      <Button style={{ marginTop: 14 }} size="lg" title="Share story" loading={busy} onPress={post} />
    </Sheet>
  );
  return { open, sheet };
}

/** Horizontal row of story avatars (mine first). */
export function StoriesBar() {
  const { profile, socket } = useSession();
  const [groups, setGroups] = useState([]);
  const [viewing, setViewing] = useState(null);
  const load = useCallback(() => api('/stories').then((r) => setGroups(r.groups)).catch(() => {}), []);
  const composer = useStoryComposer(load);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (!socket) return;
    socket.on('story:new', load);
    return () => socket.off('story:new', load);
  }, [socket, load]);

  const mine = groups.find((x) => x.mine);
  return (
    <>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 14, paddingVertical: 6 }}>
        <Pressable onPress={() => (mine ? setViewing(groups.indexOf(mine)) : composer.open())} onLongPress={composer.open} style={styles.item}>
          <View>
            <Avatar uri={profile.photos[0]?.url} name={profile.name} size={64} ring={mine ? (mine.allSeen ? 'seen' : true) : undefined} />
            <Pressable onPress={composer.open} style={styles.add} hitSlop={8}>
              <Plus size={14} color={C.white} strokeWidth={3.5} />
            </Pressable>
          </View>
          <Text style={styles.name} numberOfLines={1}>
            Your story
          </Text>
        </Pressable>
        {groups
          .filter((x) => !x.mine)
          .map((x) => (
            <Pressable key={x.user.email} onPress={() => setViewing(groups.indexOf(x))} style={styles.item}>
              <Avatar uri={x.user.photo} name={x.user.name} size={64} ring={x.allSeen ? 'seen' : true} />
              <Text style={[styles.name, !x.allSeen && { color: C.text, fontWeight: '700' }]} numberOfLines={1}>
                {x.user.name}
              </Text>
            </Pressable>
          ))}
      </ScrollView>
      {viewing != null && (
        <StoryViewer
          groups={groups}
          start={viewing}
          onChanged={load}
          onClose={() => {
            setViewing(null);
            load();
          }}
        />
      )}
      {composer.sheet}
    </>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 10 },
  track: { flex: 1, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: C.white },
  captionBox: { position: 'absolute', left: 20, right: 20, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 16, padding: 12 },
  mineBar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-around', paddingTop: 16, backgroundColor: 'rgba(0,0,0,0.35)' },
  mineBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8 },
  item: { alignItems: 'center', width: 72, gap: 6 },
  name: { fontSize: 12, color: C.muted, maxWidth: 72 },
  add: { position: 'absolute', right: 0, bottom: 0, width: 24, height: 24, borderRadius: 12, backgroundColor: C.primary, borderWidth: 2.5, borderColor: C.bg, alignItems: 'center', justifyContent: 'center' },
});
