import { useEffect, useMemo, useState } from 'react';
import { MessageCircle, Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Search, Video } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import EmptyState from '@/components/EmptyState';
import PageHeader from '@/components/PageHeader';
import UserAvatar from '@/components/UserAvatar';
import { VerifiedBadge } from '@/components/Badges';
import { StoriesBar } from '@/components/Stories';
import { api } from '@/lib/api';
import { duration, timeAgo } from '@/lib/format';
import { useSession } from '@/lib/session';
import { useCalls } from '@/lib/calls';
import { cn } from '@/lib/utils';

function preview(last, me) {
  if (!last) return null;
  const mine = last.from === me ? 'You: ' : '';
  if (last.type === 'image') return mine + '📷 Photo';
  if (last.type === 'call') return `${last.call?.kind === 'video' ? '📹' : '📞'} ${last.call?.status === 'ended' ? 'Call' : last.call?.status === 'missed' ? 'Missed call' : 'Call declined'}`;
  return mine + last.text;
}

export default function Chats() {
  const navigate = useNavigate();
  const { email, socket, online, unread } = useSession();
  const { startCall } = useCalls();
  const [matches, setMatches] = useState(null);
  const [calls, setCalls] = useState(null);
  const [q, setQ] = useState('');

  const load = () => api('/matches').then((r) => setMatches(r.matches)).catch(() => setMatches([]));
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (!socket) return;
    const refresh = () => load();
    socket.on('message:new', refresh);
    socket.on('match:new', refresh);
    socket.on('match:removed', refresh);
    return () => {
      socket.off('message:new', refresh);
      socket.off('match:new', refresh);
      socket.off('match:removed', refresh);
    };
  }, [socket]);

  const fresh = useMemo(() => (matches || []).filter((m) => !m.last), [matches]);
  const convos = useMemo(() => (matches || []).filter((m) => m.last && m.profile.name.toLowerCase().includes(q.toLowerCase())), [matches, q]);
  const open = (e) => navigate('/chats/' + encodeURIComponent(e));

  return (
    <div>
      <PageHeader title="Chats" />
      <StoriesBar />
      <Tabs defaultValue="messages" className="px-4" onValueChange={(v) => v === 'calls' && !calls && api('/calls').then((r) => setCalls(r.calls))}>
        <TabsList className="w-full">
          <TabsTrigger value="messages">
            <MessageCircle /> Messages
          </TabsTrigger>
          <TabsTrigger value="calls">
            <Phone /> Calls
          </TabsTrigger>
        </TabsList>

        <TabsContent value="messages">
          {matches === null ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="h-14 w-14 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-1/3" />
                    <Skeleton className="h-3 w-2/3" />
                  </div>
                </div>
              ))}
            </div>
          ) : matches.length === 0 ? (
            <EmptyState icon={MessageCircle} title="No matches yet" text="When you and someone like each other, you can chat here." action={<Button variant="brand" onClick={() => navigate('/discover')}>Start swiping</Button>} />
          ) : (
            <>
              {fresh.length > 0 && (
                <section className="mb-5">
                  <h2 className="mb-3 text-sm font-bold text-primary">New matches</h2>
                  <div className="scrollbar-none -mx-4 flex gap-3 overflow-x-auto px-4">
                    {fresh.map((m) => (
                      <button key={m.profile.email} onClick={() => open(m.profile.email)} className="relative w-24 shrink-0">
                        <img src={m.profile.photos[0]?.url} alt="" className="h-32 w-24 rounded-2xl object-cover shadow-soft" />
                        {online.has(m.profile.email) && <span className="absolute right-1.5 top-1.5 h-3 w-3 rounded-full border-2 border-white bg-success" />}
                        <div className="mt-1.5 truncate text-center text-sm font-semibold">{m.profile.name}</div>
                      </button>
                    ))}
                  </div>
                </section>
              )}
              {convos.length > 0 && (
                <section>
                  <div className="relative mb-2">
                    <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input placeholder="Search matches" className="rounded-full pl-10" value={q} onChange={(e) => setQ(e.target.value)} />
                  </div>
                  <div className="-mx-2">
                    {convos.map((m) => {
                      const n = unread[m.profile.email] || 0;
                      return (
                        <button key={m.profile.email} onClick={() => open(m.profile.email)} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition hover:bg-secondary">
                          <UserAvatar src={m.profile.photos[0]?.url} name={m.profile.name} size="lg" online={online.has(m.profile.email) || m.online} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className={cn('truncate', n ? 'font-extrabold' : 'font-semibold')}>{m.profile.name}</span>
                              {m.profile.verified && <VerifiedBadge className="h-4 w-4" />}
                              <span className="ml-auto shrink-0 text-xs text-muted-foreground">{timeAgo(m.last.createdAt)}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <p className={cn('flex-1 truncate text-sm', n ? 'font-semibold text-foreground' : 'text-muted-foreground')}>{preview(m.last, email)}</p>
                              {n > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-white">{n}</span>}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="calls">
          {!calls ? (
            <Skeleton className="h-40" />
          ) : calls.length === 0 ? (
            <EmptyState icon={Phone} title="No calls yet" text="Voice and video call your matches from any chat." />
          ) : (
            <div className="-mx-2">
              {calls.map((c) => {
                const missed = c.status === 'missed' || c.status === 'rejected';
                const Icon = !c.outgoing && missed ? PhoneMissed : c.outgoing ? PhoneOutgoing : PhoneIncoming;
                return (
                  <div key={c.id} className="flex items-center gap-3 rounded-2xl px-2 py-2.5">
                    <UserAvatar src={c.with.photo} name={c.with.name} />
                    <button className="min-w-0 flex-1 text-left" onClick={() => open(c.with.email)}>
                      <div className={cn('font-semibold', !c.outgoing && missed && 'text-destructive')}>{c.with.name}</div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Icon className="h-3.5 w-3.5" />
                        {c.kind === 'video' ? 'Video' : 'Voice'} · {timeAgo(c.at)} {c.duration ? `· ${duration(c.duration)}` : ''}
                      </div>
                    </button>
                    <Button variant="ghost" size="icon" onClick={() => startCall({ email: c.with.email, name: c.with.name, photo: c.with.photo }, c.kind)} aria-label="Call back">
                      {c.kind === 'video' ? <Video className="!size-5 text-primary" /> : <Phone className="!size-5 text-primary" />}
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>
      <div className="h-6" />
    </div>
  );
}
