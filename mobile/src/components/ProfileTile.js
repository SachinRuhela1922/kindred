import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { MapPin } from 'lucide-react-native';
import { mediaUrl } from '../api';
import { C, R } from '../theme';
import { VerifiedBadge } from './ui';

/** Photo tile for grids (search, favorites). */
export default function ProfileTile({ p, width }) {
  return (
    <Pressable onPress={() => router.push('/u/' + encodeURIComponent(p.email))} style={[styles.tile, { width, height: width * 1.35 }]}>
      <Image source={{ uri: mediaUrl(p.photos[0]?.url, 540) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
      <LinearGradient colors={['transparent', 'rgba(0,0,0,0.8)']} locations={[0.5, 1]} style={StyleSheet.absoluteFill} />
      {p.online && <View style={styles.dot} />}
      {p.compatibility != null && (
        <View style={styles.compat}>
          <Text style={{ color: C.primary, fontWeight: '800', fontSize: 11 }}>{p.compatibility}%</Text>
        </View>
      )}
      <View style={styles.info}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Text style={styles.name} numberOfLines={1}>
            {p.name}
            {p.age != null && `, ${p.age}`}
          </Text>
          {p.verified && <VerifiedBadge size={15} />}
        </View>
        {(p.distanceKm != null || !!p.city) && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
            <MapPin size={12} color="rgba(255,255,255,0.85)" />
            <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12 }}>{p.distanceKm != null ? `${p.distanceKm} km` : p.city}</Text>
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { borderRadius: R.lg, overflow: 'hidden', backgroundColor: C.soft2 },
  dot: { position: 'absolute', top: 10, right: 10, width: 12, height: 12, borderRadius: 6, backgroundColor: C.online, borderWidth: 2, borderColor: C.white },
  compat: { position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(255,255,255,0.92)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: R.full },
  info: { position: 'absolute', left: 10, right: 10, bottom: 10 },
  name: { color: C.white, fontWeight: '800', fontSize: 15, flexShrink: 1 },
});
