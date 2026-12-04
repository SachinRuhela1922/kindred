import { forwardRef, memo, useCallback, useImperativeHandle, useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { Extrapolation, interpolate, useAnimatedReaction, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { Briefcase, ChevronUp, Heart, MapPin, Sparkles, Star, X, Zap } from 'lucide-react-native';
import { LOOKING_FOR } from '../format';
import { C, GRAD, R, shadowLg } from '../theme';
import { NameLine, PhotoCarousel } from './Profile';
import { tap } from './ui';

const BTN = 66;
const openProfile = (email) => router.push({ pathname: '/u/[email]', params: { email, from: 'deck' } });

const SWIPE_X = 110;
const SWIPE_UP = 140;
const FLING = 900; // px/s that counts as a throw even if the card hasn't moved far
const SPRING = { damping: 18, stiffness: 220, mass: 0.7 };

const haptic = (kind) => {
  if (kind === 'arm') Haptics.selectionAsync().catch(() => {});
  else Haptics.impactAsync(kind === 'super' ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
};

function Stamp({ text, color, style }) {
  return (
    <Animated.View style={[styles.stamp, { borderColor: color }, style]} pointerEvents="none">
      <Text style={[styles.stampText, { color }]}>{text}</Text>
    </Animated.View>
  );
}

/** The photo, gradient and text of a card — memoised so dragging never re-renders it. */
const CardFace = memo(function CardFace({ p, height, isTop }) {
  const lf = LOOKING_FOR[p.lookingFor];
  return (
    <PhotoCarousel photos={p.photos} height={height} radius={R.xl}>
      <LinearGradient colors={['rgba(0,0,0,0.28)', 'transparent', 'transparent', 'rgba(0,0,0,0.35)', 'rgba(0,0,0,0.92)']} locations={[0, 0.16, 0.42, 0.6, 1]} style={StyleSheet.absoluteFill} pointerEvents="none" />
      <View style={styles.topBadges} pointerEvents="none">
        {p.superLikedYou && (
          <View style={[styles.tag, { backgroundColor: C.sky }]}>
            <Star size={13} color={C.white} fill={C.white} />
            <Text style={styles.tagText}>Super Liked you</Text>
          </View>
        )}
        {p.boosted && (
          <View style={[styles.tag, { backgroundColor: C.violet }]}>
            <Zap size={13} color={C.white} fill={C.white} />
            <Text style={styles.tagText}>Boosted</Text>
          </View>
        )}
        {p.compatibility != null && (
          <View style={[styles.tag, { backgroundColor: 'rgba(255,255,255,0.92)' }]}>
            <Sparkles size={13} color={C.primary} />
            <Text style={[styles.tagText, { color: C.primary }]}>{p.compatibility}% match</Text>
          </View>
        )}
      </View>
      <Pressable style={styles.info} disabled={!isTop} onPress={() => (tap(), openProfile(p.email))}>
        {p.online && (
          <View style={[styles.tag, { backgroundColor: 'rgba(34,197,94,0.9)', alignSelf: 'flex-start', marginBottom: 8 }]}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: C.white }} />
            <Text style={styles.tagText}>Active now</Text>
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
          <View style={{ flex: 1, gap: 6 }}>
            <NameLine p={p} light size={30} />
            {(p.jobTitle || p.company) && (
              <View style={styles.line}>
                <Briefcase size={15} color={C.white} />
                <Text style={styles.lineText} numberOfLines={1}>
                  {[p.jobTitle, p.company].filter(Boolean).join(' at ')}
                </Text>
              </View>
            )}
            {(p.distanceKm != null || p.city) && (
              <View style={styles.line}>
                <MapPin size={15} color={C.white} />
                <Text style={styles.lineText}>{p.distanceKm != null ? `${p.distanceKm} km away` : p.city}</Text>
              </View>
            )}
            {(lf || p.sharedInterests?.length > 0) && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                {lf && (
                  <View style={[styles.tag, { backgroundColor: 'rgba(255,255,255,0.22)' }]}>
                    <Text style={styles.tagText}>
                      {lf.emoji} {lf.label}
                    </Text>
                  </View>
                )}
                {p.sharedInterests?.slice(0, 2).map((t) => (
                  <View key={t} style={[styles.tag, { backgroundColor: 'rgba(253,38,122,0.85)' }]}>
                    <Sparkles size={11} color={C.white} />
                    <Text style={styles.tagText}>{t}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
          <View style={styles.more}>
            <ChevronUp size={22} color={C.white} strokeWidth={2.6} />
          </View>
        </View>
      </Pressable>
    </PhotoCarousel>
  );
});

/**
 * One profile card. The top card can be dragged: right = like, left = pass, up = Super Like.
 * Dragging and the fly-away animation run on the UI thread (Reanimated + Gesture Handler),
 * so the card follows the finger smoothly even while JS is busy.
 * `drag` (0..1) is shared with the parent so the card underneath grows as the top one moves.
 * The Nope / Like buttons on the card (and the parent, via ref.swipe) throw it with the same animation.
 */
const SwipeCard = forwardRef(function SwipeCard({ p, isTop, width, height, onSwipe, drag }, ref) {
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const flying = useSharedValue(false);
  const armed = useSharedValue(0); // which way we last buzzed for: -1 nope, 1 like, 2 super

  const done = useCallback((action) => onSwipe(p, action), [onSwipe, p]);

  const fly = useCallback(
    (action, velocity) => {
      'worklet';
      if (flying.value) return;
      flying.value = true;
      scheduleOnRN(haptic, action);
      const v = Math.min(Math.abs(velocity || 0), 4000);
      const duration = Math.max(170, 300 - v / 20);
      const toX = action === 'like' ? width * 1.5 : action === 'pass' ? -width * 1.5 : tx.value * 0.3;
      const toY = action === 'super' ? -height * 1.3 : ty.value + 60;
      ty.value = withTiming(toY, { duration });
      tx.value = withTiming(toX, { duration }, (finished) => {
        if (finished) scheduleOnRN(done, action);
      });
    },
    [done, width, height, tx, ty, flying]
  );

  useImperativeHandle(ref, () => ({ swipe: (action) => scheduleOnUI(fly, action, 0) }), [fly]);

  // Tell the card underneath how far this one has been dragged
  useAnimatedReaction(
    () => (isTop ? Math.min(1, Math.max(Math.abs(tx.value) / width, -ty.value / height)) : -1),
    (v) => {
      if (v >= 0) drag.value = v;
    },
    [isTop, width, height]
  );

  const panConfig = useMemo(
    () => ({
      enabled: isTop,
      activeOffsetX: [-10, 10],
      activeOffsetY: [-10, 10],
      onUpdate: (e) => {
        'worklet';
        if (flying.value) return;
        tx.value = e.translationX;
        ty.value = e.translationY;
        const zone = e.translationX > SWIPE_X ? 1 : e.translationX < -SWIPE_X ? -1 : e.translationY < -SWIPE_UP ? 2 : 0;
        if (zone !== armed.value) {
          armed.value = zone;
          if (zone !== 0) scheduleOnRN(haptic, 'arm');
        }
      },
      onDeactivate: (e) => {
        'worklet';
        armed.value = 0;
        if (flying.value) return;
        const x = e.translationX;
        const y = e.translationY;
        if (x > SWIPE_X || (e.velocityX > FLING && x > 30)) fly('like', e.velocityX);
        else if (x < -SWIPE_X || (e.velocityX < -FLING && x < -30)) fly('pass', e.velocityX);
        else if ((y < -SWIPE_UP || (e.velocityY < -FLING && y < -40)) && Math.abs(x) < SWIPE_X) fly('super', e.velocityY);
        else {
          tx.value = withSpring(0, SPRING);
          ty.value = withSpring(0, SPRING);
        }
      },
    }),
    [isTop, fly, tx, ty, flying, armed]
  );
  const pan = usePanGesture(panConfig);

  const cardStyle = useAnimatedStyle(() => {
    if (!isTop) return { transform: [{ scale: 0.94 + 0.06 * drag.value }, { translateY: 14 * (1 - drag.value) }] };
    const rotate = interpolate(tx.value, [-width, 0, width], [-12, 0, 12], Extrapolation.CLAMP);
    return { transform: [{ translateX: tx.value }, { translateY: ty.value }, { rotate: `${rotate}deg` }] };
  }, [isTop, width]);
  const likeStyle = useAnimatedStyle(() => ({ opacity: interpolate(tx.value, [20, SWIPE_X], [0, 1], Extrapolation.CLAMP) }));
  const nopeStyle = useAnimatedStyle(() => ({ opacity: interpolate(tx.value, [-SWIPE_X, -20], [1, 0], Extrapolation.CLAMP) }));
  const superStyle = useAnimatedStyle(() => ({ opacity: interpolate(ty.value, [-SWIPE_UP, -30], [1, 0], Extrapolation.CLAMP) }));
  // The button you're dragging toward grows, the other one shrinks away
  const nopeBtnStyle = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(tx.value, [-SWIPE_X, 0, SWIPE_X], [1.18, 1, 0.8], Extrapolation.CLAMP) }], opacity: interpolate(tx.value, [0, SWIPE_X], [1, 0.4], Extrapolation.CLAMP) }));
  const likeBtnStyle = useAnimatedStyle(() => ({ transform: [{ scale: interpolate(tx.value, [-SWIPE_X, 0, SWIPE_X], [0.8, 1, 1.18], Extrapolation.CLAMP) }], opacity: interpolate(tx.value, [-SWIPE_X, 0], [0.4, 1], Extrapolation.CLAMP) }));
  const press = (action) => scheduleOnUI(fly, action, 0);

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.card, { width, height }, cardStyle]}>
        <CardFace p={p} height={height} isTop={isTop} />
        {isTop && (
          <>
            <Stamp text="LIKE" color="#22c55e" style={[{ left: 22, top: 50, transform: [{ rotate: '-16deg' }] }, likeStyle]} />
            <Stamp text="NOPE" color="#ff4458" style={[{ right: 22, top: 50, transform: [{ rotate: '16deg' }] }, nopeStyle]} />
            <Stamp text="SUPER LIKE" color={C.sky} style={[{ alignSelf: 'center', bottom: 240, transform: [{ rotate: '-8deg' }] }, superStyle]} />
          </>
        )}
        <View style={styles.buttons} pointerEvents={isTop ? 'box-none' : 'none'}>
          <Animated.View style={nopeBtnStyle}>
            <Pressable onPress={() => press('pass')} style={({ pressed }) => [styles.btn, styles.nope, pressed && styles.pressed]} hitSlop={8}>
              <X size={32} color="#ff4458" strokeWidth={3.2} />
            </Pressable>
          </Animated.View>
          <Animated.View style={likeBtnStyle}>
            <Pressable onPress={() => press('like')} style={({ pressed }) => [styles.btn, pressed && styles.pressed]} hitSlop={8}>
              <LinearGradient colors={GRAD.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: BTN / 2 }]} />
              <Heart size={32} color={C.white} fill={C.white} />
            </Pressable>
          </Animated.View>
        </View>
      </Animated.View>
    </GestureDetector>
  );
});

export default SwipeCard;

const styles = StyleSheet.create({
  card: { position: 'absolute', borderRadius: R.xl, backgroundColor: C.soft2, ...shadowLg },
  stamp: { position: 'absolute', borderWidth: 4, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 4, backgroundColor: 'rgba(0,0,0,0.08)' },
  stampText: { fontSize: 38, fontWeight: '900', letterSpacing: 2 },
  topBadges: { position: 'absolute', top: 24, left: 12, right: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: R.full },
  tagText: { color: C.white, fontWeight: '800', fontSize: 12 },
  info: { position: 'absolute', left: 18, right: 14, bottom: BTN + 34 },
  more: { width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.22)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  buttons: { position: 'absolute', left: 22, right: 22, bottom: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  btn: { width: BTN, height: BTN, borderRadius: BTN / 2, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 8 },
  nope: { backgroundColor: C.white },
  pressed: { transform: [{ scale: 0.88 }] },
  line: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lineText: { color: C.white, fontSize: 15, fontWeight: '600', flexShrink: 1 },
});
