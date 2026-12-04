import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ChevronDown, Headphones, MessageSquareHeart, Send, Star } from 'lucide-react-native';
import { api } from '../src/api';
import Gate from '../src/components/Gate';
import { Badge, Button, Header, Input, Screen, Segmented, tap } from '../src/components/ui';
import { timeAgo } from '../src/format';
import { useSession } from '../src/session';
import { C, R, T } from '../src/theme';

const FAQ = [
  ['How does matching work?', 'Swipe right (or tap the heart) to like someone. If they like you back, it is a match and you can chat, call and video call.'],
  ['What is a Super Like?', 'A Super Like tells someone you are really interested — they see it before they swipe. You get 5 every day.'],
  ['How do I get verified?', 'Profile → Get verified, take a selfie copying the pose, and our team will review it.'],
  ['Is Kindred free?', 'Yes — everything is free: unlimited likes, see who likes you, rewind, incognito and a free Boost every few hours. You get 5 Super Likes every day.'],
  ['How do I delete my account?', 'Settings → Delete account. This permanently removes all your data.'],
  ['Are calls private?', 'Yes. Voice and video calls go directly between you and your match and are not recorded.'],
];

function Help() {
  const { toast } = useSession();
  const [tab, setTab] = useState('help');
  const [open, setOpen] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [form, setForm] = useState({ subject: '', message: '' });
  const [fb, setFb] = useState({ rating: 0, message: '' });
  const [busy, setBusy] = useState(false);
  const load = () =>
    api('/tickets')
      .then((r) => setTickets(r.tickets))
      .catch(() => {});
  useEffect(() => {
    load();
  }, []);

  const send = async (body, reset) => {
    setBusy(true);
    try {
      await api('/tickets', { method: 'POST', body });
      reset();
      load();
      toast(body.kind === 'feedback' ? 'Thanks for your feedback! 💖' : "Message sent — we'll reply here", 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const mine = tickets.filter((t) => t.kind === 'support');
  return (
    <Screen>
      <Header back title="Help & feedback" />
      <Segmented
        style={{ marginHorizontal: 16, marginBottom: 6 }}
        value={tab}
        onChange={setTab}
        options={[
          ['help', 'Support', Headphones],
          ['feedback', 'Feedback', MessageSquareHeart],
        ]}
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 16 }} keyboardShouldPersistTaps="handled">
        {tab === 'help' ? (
          <>
            <View style={styles.box}>
              {FAQ.map(([q, a], i) => (
                <View key={q} style={i > 0 && { borderTopWidth: 1, borderTopColor: C.border }}>
                  <Pressable
                    onPress={() => {
                      tap();
                      setOpen(open === i ? null : i);
                    }}
                    style={styles.faqQ}
                  >
                    <Text style={{ flex: 1, fontWeight: '700', fontSize: 15 }}>{q}</Text>
                    <ChevronDown size={18} color={C.muted} style={{ transform: [{ rotate: open === i ? '180deg' : '0deg' }] }} />
                  </Pressable>
                  {open === i && <Text style={[T.muted, { paddingHorizontal: 16, paddingBottom: 14 }]}>{a}</Text>}
                </View>
              ))}
            </View>
            <View style={[styles.box, { padding: 16, gap: 12 }]}>
              <Text style={T.h3}>Still need help?</Text>
              <Input placeholder="Subject" value={form.subject} onChangeText={(subject) => setForm({ ...form, subject })} maxLength={120} />
              <Input placeholder="Describe the issue…" value={form.message} onChangeText={(message) => setForm({ ...form, message })} multiline maxLength={2000} />
              <Button icon={Send} title="Send message" loading={busy} disabled={!form.subject || form.message.length < 5} onPress={() => send({ kind: 'support', ...form }, () => setForm({ subject: '', message: '' }))} />
            </View>
            {mine.length > 0 && <Text style={T.label}>Your requests</Text>}
            {mine.map((t) => (
              <View key={t.id} style={[styles.box, { padding: 16, gap: 6 }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[T.h3, { flex: 1 }]}>{t.subject}</Text>
                  <Badge text={t.status} tone={t.status === 'answered' ? 'success' : t.status === 'closed' ? 'muted' : 'warning'} />
                </View>
                <Text style={T.muted}>{t.message}</Text>
                {!!t.reply && (
                  <View style={styles.reply}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: C.primary, marginBottom: 4 }}>Kindred Support · {timeAgo(t.repliedAt)}</Text>
                    <Text style={T.body}>{t.reply}</Text>
                  </View>
                )}
              </View>
            ))}
          </>
        ) : (
          <View style={[styles.box, { padding: 20, gap: 16, alignItems: 'center' }]}>
            <Text style={T.h2}>How are we doing?</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable
                  key={n}
                  onPress={() => {
                    tap();
                    setFb({ ...fb, rating: n });
                  }}
                  hitSlop={6}
                >
                  <Star size={40} color={n <= fb.rating ? C.gold : C.soft2} fill={n <= fb.rating ? C.gold : 'transparent'} />
                </Pressable>
              ))}
            </View>
            <Input style={{ alignSelf: 'stretch' }} placeholder="What do you love? What should we improve?" value={fb.message} onChangeText={(message) => setFb({ ...fb, message })} multiline />
            <Button title="Send feedback" loading={busy} disabled={!fb.rating || fb.message.length < 5} onPress={() => send({ kind: 'feedback', ...fb }, () => setFb({ rating: 0, message: '' }))} />
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

export default function HelpScreen() {
  return (
    <Gate need="profile">
      <Help />
    </Gate>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: R.lg, borderWidth: 1, borderColor: C.border, overflow: 'hidden' },
  faqQ: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
  reply: { backgroundColor: C.primarySoft, padding: 12, borderRadius: R.md, marginTop: 6 },
});
