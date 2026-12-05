import { useEffect, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Tabs } from 'expo-router';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { Clapperboard, Flame, Heart, MessageCircle, User } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Gate from '../../src/components/Gate';
import { tap } from '../../src/components/ui';
import { useSession } from '../../src/session';
import { C } from '../../src/theme';

/** Tab icon that pops when selected, with a small indicator and an optional count bubble. */
function TabIcon({ Icon, focused, color, fillActive = true, count, dark }) {
  const on = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    on.value = withSpring(focused ? 1 : 0, { damping: 12, stiffness: 260 });
  }, [focused, on]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: 1 + on.value * 0.14 }, { translateY: -on.value * 2 }] }));
  const dotStyle = useAnimatedStyle(() => ({ opacity: on.value, width: 4 + on.value * 14 }));
  return (
    <View style={styles.wrap}>
      <Animated.View style={iconStyle}>
        <Icon size={26} color={color} fill={focused && fillActive ? color : 'transparent'} strokeWidth={focused ? 2.3 : 2} />
      </Animated.View>
      <Animated.View style={[styles.dot, { backgroundColor: dark ? C.white : C.primary }, dotStyle]} />
      {count > 0 && (
        <View style={[styles.count, { borderColor: dark ? '#000' : C.bg }]}>
          <Text style={styles.countText}>{count > 99 ? '99+' : count}</Text>
        </View>
      )}
    </View>
  );
}

export default function TabsLayout() {
  const { likesCount, unreadTotal } = useSession();
  const insets = useSafeAreaInsets();
  const bar = { height: 60 + insets.bottom, paddingTop: 8, elevation: 0, borderTopWidth: StyleSheet.hairlineWidth };
  const light = { ...bar, backgroundColor: C.bg, borderTopColor: C.border };
  const dark = { ...bar, backgroundColor: '#000', borderTopColor: '#1f1f23' };
  // Stable icon renderers, so the icons keep their animation state across re-renders
  const icons = useMemo(() => {
    const make = (Icon, opts = {}) =>
      function Icn({ focused, color }) {
        return <TabIcon Icon={Icon} focused={focused} color={color} {...opts} />;
      };
    return { discover: make(Flame), reels: make(Clapperboard, { fillActive: false, dark: true }), me: make(User) };
  }, []);
  const likesIcon = useMemo(() => {
    const Icn = ({ focused, color }) => <TabIcon Icon={Heart} focused={focused} color={color} count={likesCount} />;
    return Icn;
  }, [likesCount]);
  const chatsIcon = useMemo(() => {
    const Icn = ({ focused, color }) => <TabIcon Icon={MessageCircle} focused={focused} color={color} count={unreadTotal} />;
    return Icn;
  }, [unreadTotal]);
  return (
    <Gate need="profile">
      <Tabs
        screenListeners={{ tabPress: () => tap() }}
        screenOptions={{
          headerShown: false,
          tabBarShowLabel: false,
          tabBarActiveTintColor: C.primary,
          tabBarInactiveTintColor: '#b4b4bf',
          tabBarStyle: light,
          sceneStyle: { backgroundColor: C.bg },
          animation: 'shift',
        }}
      >
        <Tabs.Screen name="discover" options={{ title: 'Discover', tabBarIcon: icons.discover }} />
        <Tabs.Screen
          name="reels"
          options={{ title: 'Reels', lazy: false, tabBarIcon: icons.reels, tabBarStyle: dark, tabBarActiveTintColor: C.white, tabBarInactiveTintColor: '#6b6b76', sceneStyle: { backgroundColor: '#000' } }}
        />
        <Tabs.Screen name="likes" options={{ title: 'Likes', tabBarIcon: likesIcon }} />
        <Tabs.Screen name="chats" options={{ title: 'Chats', tabBarIcon: chatsIcon }} />
        <Tabs.Screen name="me" options={{ title: 'Profile', tabBarIcon: icons.me }} />
      </Tabs>
    </Gate>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', width: 52, height: 40 },
  dot: { height: 4, borderRadius: 2, marginTop: 4 },
  count: { position: 'absolute', top: -4, right: 2, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 2 },
  countText: { color: C.white, fontSize: 10, fontWeight: '900' },
});
