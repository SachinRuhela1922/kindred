import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Briefcase, Building2, GraduationCap, LocateFixed, MapPin, Plus, Ruler, X } from 'lucide-react-native';
import { api, mediaUrl, uploadPhoto } from '../api';
import { GENDER_LABEL, INTEREST_OPTIONS, INTERESTED_LABEL, LOOKING_FOR, PROMPTS } from '../format';
import { getLocation } from '../location';
import { C, R, T } from '../theme';
import { Button, Chip, IconButton, Input, Sheet, tap } from './ui';

export const MAX_PHOTOS = 6;
export const emptyProfile = { name: '', age: '', gender: '', interestedIn: 'everyone', city: '', bio: '', interests: [], photos: [], jobTitle: '', company: '', school: '', height: '', lookingFor: '', prompts: [] };
export const toForm = (p) => ({ ...emptyProfile, ...p, age: p?.age ? String(p.age) : '', height: p?.height ? String(p.height) : '', prompts: p?.prompts || [], interests: p?.interests || [], photos: p?.photos || [] });
export const toPayload = ({ coords, ...f }) => ({ ...f, age: Number(f.age), height: f.height ? Number(f.height) : null, prompts: f.prompts.filter((p) => p.a.trim()) });

export function Label({ children, hint }) {
  return (
    <View style={{ marginBottom: 10, marginTop: 4 }}>
      <Text style={{ fontSize: 15, fontWeight: '800', color: C.text }}>{children}</Text>
      {!!hint && <Text style={[T.small, { marginTop: 2 }]}>{hint}</Text>}
    </View>
  );
}

export function Choices({ options, value, onChange, multiple, max }) {
  const on = (k) => (multiple ? value.includes(k) : value === k);
  const toggle = (k) => {
    if (!multiple) return onChange(k);
    if (value.includes(k)) onChange(value.filter((x) => x !== k));
    else if (!max || value.length < max) onChange([...value, k]);
  };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map(([k, label]) => (
        <Chip key={k} label={label} selected={on(k)} onPress={() => toggle(k)} />
      ))}
    </View>
  );
}

export function PhotoGrid({ photos, onChange }) {
  const { width } = useWindowDimensions();
  const [busy, setBusy] = useState(0);
  const size = (width - 40 - 20) / 3;

  const add = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: MAX_PHOTOS - photos.length, quality: 0.85 });
    if (res.canceled) return;
    const assets = res.assets.slice(0, MAX_PHOTOS - photos.length);
    setBusy(assets.length);
    let list = photos;
    for (const a of assets) {
      try {
        const up = await uploadPhoto(a);
        list = [...list, up];
        onChange(list);
      } catch (err) {
        Alert.alert('Upload failed', err.message);
      } finally {
        setBusy((n) => n - 1);
      }
    }
  };
  const remove = (ph) => {
    tap();
    onChange(photos.filter((x) => x.url !== ph.url));
    if (ph.publicId) api('/upload', { method: 'DELETE', body: { publicId: ph.publicId } }).catch(() => {});
  };
  const makeMain = (i) => {
    if (!i) return;
    tap();
    const next = [...photos];
    const [p] = next.splice(i, 1);
    onChange([p, ...next]);
  };

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {Array.from({ length: MAX_PHOTOS }).map((_, i) => {
        const ph = photos[i];
        const loading = !ph && i < photos.length + busy;
        return (
          <Pressable key={ph?.url || 'slot' + i} onPress={ph ? () => makeMain(i) : add} onLongPress={ph ? () => remove(ph) : undefined} style={[styles.slot, { width: size, height: size * 1.3 }, !ph && styles.slotEmpty]}>
            {ph ? (
              <>
                <Image source={{ uri: mediaUrl(ph.url) }} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
                {i === 0 && (
                  <View style={styles.mainTag}>
                    <Text style={{ color: C.white, fontSize: 11, fontWeight: '800' }}>MAIN</Text>
                  </View>
                )}
                <IconButton icon={X} size={26} bg={C.white} color={C.text} onPress={() => remove(ph)} style={{ position: 'absolute', right: 6, top: 6 }} />
              </>
            ) : loading ? (
              <ActivityIndicator color={C.primary} />
            ) : (
              <View style={styles.plus}>
                <Plus size={20} color={C.white} strokeWidth={3} />
              </View>
            )}
          </Pressable>
        );
      })}
      <Text style={[T.small, { width: '100%' }]}>Tap a photo to make it your main one. Add at least 1 — profiles with 4+ photos get more matches.</Text>
    </View>
  );
}

export function BasicsFields({ f, set }) {
  const [locBusy, setLocBusy] = useState(false);
  const useLocation = async () => {
    setLocBusy(true);
    try {
      const loc = await getLocation();
      set({ coords: loc, ...(loc.city ? { city: loc.city } : {}) });
    } catch (err) {
      Alert.alert('Location', err.message);
    } finally {
      setLocBusy(false);
    }
  };
  return (
    <View style={{ gap: 18 }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Input style={{ flex: 1 }} label="First name" value={f.name} onChangeText={(name) => set({ name })} placeholder="Your name" maxLength={60} />
        <Input style={{ width: 100 }} label="Age" value={f.age} onChangeText={(age) => set({ age: age.replace(/\D/g, '').slice(0, 3) })} placeholder="18+" keyboardType="number-pad" />
      </View>
      <View>
        <Label>I am a</Label>
        <Choices options={['female', 'male', 'other'].map((k) => [k, GENDER_LABEL[k]])} value={f.gender} onChange={(gender) => set({ gender })} />
      </View>
      <View>
        <Label>Show me</Label>
        <Choices options={['female', 'male', 'everyone'].map((k) => [k, INTERESTED_LABEL[k]])} value={f.interestedIn} onChange={(interestedIn) => set({ interestedIn })} />
      </View>
      <Input
        label="City"
        icon={MapPin}
        value={f.city}
        onChangeText={(city) => set({ city })}
        placeholder="Where do you live?"
        maxLength={60}
        right={locBusy ? <ActivityIndicator color={C.primary} /> : <IconButton icon={LocateFixed} size={34} bg={C.primarySoft} color={C.primary} onPress={useLocation} />}
        hint="Tap the target to use your current location (needed for distance)"
      />
    </View>
  );
}

export function AboutFields({ f, set }) {
  return (
    <View style={{ gap: 18 }}>
      <View>
        <Label>I'm looking for</Label>
        <Choices options={Object.entries(LOOKING_FOR).map(([k, v]) => [k, `${v.emoji} ${v.label}`])} value={f.lookingFor} onChange={(lookingFor) => set({ lookingFor })} />
      </View>
      <Input label="About me" value={f.bio} onChangeText={(bio) => set({ bio })} placeholder="A few lines about you, what you love and what you're looking for…" multiline maxLength={500} hint={`${f.bio.length}/500`} />
    </View>
  );
}

export function InterestFields({ f, set }) {
  return (
    <View>
      <Label hint={`${f.interests.length}/12 selected`}>Interests</Label>
      <Choices options={INTEREST_OPTIONS.map((k) => [k, k])} value={f.interests} onChange={(interests) => set({ interests })} multiple max={12} />
    </View>
  );
}

export function WorkFields({ f, set }) {
  return (
    <View style={{ gap: 14 }}>
      <Input label="Job title" icon={Briefcase} value={f.jobTitle} onChangeText={(jobTitle) => set({ jobTitle })} placeholder="e.g. Product Designer" maxLength={60} />
      <Input label="Company" icon={Building2} value={f.company} onChangeText={(company) => set({ company })} placeholder="Where you work" maxLength={60} />
      <Input label="School" icon={GraduationCap} value={f.school} onChangeText={(school) => set({ school })} placeholder="College or university" maxLength={80} />
      <Input label="Height (cm)" icon={Ruler} value={f.height} onChangeText={(h) => set({ height: h.replace(/\D/g, '').slice(0, 3) })} placeholder="e.g. 170" keyboardType="number-pad" />
    </View>
  );
}

export function PromptFields({ f, set }) {
  const [picking, setPicking] = useState(false);
  const used = new Set(f.prompts.map((p) => p.q));
  const update = (i, a) => set({ prompts: f.prompts.map((p, j) => (j === i ? { ...p, a } : p)) });
  return (
    <View style={{ gap: 12 }}>
      <Label hint="Answer up to 3 — they make great conversation starters">Prompts</Label>
      {f.prompts.map((p, i) => (
        <View key={p.q} style={styles.prompt}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={{ flex: 1, fontWeight: '800', color: C.primary }}>{p.q}</Text>
            <IconButton icon={X} size={28} onPress={() => set({ prompts: f.prompts.filter((_, j) => j !== i) })} />
          </View>
          <Input value={p.a} onChangeText={(a) => update(i, a)} placeholder="Your answer…" multiline maxLength={200} />
        </View>
      ))}
      {f.prompts.length < 3 && <Button variant="outline" icon={Plus} title="Add a prompt" onPress={() => setPicking(true)} />}
      <Sheet visible={picking} onClose={() => setPicking(false)} title="Pick a prompt">
        <View style={{ gap: 8 }}>
          {PROMPTS.filter((q) => !used.has(q)).map((q) => (
            <Chip
              key={q}
              label={q}
              onPress={() => {
                set({ prompts: [...f.prompts, { q, a: '' }] });
                setPicking(false);
              }}
            />
          ))}
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { borderRadius: R.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft },
  slotEmpty: { borderWidth: 2, borderStyle: 'dashed', borderColor: C.border },
  plus: { width: 34, height: 34, borderRadius: 17, backgroundColor: C.primary, alignItems: 'center', justifyContent: 'center' },
  mainTag: { position: 'absolute', left: 6, bottom: 6, backgroundColor: C.primary, borderRadius: R.full, paddingHorizontal: 8, paddingVertical: 2 },
  prompt: { borderWidth: 1, borderColor: C.border, borderRadius: R.lg, padding: 14, gap: 8 },
});
