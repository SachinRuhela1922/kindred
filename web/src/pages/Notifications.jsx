import { useEffect, useState } from 'react';
import { BadgeCheck, Bell, CheckCheck, Clapperboard, Headphones, Heart, Megaphone, PhoneMissed, Sparkles, Star, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/EmptyState';
import PageHeader from '@/components/PageHeader';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/utils';

const ICON = {
  match: [Sparkles, 'bg-brand text-white'],
  like: [Heart, 'bg-rose-50 text-primary'],
  superlike: [Star, 'bg-sky-50 text-sky-500'],
  call: [PhoneMissed, 'bg-red-50 text-destructive'],
  verification: [BadgeCheck, 'bg-sky-50 text-sky-500'],
  support: [Headphones, 'bg-violet-50 text-violet-500'],
  reel: [Clapperboard, 'bg-amber-50 text-amber-500'],
  system: [Megaphone, 'bg-emerald-50 text-emerald-600'],
};

export default function Notifications() {
  const navigate = useNavigate();
  const { setNotifUnread, socket } = useSession();
  const [items, setItems] = useState(null);
  const load = () => api('/notifications').then((r) => setItems(r.items));
  useEffect(() => {
    load().then(() => api('/notifications/read', { method: 'POST' }).then(() => setNotifUnread(0)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!socket) return;
    const h = (n) => n.id && setItems((l) => [{ ...n, read: false }, ...(l || [])]);
    socket.on('notify', h);
    return () => socket.off('notify', h);
  }, [socket]);

  const open = (n) => {
    if (['match', 'call'].includes(n.type) && n.data?.email) navigate('/chats/' + encodeURIComponent(n.data.email));
    else if (n.type === 'superlike' && n.data?.email) navigate('/u/' + encodeURIComponent(n.data.email));
    else if (n.type === 'like') navigate('/likes');
    else if (n.type === 'verification') navigate('/verify');
    else if (n.type === 'support') navigate('/help');
    else if (n.type === 'reel') navigate('/reels');
  };
  const clear = async () => {
    await api('/notifications', { method: 'DELETE' });
    setItems([]);
  };

  return (
    <div>
      <PageHeader title="Notifications" actions={items?.length > 0 && <Button variant="ghost" size="sm" onClick={clear}><Trash2 /> Clear</Button>} />
      {!items ? (
        <div className="space-y-3 p-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={Bell} title="You're all caught up" text="Matches, likes and updates will show up here." />
      ) : (
        <div className="p-2">
          {items.map((n, i) => {
            const [Icon, tone] = ICON[n.type] || [Bell, 'bg-secondary'];
            return (
              <button key={n.id || i} onClick={() => open(n)} className={cn('flex w-full items-start gap-3 rounded-2xl p-3 text-left transition hover:bg-secondary', !n.read && 'bg-accent/60')}>
                <span className={cn('flex h-11 w-11 shrink-0 items-center justify-center rounded-full', tone)}>
                  <Icon className={cn('h-5 w-5', n.type === 'match' && 'fill-white')} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="font-semibold">{n.title}</div>
                  {n.body && <div className="line-clamp-2 text-sm text-muted-foreground">{n.body}</div>}
                  <div className="mt-0.5 text-xs text-muted-foreground">{timeAgo(n.at)}</div>
                </div>
                {!n.read && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-primary" />}
              </button>
            );
          })}
          <p className="flex items-center justify-center gap-1.5 py-6 text-xs text-muted-foreground">
            <CheckCheck className="h-4 w-4" /> Notifications older than 60 days are removed
          </p>
        </div>
      )}
    </div>
  );
}
