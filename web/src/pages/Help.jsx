import { useEffect, useState } from 'react';
import { ChevronDown, Headphones, Loader2, MessageSquareHeart, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import PageHeader from '@/components/PageHeader';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';

const FAQ = [
  ['How does matching work?', 'Swipe right (or tap the heart) to like someone. If they like you back, it is a match and you can chat, call and video call.'],
  ['What is a Super Like?', 'A Super Like tells someone you are really interested — they see it before they swipe. You get 5 every day.'],
  ['How do I get verified?', 'Go to Profile → Get verified, take a selfie copying the pose, and our team will review it.'],
  ['Is Kindred free?', 'Yes — everything is free: unlimited likes, see who likes you, rewind, incognito and a free Boost every few hours. You get 5 Super Likes every day.'],
  ['How do I delete my account?', 'Settings → Delete account. This permanently removes all your data.'],
  ['Are calls private?', 'Yes. Voice and video calls go directly between you and your match and are not recorded.'],
];

export default function Help() {
  const [tickets, setTickets] = useState([]);
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState({ subject: '', message: '' });
  const [fb, setFb] = useState({ rating: 0, message: '' });
  const [busy, setBusy] = useState(false);
  const load = () => api('/tickets').then((r) => setTickets(r.tickets)).catch(() => {});
  useEffect(() => {
    load();
  }, []);

  const send = async (body, reset) => {
    setBusy(true);
    try {
      await api('/tickets', { method: 'POST', body });
      reset();
      load();
      toast.success(body.kind === 'feedback' ? 'Thanks for your feedback! 💖' : "Message sent — we'll reply here and notify you.");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pb-10">
      <PageHeader back title="Help & feedback" />
      <Tabs defaultValue="help" className="p-4">
        <TabsList className="w-full">
          <TabsTrigger value="help">
            <Headphones /> Support
          </TabsTrigger>
          <TabsTrigger value="feedback">
            <MessageSquareHeart /> Feedback
          </TabsTrigger>
        </TabsList>
        <TabsContent value="help" className="space-y-5">
          <section className="divide-y rounded-3xl border">
            {FAQ.map(([q, a], i) => (
              <div key={q}>
                <button onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left text-sm font-semibold">
                  {q}
                  <ChevronDown className={cn('h-4 w-4 shrink-0 transition', open === i && 'rotate-180')} />
                </button>
                {open === i && <p className="px-5 pb-4 text-sm text-muted-foreground">{a}</p>}
              </div>
            ))}
          </section>
          <section className="space-y-3 rounded-3xl border p-5">
            <h2 className="font-bold">Still need help? Contact us</h2>
            <Input placeholder="Subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} maxLength={120} />
            <Textarea placeholder="Describe the issue…" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} maxLength={2000} rows={4} />
            <Button variant="brand" className="w-full" disabled={busy || !form.subject || form.message.length < 5} onClick={() => send({ kind: 'support', ...form }, () => setForm({ subject: '', message: '' }))}>
              {busy && <Loader2 className="animate-spin" />} Send message
            </Button>
          </section>
          {tickets.filter((t) => t.kind === 'support').length > 0 && (
            <section className="space-y-3">
              <h2 className="font-bold">Your requests</h2>
              {tickets
                .filter((t) => t.kind === 'support')
                .map((t) => (
                  <div key={t.id} className="rounded-2xl border p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{t.subject}</span>
                      <Badge variant={t.status === 'answered' ? 'success' : t.status === 'closed' ? 'secondary' : 'warning'}>{t.status}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-muted-foreground">{t.message}</p>
                    {t.reply && (
                      <div className="mt-3 rounded-xl bg-accent p-3 text-sm">
                        <div className="mb-1 text-xs font-bold text-primary">Kindred Support · {timeAgo(t.repliedAt)}</div>
                        {t.reply}
                      </div>
                    )}
                  </div>
                ))}
            </section>
          )}
        </TabsContent>
        <TabsContent value="feedback">
          <section className="space-y-4 rounded-3xl border p-5 text-center">
            <h2 className="text-xl font-extrabold">How are we doing?</h2>
            <div className="flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => setFb({ ...fb, rating: n })} aria-label={`${n} stars`}>
                  <Star className={cn('h-10 w-10 transition hover:scale-110', n <= fb.rating ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40')} />
                </button>
              ))}
            </div>
            <Textarea placeholder="What do you love? What should we improve?" value={fb.message} onChange={(e) => setFb({ ...fb, message: e.target.value })} rows={4} />
            <Button variant="brand" className="w-full" disabled={busy || !fb.rating || fb.message.length < 5} onClick={() => send({ kind: 'feedback', ...fb }, () => setFb({ rating: 0, message: '' }))}>
              Send feedback
            </Button>
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
