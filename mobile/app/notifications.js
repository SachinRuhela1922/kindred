import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { BadgeCheck, Bell, Clapperboard, Headphones, Heart, Megaphone, PhoneMissed, Sparkles, Star, Trash2 } from 'lucide-react-native';
import { api } from '../src/api';
import Gate from '../src/components/Gate';
import { Empty, Header, IconButton, Loader, Screen } from '../src/components/ui';
import { timeAgo } from '../src/format';
import { openNotification, useSession } from '../src/session';
import { C, T } from '../src/theme';

const ICON = {
  match: [Sparkles, C.primary],
  like: [Heart, C.primary],
  superlike: [Star, C.sky],
  call: [PhoneMissed, C.danger],
  verification: [BadgeCheck, C.sky],
  support: [Headphones, C.violet],
  reel: [Clapperboard, C.gold],
  system: [Megaphone, C.success],
};

function Notifications() {
  const { socket, setNotifUnread } = useSession();
  const [items, setItems] = useState(null);
  useEffect(() => {
    api('/notifications')
      .then((r) => {
        setItems(r.items);
        return api('/notifications/read', { method: 'POST' });
      })
      .then(() => setNotifUnread(0))
      .catch(() => setItems((x) => x || []));
  }, [setNotifUnread]);
  useEffect(() => {
    if (!socket) return;
    const h = (n) => n.id && setItems((l) => [{ ...n, read: true }, ...(l || [])]);
    socket.on('notify', h);
    return () => socket.off('notify', h);
  }, [socket]);

  const clear = async () => {
    await api('/notifications', { method: 'DELETE' }).catch(() => {});
    setItems([]);
  };

  return (
    <Screen>
      <Header back title="Notifications" right={items?.length > 0 && <IconButton icon={Trash2} size={40} onPress={clear} />} />
      {!items ? (
        <Loader />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n, i) => n.id || String(i)}
          contentContainerStyle={{ padding: 8, flexGrow: 1 }}
          ListEmptyComponent={<Empty icon={Bell} title="You're all caught up" text="Matches, likes and updates will show up here." />}
          renderItem={({ item: n }) => {
            const [Icon, color] = ICON[n.type] || [Bell, C.primary];
            return (
              <Pressable onPress={() => openNotification(n.type, n.data)} style={({ pressed }) => [styles.row, !n.read && { backgroundColor: C.primarySoft }, pressed && { backgroundColor: C.soft }]}>
                <View style={[styles.icon, { backgroundColor: color + '1a' }]}>
                  <Icon size={20} color={color} fill={n.type === 'match' || n.type === 'superlike' ? color : 'transparent'} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: '700', fontSize: 15 }}>{n.title}</Text>
                  {!!n.body && (
                    <Text style={T.muted} numberOfLines={2}>
                      {n.body}
                    </Text>
                  )}
                  <Text style={[T.small, { marginTop: 2 }]}>{timeAgo(n.at)}</Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </Screen>
  );
}

export default function NotificationsScreen() {
  return (
    <Gate need="profile">
      <Notifications />
    </Gate>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: 18 },
  icon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
});
