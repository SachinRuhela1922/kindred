import { useEffect, useState } from 'react';
import { AnimatePresence, motion as m } from 'framer-motion';
import { Heart, Star, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import EmptyState from '@/components/EmptyState';
import PageHeader from '@/components/PageHeader';
import { VerifiedBadge } from '@/components/Badges';
import { MatchDialog } from '@/components/SafetyDialogs';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { useSession } from '@/lib/session';

function Tile({ item, onLike, onPass, onOpen }) {
  const p = item.profile;
  return (
    <m.div layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }} className="group relative aspect-[3/4] overflow-hidden rounded-2xl bg-muted shadow-soft">
        <button className="h-full w-full" onClick={onOpen}>
          <img src={p.photos[0]?.url} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent" />
          <div className="absolute bottom-12 left-3 right-3 text-left text-white">
            <div className="flex items-center gap-1 font-bold">
              <span className="truncate">
                {p.name}
                {p.age != null && `, ${p.age}`}
              </span>
              {p.verified && <VerifiedBadge className="h-4 w-4" />}
            </div>
            <div className="text-xs text-white/80">{timeAgo(item.at)}</div>
          </div>
        </button>
      {item.super && (
        <span className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-sky-500 px-2 py-0.5 text-[10px] font-bold text-white">
          <Star className="h-3 w-3 fill-white" /> SUPER
        </span>
      )}
      {onLike && (
        <div className="absolute inset-x-3 bottom-2.5 flex justify-between">
          <button onClick={onPass} className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-rose-500 shadow transition hover:scale-110" aria-label="Pass">
            <X className="h-4 w-4" strokeWidth={3} />
          </button>
          <button onClick={onLike} className="flex h-9 w-9 items-center justify-center rounded-full bg-brand text-white shadow transition hover:scale-110" aria-label="Like back">
            <Heart className="h-4 w-4 fill-white" />
          </button>
        </div>
      )}
    </m.div>
  );
}

export default function Likes() {
  const navigate = useNavigate();
  const { setLikesCount, socket } = useSession();
  const [data, setData] = useState(null);
  const [sent, setSent] = useState(null);
  const [match, setMatch] = useState(null);

  const load = () =>
    api('/likes')
      .then((r) => {
        setData(r);
        setLikesCount(r.count);
      })
      .catch((e) => toast.error(e.message));
  useEffect(() => {
    load();
    api('/likes/sent').then((r) => setSent(r.items)).catch(() => setSent([]));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Live: new likes appear instantly, rewound likes and new matches disappear
  useEffect(() => {
    if (!socket) return;
    const add = (l) =>
      l.profile &&
      setData((d) => {
        if (!d) return d;
        const items = [{ super: l.super, at: l.at, profile: l.profile }, ...d.items.filter((x) => x.profile.email !== l.profile.email)];
        return { ...d, count: items.length, items };
      });
    const drop = (email) => setData((d) => (d ? { ...d, count: d.items.filter((x) => x.profile.email !== email).length, items: d.items.filter((x) => x.profile.email !== email) } : d));
    const removed = ({ email }) => drop(email);
    const matched = ({ profile }) => {
      drop(profile?.email);
      setSent((l) => l?.filter((x) => x.profile.email !== profile?.email));
    };
    socket.on('like:new', add);
    socket.on('like:removed', removed);
    socket.on('match:new', matched);
    return () => {
      socket.off('like:new', add);
      socket.off('like:removed', removed);
      socket.off('match:new', matched);
    };
  }, [socket]);

  const act = async (item, action) => {
    setData((d) => ({ ...d, count: d.count - 1, items: d.items.filter((x) => x !== item) }));
    setLikesCount((c) => Math.max(0, c - 1));
    try {
      const r = await api('/swipe', { method: 'POST', body: { to: item.profile.email, action } });
      if (r.matched) setMatch(r.profile || item.profile);
    } catch (err) {
      toast.error(err.message);
      load();
    }
  };

  return (
    <div>
      <PageHeader title="Likes" subtitle={data ? `${data.count} ${data.count === 1 ? 'person likes' : 'people like'} you` : ' '} />
      <Tabs defaultValue="you" className="p-4">
        <TabsList className="w-full">
          <TabsTrigger value="you">
            Likes you {data?.count > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] text-white">{data.count}</span>}
          </TabsTrigger>
          <TabsTrigger value="sent">You liked</TabsTrigger>
        </TabsList>
        <TabsContent value="you">
          {!data ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="aspect-[3/4] rounded-2xl" />
              ))}
            </div>
          ) : data.items.length === 0 ? (
            <EmptyState icon={Heart} title="No likes yet" text="Complete your profile and add more photos to get noticed. Boosts help too!" action={<Button variant="brand" onClick={() => navigate('/me/edit')}>Improve my profile</Button>} />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <AnimatePresence initial={false}>
              {data.items.map((item) => (
                <Tile key={item.profile.email} item={item} onOpen={() => navigate('/u/' + encodeURIComponent(item.profile.email))} onLike={() => act(item, 'like')} onPass={() => act(item, 'pass')} />
              ))}
              </AnimatePresence>
            </div>
          )}
        </TabsContent>
        <TabsContent value="sent">
          {!sent ? (
            <Skeleton className="h-40" />
          ) : sent.length === 0 ? (
            <EmptyState icon={Heart} title="You haven't liked anyone yet" text="Go to Discover and start swiping." action={<Button variant="brand" onClick={() => navigate('/discover')}>Discover people</Button>} />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {sent.map((item) => (
                <Tile key={item.profile.email} item={item} onOpen={() => navigate('/u/' + encodeURIComponent(item.profile.email))} />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
      <MatchDialog person={match} onClose={() => setMatch(null)} />
    </div>
  );
}
