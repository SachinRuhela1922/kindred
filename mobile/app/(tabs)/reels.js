import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useEvent } from 'expo';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import * as ImagePicker from 'expo-image-picker';
import { router, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import Animated, { FadeIn, FadeInUp, FadeOut, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { ArrowUp, Clapperboard, Eye, Heart, Play, Plus, Send, Trash2, Volume2, VolumeX } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, mediaUrl, uploadVideo } from '../../src/api';
import { Avatar, Button, Empty, IconButton, Input, Loader, Press, Sheet, VerifiedBadge, tap } from '../../src/components/ui';
import { timeAgo } from '../../src/format';
import { useSession } from '../../src/session';
import { C, GRAD, T } from '../../src/theme';

/** Opens the phone's share sheet (WhatsApp, Instagram, copy link…) with a link to the video. */
async function shareReel(r) {
  const who = r.official ? 'Kindred' : r.author?.name || 'someone';
  const url = mediaUrl(r.url);
  const text = [r.caption, `Watch this reel by ${who} on Kindred 🎬`, url].filter(Boolean).join('\n\n');
  try {
    await Share.share({ message: text, url, title: 'Kindred reel' }, { dialogTitle: 'Share reel' });
  } catch {}
}

const PAGE = 10; // reels per request
const AHEAD = 5; // start loading the next page when this many are left (i.e. at the 6th of 10)
const PRELOAD = 2; // videos buffered after the one on screen
const newSeed = () => Math.random().toString(36).slice(2, 10);

const compact = (n) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : String(n));

function Author({ r }) {
  const a = r.author;
  if (!a) return null;
  if (r.official)
    return (
      <View style={styles.authorRow}>
        <LinearGradient colors={GRAD.brand} style={styles.officialLogo}>
          <Heart size={18} color={C.white} fill={C.white} />
        </LinearGradient>
        <Text style={styles.authorName}>Kindred</Text>
        <VerifiedBadge size={16} />
        <View style={styles.officialPill}>
          <Text style={{ color: C.white, fontSize: 11, fontWeight: '800' }}>Official</Text>
        </View>
      </View>
    );
  return (
    <Pressable onPress={() => !r.mine && router.push('/u/' + encodeURIComponent(a.email))} style={styles.authorRow} hitSlop={6}>
      <Avatar uri={a.photo} name={a.name} size={34} />
      <Text style={styles.authorName}>
        {a.name}
        {a.age ? `, ${a.age}` : ''}
      </Text>
      {a.verified && <VerifiedBadge size={16} />}
      <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13 }}>· {timeAgo(r.createdAt)}</Text>
    </Pressable>
  );
}

/** One full-screen reel. Mounted for the reel on screen and its neighbours, so the next one is already loading. */
const Reel = memo(function Reel({ r, active, height, muted, onToggleMute, onLike, onDelete }) {
  // useCaching keeps watched/buffered videos on the phone, so they don't download twice
  const player = useVideoPlayer({ uri: mediaUrl(r.url), useCaching: true }, (p) => {
    p.loop = true;
    p.muted = muted;
  });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const [firstFrame, setFirstFrame] = useState(false);
  const [paused, setPaused] = useState(false);
  const progress = useSharedValue(0);
  const heart = useSharedValue(0);
  const lastTap = useRef(0);
  const tapTimer = useRef(null);

  useEffect(() => {
    player.muted = muted;
  }, [player, muted]);

  useEffect(() => {
    if (active) {
      setPaused(false);
      player.play();
    } else {
      player.pause();
      player.currentTime = 0; // next time it starts from the beginning
      progress.value = 0;
    }
  }, [player, active, progress]);

  useEffect(() => {
    if (!active) return;
    if (paused) player.pause();
    else player.play();
  }, [player, active, paused]);

  // Progress bar driven from native time updates, without re-rendering
  useEffect(() => {
    if (!active) return;
    player.timeUpdateEventInterval = 0.25;
    const sub = player.addListener('timeUpdate', ({ currentTime }) => {
      const d = player.duration;
      if (d > 0) progress.value = withTiming(currentTime / d, { duration: 250 });
    });
    return () => {
      sub.remove();
      player.timeUpdateEventInterval = 0;
    };
  }, [player, active, progress]);

  useEffect(() => () => clearTimeout(tapTimer.current), []);

  const onPress = () => {
    const now = Date.now();
    if (now - lastTap.current < 260) {
      // Double tap → like (never un-like) with a heart burst
      clearTimeout(tapTimer.current);
      lastTap.current = 0;
      heart.value = withSequence(withSpring(1, { damping: 9, stiffness: 260 }), withTiming(1, { duration: 350 }), withTiming(0, { duration: 220 }));
      if (!r.liked) onLike(r);
      else tap();
      return;
    }
    lastTap.current = now;
    tapTimer.current = setTimeout(() => setPaused((x) => !x), 260);
  };

  const barStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  const heartStyle = useAnimatedStyle(() => ({ opacity: heart.value, transform: [{ scale: 0.4 + heart.value * 0.8 }, { rotate: `${(1 - heart.value) * -18}deg` }] }));

  return (
    <View style={{ height, backgroundColor: '#000' }}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} surfaceType="textureView" useExoShutter={false} onFirstFrameRender={() => setFirstFrame(true)} />
      {!firstFrame && !!r.thumb && <Image source={{ uri: mediaUrl(r.thumb) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={0} />}
      <Pressable style={StyleSheet.absoluteFill} onPress={onPress} />

      <View style={styles.center} pointerEvents="none">
        {active && status === 'loading' && <ActivityIndicator size="large" color="rgba(255,255,255,0.9)" />}
        {status === 'error' && (
          <View style={{ alignItems: 'center', gap: 8 }}>
            <Clapperboard size={40} color="rgba(255,255,255,0.8)" />
            <Text style={{ color: C.white, fontWeight: '700' }}>This video can't be played</Text>
          </View>
        )}
        {paused && status !== 'error' && (
          <Animated.View entering={FadeIn.duration(120)} exiting={FadeOut.duration(120)} style={styles.pauseIcon}>
            <Play size={36} color={C.white} fill={C.white} />
          </Animated.View>
        )}
        <Animated.View style={[styles.bigHeart, heartStyle]}>
          <Heart size={110} color={C.primary} fill={C.primary} />
        </Animated.View>
      </View>

      <LinearGradient colors={['rgba(0,0,0,0.45)', 'transparent']} style={styles.topFade} pointerEvents="none" />
      <LinearGradient colors={['transparent', 'rgba(0,0,0,0.8)']} style={styles.bottomFade} pointerEvents="none" />

      <View style={[styles.side, { bottom: 34 }]}>
        <Press onPress={() => onLike(r)} scale={0.75} haptic={false} style={styles.sideBtn}>
          <Heart size={34} color={r.liked ? C.primary : C.white} fill={r.liked ? C.primary : 'rgba(0,0,0,0.15)'} strokeWidth={r.liked ? 0 : 2} />
          <Text style={styles.sideText}>{compact(r.likes)}</Text>
        </Press>
        <Press onPress={() => shareReel(r)} scale={0.8} style={styles.sideBtn}>
          <Send size={30} color={C.white} />
          <Text style={styles.sideText}>Share</Text>
        </Press>
        <View style={styles.sideBtn}>
          <Eye size={30} color={C.white} />
          <Text style={styles.sideText}>{compact(r.views)}</Text>
        </View>
        <Press onPress={onToggleMute} style={styles.sideBtn}>
          {muted ? <VolumeX size={30} color={C.white} /> : <Volume2 size={30} color={C.white} />}
        </Press>
        {r.mine && (
          <Press onPress={() => onDelete(r)} style={styles.sideBtn}>
            <Trash2 size={28} color={C.white} />
          </Press>
        )}
      </View>

      <View style={[styles.caption, { bottom: 34 }]} pointerEvents="box-none">
        <Author r={r} />
        {!!r.caption && (
          <Text style={{ color: C.white, fontSize: 15, marginTop: 8, lineHeight: 21 }} numberOfLines={3}>
            {r.caption}
          </Text>
        )}
      </View>

      <View style={styles.track} pointerEvents="none">
        <Animated.View style={[styles.bar, barStyle]} />
      </View>
    </View>
  );
});

export default function Reels() {
  const { toast, socket } = useSession();
  const insets = useSafeAreaInsets();
  const [reels, setReels] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [height, setHeight] = useState(0);
  const [index, setIndex] = useState(0);
  const [focused, setFocused] = useState(false); // the tab is preloaded in the background
  const [appActive, setAppActive] = useState(true);
  const [muted, setMuted] = useState(false);
  const [fresh, setFresh] = useState(0); // new reels posted since we loaded
  const [draft, setDraft] = useState(null); // picked video asset
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const seen = useRef(new Set());
  const listRef = useRef(null);
  const loadingMore = useRef(false);
  const seed = useRef(newSeed());
  const nextSkip = useRef(0);

  /** First page with a brand-new shuffle (fresh = true), or the next 10 of the current one. */
  const load = useCallback(async (fresh = true) => {
    if (fresh) {
      seed.current = newSeed();
      nextSkip.current = 0;
    }
    const r = await api(`/reels?seed=${seed.current}&skip=${nextSkip.current}&limit=${PAGE}`);
    nextSkip.current = r.next ?? nextSkip.current + PAGE;
    setReels((old) => (fresh ? r.reels : [...(old || []), ...r.reels.filter((x) => !old?.some((o) => o.id === x.id))]));
    setHasMore(r.hasMore);
    // All posters of this page up front, so a quick swipe never lands on a black screen
    const posters = r.reels.map((x) => x.thumb && mediaUrl(x.thumb)).filter(Boolean);
    if (posters.length) Image.prefetch(posters, 'memory-disk').catch(() => {});
  }, []);
  useEffect(() => {
    load().catch(() => setReels([]));
  }, [load]);

  // Near the end of what's loaded → fetch the next 10 in the background
  useEffect(() => {
    if (!reels?.length || !hasMore || loadingMore.current || index < reels.length - AHEAD) return;
    loadingMore.current = true;
    load(false)
      .catch(() => {})
      .finally(() => (loadingMore.current = false));
  }, [index, reels, hasMore, load]);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAppActive(s === 'active'));
    return () => sub.remove();
  }, []);

  // Someone posted a reel (or the admin added official ones)
  useEffect(() => {
    if (!socket) return;
    const h = (e) => setFresh((n) => n + (e?.count || 1));
    socket.on('reel:new', h);
    return () => socket.off('reel:new', h);
  }, [socket]);

  const showFresh = async () => {
    setFresh(0);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
    setIndex(0);
    await load().catch(() => {});
  };

  // Count a view once per session for the reel on screen
  useEffect(() => {
    const r = reels?.[index];
    if (r && focused && !seen.current.has(r.id)) {
      seen.current.add(r.id);
      api(`/reels/${r.id}/view`, { method: 'POST' }).catch(() => {});
    }
  }, [reels, index, focused]);

  const onScrollEnd = (e) => {
    if (!height) return;
    const i = Math.round(e.nativeEvent.contentOffset.y / height);
    if (i !== index) setIndex(i);
  };
  const onViewable = useRef(({ viewableItems }) => {
    if (viewableItems[0]?.index != null) setIndex(viewableItems[0].index);
  }).current;

  const like = useCallback(
    async (r) => {
      tap();
      setReels((l) => l.map((x) => (x.id === r.id ? { ...x, liked: !x.liked, likes: x.likes + (x.liked ? -1 : 1) } : x)));
      try {
        const res = await api(`/reels/${r.id}/like`, { method: 'POST' });
        setReels((l) => l.map((x) => (x.id === r.id ? { ...x, liked: res.liked, likes: res.likes } : x)));
      } catch (err) {
        toast(err.message, 'error');
      }
    },
    [toast]
  );
  const remove = useCallback(
    async (r) => {
      await api('/reels/' + r.id, { method: 'DELETE' }).catch(() => {});
      setReels((l) => l.filter((x) => x.id !== r.id));
      toast('Reel deleted');
    },
    [toast]
  );
  const toggleMute = useCallback(() => setMuted((m) => !m), []);

  const pick = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], videoMaxDuration: 60, quality: 1 });
    if (!res.canceled) {
      setCaption('');
      setDraft(res.assets[0]);
    }
  };
  const post = async () => {
    setUploading(true);
    try {
      const v = await uploadVideo(draft);
      const r = await api('/reels', { method: 'POST', body: { video: { url: v.url, publicId: v.publicId }, thumb: v.thumb, caption } });
      setFresh(0);
      setReels((l) => [r.reel, ...(l || [])]);
      listRef.current?.scrollToOffset({ offset: 0, animated: false });
      setIndex(0);
      setDraft(null);
      toast('Your reel is live 🎬', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const playing = focused && appActive;

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }} onLayout={(e) => setHeight(Math.round(e.nativeEvent.layout.height))}>
      {focused && <StatusBar style="light" />}
      {!reels || !height ? (
        <Loader color={C.white} style={{ marginTop: 200 }} />
      ) : reels.length === 0 ? (
        <View style={{ flex: 1, justifyContent: 'center', backgroundColor: C.bg }}>
          <Empty icon={Clapperboard} title="No reels yet" text="Be the first to share a short video and show your vibe." action={<Button title="Post a reel" icon={Plus} onPress={pick} />} />
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={reels}
          keyExtractor={(r) => r.id}
          renderItem={({ item, index: i }) =>
            i >= index - 1 && i <= index + PRELOAD ? <Reel r={item} active={playing && i === index} height={height} muted={muted} onToggleMute={toggleMute} onLike={like} onDelete={remove} /> : <View style={{ height, backgroundColor: '#000' }} />
          }
          extraData={`${index}:${playing}:${muted}`}
          pagingEnabled
          disableIntervalMomentum
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          getItemLayout={(_d, i) => ({ length: height, offset: height * i, index: i })}
          onMomentumScrollEnd={onScrollEnd}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          windowSize={5}
          initialNumToRender={3}
          maxToRenderPerBatch={3}
        />
      )}
      {reels?.length > 0 && (
        <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
          <Text style={{ color: C.white, fontSize: 24, fontWeight: '900', letterSpacing: -0.5 }}>Reels</Text>
          <IconButton icon={Plus} size={40} bg="rgba(255,255,255,0.2)" color={C.white} onPress={pick} />
        </View>
      )}
      {fresh > 0 && (
        <Animated.View entering={FadeInUp.springify()} exiting={FadeOut} style={[styles.freshWrap, { top: insets.top + 58 }]}>
          <Press onPress={showFresh} style={styles.fresh}>
            <ArrowUp size={16} color={C.white} />
            <Text style={{ color: C.white, fontWeight: '800' }}>
              {fresh} new reel{fresh === 1 ? '' : 's'}
            </Text>
          </Press>
        </Animated.View>
      )}
      <Sheet visible={!!draft} onClose={() => !uploading && setDraft(null)} title="New reel">
        <Text style={[T.muted, { marginBottom: 12 }]}>Videos up to 60 seconds. Keep it fun and respectful — reels are public.</Text>
        <Input placeholder="Write a caption…" value={caption} onChangeText={setCaption} multiline maxLength={300} />
        <Button style={{ marginTop: 16 }} size="lg" title={uploading ? 'Uploading…' : 'Share reel'} icon={Clapperboard} loading={uploading} onPress={post} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  pauseIcon: { width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center', paddingLeft: 5 },
  bigHeart: { position: 'absolute' },
  topFade: { position: 'absolute', left: 0, right: 0, top: 0, height: 140 },
  bottomFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 300 },
  side: { position: 'absolute', right: 10, alignItems: 'center', gap: 20 },
  sideBtn: { alignItems: 'center', gap: 3 },
  sideText: { color: C.white, fontWeight: '800', fontSize: 13, textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 4 },
  caption: { position: 'absolute', left: 16, right: 84 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  authorName: { color: C.white, fontSize: 16, fontWeight: '800' },
  officialLogo: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: C.white },
  officialPill: { backgroundColor: 'rgba(255,255,255,0.22)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: 'rgba(255,255,255,0.2)' },
  bar: { height: 3, backgroundColor: C.white },
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  freshWrap: { position: 'absolute', alignSelf: 'center' },
  fresh: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.primary, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 999 },
});
