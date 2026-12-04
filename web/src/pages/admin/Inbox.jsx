import { useCallback, useState } from 'react';
import { Headphones, Loader2, MessageSquareHeart, Send, Star } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { adminApi } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { AdminPage, useAdminLive } from './AdminApp';

export default function Inbox() {
  const [kind, setKind] = useState('support');
  const [data, setData] = useState(null);
  const [replies, setReplies] = useState({});
  const load = useCallback(() => adminApi('/tickets?kind=' + kind).then(setData), [kind]);
  useAdminLive(load, ['ticket'], [kind]);

  const reply = async (t, status) => {
    try {
      await adminApi(`/tickets/${t.id}/reply`, { method: 'POST', body: { reply: replies[t.id] || '', status } });
      toast.success(replies[t.id] ? 'Reply sent — user notified' : 'Updated');
      setReplies({ ...replies, [t.id]: '' });
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <AdminPage title="Support inbox" subtitle={data?.avgRating ? `Average app rating ${data.avgRating} ★ from ${data.ratingCount} reviews` : 'Support requests and feedback'}>
      <Tabs value={kind} onValueChange={(v) => (setData(null), setKind(v))} className="mb-4">
        <TabsList>
          <TabsTrigger value="support">
            <Headphones /> Support
          </TabsTrigger>
          <TabsTrigger value="feedback">
            <MessageSquareHeart /> Feedback
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {!data ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin" />
      ) : data.tickets.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted-foreground">Inbox zero. 🎉</Card>
      ) : (
        <div className="grid gap-3">
          {data.tickets.map((t) => (
            <Card key={t.id} className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{t.subject || (t.kind === 'feedback' ? 'Feedback' : 'No subject')}</span>
                <Badge variant={t.status === 'open' ? 'warning' : t.status === 'answered' ? 'success' : 'secondary'}>{t.status}</Badge>
                {t.rating && (
                  <span className="flex">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className={i < t.rating ? 'h-4 w-4 fill-amber-400 text-amber-400' : 'h-4 w-4 text-muted-foreground/30'} />
                    ))}
                  </span>
                )}
                <span className="ml-auto text-xs text-muted-foreground">
                  {t.name || t.email} · {timeAgo(t.at)}
                </span>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm">{t.message}</p>
              {t.reply && (
                <div className="mt-3 rounded-xl bg-accent p-3 text-sm">
                  <div className="mb-1 text-xs font-bold text-primary">Your reply</div>
                  {t.reply}
                </div>
              )}
              {t.kind === 'support' && t.status !== 'closed' && (
                <div className="mt-3 flex gap-2">
                  <Textarea rows={2} placeholder="Write a reply… (the user gets a notification)" value={replies[t.id] || ''} onChange={(e) => setReplies({ ...replies, [t.id]: e.target.value })} className="min-h-0" />
                  <div className="flex flex-col gap-2">
                    <Button size="sm" disabled={!replies[t.id]} onClick={() => reply(t)}>
                      <Send /> Reply
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => reply(t, 'closed')}>
                      Close
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </AdminPage>
  );
}
