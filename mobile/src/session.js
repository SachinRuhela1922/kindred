import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, AppState, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { BadgeCheck, Bell, Clapperboard, Headphones, Heart, Megaphone, MessageCircle, PhoneMissed, Sparkles, Star, WifiOff } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { io } from 'socket.io-client';
import { api, authApi, getApiToken, setApiToken, setOnAuthLost, SOCKET_ORIGIN, SOCKET_PATH, storage } from './api';
import { clearOffline, isOffline, onOfflineChange, readOffline, setOffline, setOfflineUser } from './offline';
import { appInForeground, onNotificationTap, registerPushToken, setupNotifications, showLocal, unregisterPushToken } from './notifications';
import { C, R, shadowLg } from './theme';

const SessionCtx = createContext(null);
export const useSession = () => useContext(SessionCtx);

/** Where tapping a notification of each type leads. */
export function openNotification(type, data = {}) {
  const email = data.email && encodeURIComponent(data.email);
  if (['message', 'match', 'call'].includes(type) && email) router.push('/chat/' + email);
  else if ((type === 'superlike' || type === 'like') && email) router.push('/u/' + email);
  else if (type === 'like') router.push('/likes');
  else if (type === 'verification') router.push('/verify');
  else if (type === 'support') router.push('/help');
  else if (type === 'reel') router.push('/reels');
  else router.push('/notifications');
}

const BANNER_ICON = {
  message: [MessageCircle, C.primary],
  match: [Sparkles, C.primary],
  like: [Heart, C.primary],
  superlike: [Star, C.sky],
  call: [PhoneMissed, C.danger],
  verification: [BadgeCheck, C.sky],
  support: [Headphones, C.violet],
  reel: [Clapperboard, C.gold],
  system: [Megaphone, C.success],
};

/**
 * Logged-in user (token + email), profile, one shared socket, live counters
 * (unread messages, likes, notifications) and in-app notification banners.
 */
export function SessionProvider({ children }) {
  const [email, setEmail] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [blocked, setBlocked] = useState(null);
  const [socket, setSocket] = useState(null);
  const [online, setOnline] = useState(new Set());
  const [unread, setUnread] = useState({});
  const [likesCount, setLikesCount] = useState(0);
  const [notifUnread, setNotifUnread] = useState(0);
  const [banner, setBanner] = useState(null);
  const [netError, setNetError] = useState(null);
  const [offline, setOfflineState] = useState(isOffline());
  useEffect(() => onOfflineChange(setOfflineState), []);
  const openChatRef = useRef(null);
  const offlineRef = useRef(false);
  offlineRef.current = offline;
  const pushTokenRef = useRef(null);

  /** Small top banner. kind: info | success | error, or a notification object. */
  const toast = useCallback((text, kind = 'info') => setBanner({ id: Date.now(), title: text, kind }), []);

  const clearLocal = useCallback(async () => {
    await storage.clear();
    clearOffline();
    setOfflineUser(null);
    setApiToken(null);
    setEmail(null);
    setProfile(null);
    setBlocked(null);
    setUnread({});
    setLikesCount(0);
    setNotifUnread(0);
    setLoading(false);
  }, []);

  // Restore the saved session on app start
  useEffect(() => {
    setOnAuthLost(() => clearLocal());
    storage
      .get()
      .then((saved) => {
        if (saved) {
          setApiToken(saved.token);
          setOfflineUser(saved.email);
          setEmail(saved.email);
        } else setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [clearLocal]);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setNetError(null);
    const saved = await readOffline('/me');
    if (saved?.profile) {
      setProfile(saved.profile);
      setLoading(false);
    }
    try {
      const r = await api('/me');
      setProfile(r.profile);
    } catch (err) {
      if (err.status === 403) setBlocked('banned');
      else if (err.status === 0 && !saved?.profile) setNetError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);
  const refreshProfile = useCallback(() => api('/me').then((r) => setProfile(r.profile)).catch(() => {}), []);

  useEffect(() => {
    if (email) loadProfile();
  }, [email, loadProfile]);

  /** After OTP verify / password login: the server hands us a session token. */
  const login = async (token, e) => {
    await storage.set(token, e);
    setApiToken(token);
    setOfflineUser(e);
    setBlocked(null);
    setProfile(null);
    setLoading(true);
    setEmail(e);
  };

  const logout = async () => {
    await unregisterPushToken(pushTokenRef.current);
    pushTokenRef.current = null;
    if (getApiToken()) await authApi('/logout').catch(() => {});
    await clearLocal();
  };

  const refreshCounts = useCallback(async () => {
    const [m, l, n] = await Promise.all([api('/matches').catch(() => null), api('/likes').catch(() => null), api('/notifications').catch(() => null)]);
    if (m) setUnread(Object.fromEntries(m.matches.filter((x) => x.unread).map((x) => [x.profile.email, x.unread])));
    if (l) setLikesCount(l.count);
    if (n) setNotifUnread(n.unread);
  }, []);

  // Notification permission + (in a real build) remote push token
  useEffect(() => {
    if (!email) return;
    setupNotifications().then(() => registerPushToken().then((t) => (pushTokenRef.current = t)));
  }, [email]);

  // Tapping a system notification opens the right screen
  useEffect(() => {
    if (!email) return;
    return onNotificationTap((data) => openNotification(data.type, data));
  }, [email]);

  // One socket per session once the profile exists
  const hasProfile = !!profile;
  useEffect(() => {
    if (!email || !hasProfile) return;
    const s = io(SOCKET_ORIGIN, { path: SOCKET_PATH, auth: { token: getApiToken(), active: appInForeground() } });
    setSocket(s);

    // Tell the server when the app is in the background, so it sends push notifications instead
    const appSub = AppState.addEventListener('change', (st) => {
      if (st === 'active' || st === 'background') s.emit('app:state', { active: st === 'active' });
      if (st === 'active') refreshCounts();
    });

    s.on('connect', () => {
      setOffline(false);
      if (offlineRef.current) refreshProfile(); // came back online: replace saved data with fresh
      s.emit('app:state', { active: appInForeground() });
      refreshCounts();
    });
    s.on('connect_error', (e) => (e.message === 'auth failed' ? clearLocal() : setOffline(true)));
    s.on('disconnect', (reason) => reason !== 'io client disconnect' && setOffline(true));
    s.on('presence', ({ email: who, online: on }) =>
      setOnline((prev) => {
        const n = new Set(prev);
        on ? n.add(who) : n.delete(who);
        return n;
      })
    );
    s.on('message:new', (m) => {
      if (m.from === email) return;
      if (m.from === openChatRef.current && appInForeground()) return;
      setUnread((u) => ({ ...u, [m.from]: (u[m.from] || 0) + 1 }));
    });
    s.on('notify', (n) => {
      if (n.id) setNotifUnread((c) => c + 1);
      if (n.type === 'match') refreshCounts();
      if (n.type === 'verification') refreshProfile();
      if (n.type === 'call' && n.data?.callId) return; // the call screen handles ringing
      const viewingChat = n.type === 'message' && n.data?.email === openChatRef.current;
      if (appInForeground()) {
        if (viewingChat) return;
        Haptics.notificationAsync(n.type === 'match' ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning).catch(() => {});
        setBanner({ ...n, id: Date.now() });
      } else {
        // App in the background but still connected → show a system notification
        showLocal(n.title, n.body, { ...n.data, type: n.type });
      }
    });
    s.on('match:removed', refreshCounts);
    // Likes badge stays exact: recount whenever someone likes, un-likes or matches
    let likesTimer;
    const recountLikes = () => {
      clearTimeout(likesTimer);
      likesTimer = setTimeout(() => api('/likes').then((l) => setLikesCount(l.count)).catch(() => {}), 300);
    };
    s.on('like:new', recountLikes);
    s.on('like:removed', recountLikes);
    s.on('match:new', recountLikes);
    s.on('profile:refresh', refreshProfile);
    s.on('account:blocked', ({ reason }) => setBlocked(reason));

    return () => {
      appSub.remove();
      s.close();
      setSocket(null);
    };
  }, [email, hasProfile, refreshCounts, refreshProfile, clearLocal]);

  const markRead = useCallback((who) => setUnread((u) => (u[who] ? { ...u, [who]: 0 } : u)), []);
  const setOpenChat = useCallback((who) => {
    openChatRef.current = who;
  }, []);

  const value = {
    email,
    profile,
    setProfile,
    refreshProfile,
    loading,
    blocked,
    netError,
    retry: loadProfile,
    login,
    logout,
    socket,
    online,
    unread,
    unreadTotal: Object.values(unread).reduce((a, b) => a + b, 0),
    markRead,
    setOpenChat,
    likesCount,
    setLikesCount,
    notifUnread,
    setNotifUnread,
    refreshCounts,
    toast,
  };

  return (
    <SessionCtx.Provider value={value}>
      {children}
      {offline && !!profile && <OfflineStrip />}
      {banner && <Banner key={banner.id} n={banner} onDone={() => setBanner(null)} />}
    </SessionCtx.Provider>
  );
}

/** Thin strip at the top while there's no connection; saved chats and data still work. */
function OfflineStrip() {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="none" style={[styles.offline, { top: insets.top + 4 }]}>
      <WifiOff size={14} color={C.white} />
      <Text style={{ color: C.white, fontWeight: '700', fontSize: 12 }}>You're offline · showing saved data</Text>
    </View>
  );
}

/** Slides down from the top; swipe up or wait to dismiss, tap to open. */
function Banner({ n, onDone }) {
  const insets = useSafeAreaInsets();
  const y = useRef(new Animated.Value(-160)).current;
  const hide = useCallback(() => Animated.timing(y, { toValue: -200, duration: 220, useNativeDriver: true }).start(onDone), [y, onDone]);
  useEffect(() => {
    Animated.spring(y, { toValue: 0, useNativeDriver: true, bounciness: 7 }).start();
    const t = setTimeout(hide, n.type ? 4500 : 3000);
    return () => clearTimeout(t);
  }, [y, hide, n.type]);
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 6,
      onPanResponderMove: (_e, g) => g.dy < 0 && y.setValue(g.dy),
      onPanResponderRelease: (_e, g) => (g.dy < -30 ? hide() : Animated.spring(y, { toValue: 0, useNativeDriver: true }).start()),
    })
  ).current;

  const isToast = !n.type;
  const [Icon, color] = isToast ? [Bell, n.kind === 'error' ? C.danger : n.kind === 'success' ? C.success : C.text] : BANNER_ICON[n.type] || [Bell, C.primary];
  return (
    <Animated.View {...pan.panHandlers} style={[styles.banner, { top: insets.top + 6, transform: [{ translateY: y }] }]}>
      <Pressable
        onPress={() => {
          if (!isToast) openNotification(n.type, n.data);
          hide();
        }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}
      >
        <View style={[styles.bannerIcon, { backgroundColor: color + '1a' }]}>
          <Icon size={20} color={color} fill={n.type === 'match' || n.type === 'superlike' ? color : 'transparent'} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontWeight: '700', fontSize: 15, color: C.text }} numberOfLines={1}>
            {n.title}
          </Text>
          {!!n.body && (
            <Text style={{ color: C.muted, fontSize: 14 }} numberOfLines={2}>
              {n.body}
            </Text>
          )}
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: { position: 'absolute', left: 12, right: 12, zIndex: 1000, backgroundColor: C.bg, borderRadius: R.lg, padding: 14, ...shadowLg },
  offline: { position: 'absolute', alignSelf: 'center', zIndex: 999, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(22,22,29,0.88)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: R.full },
  bannerIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
