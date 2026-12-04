import { useState } from 'react';
import { ArrowRight, Heart, Loader2, Search, Sparkles, Star, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import UserAvatar from '@/components/UserAvatar';
import { adminApi } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AdminPage, useAdminLive } from './AdminApp';

const Person = ({ info, email }) => (
  <div className="flex min-w-0 items-center gap-2">
    <UserAvatar src={info?.photo} name={info?.name || email} size="sm" />
    <div className="min-w-0">
      <div className="truncate text-sm font-semibold">{info?.name || 'Deleted user'}</div>
      <div className="truncate text-xs text-muted-foreground">{email}</div>
    </div>
  </div>
);

export function Matches() {
  const [kind, setKind] = useState('matches');
  const [items, setItems] = useState(null);
  const [q, setQ] = useState('');
  useAdminLive(() => adminApi('/matches?kind=' + kind).then((r) => setItems(r.items)), ['match', 'like'], [kind]);
  const needle = q.trim().toLowerCase();
  const shown = items?.filter((i) => !needle || [i.from, i.to, i.fromInfo?.name, i.toInfo?.name].some((v) => v?.toLowerCase().includes(needle)));
  return (
    <AdminPage title="Matches & likes" subtitle={items ? `${items.length} most recent` : ' '}>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Tabs value={kind} onValueChange={(v) => (setItems(null), setKind(v))}>
          <TabsList>
            <TabsTrigger value="matches">
              <Sparkles /> Matches
            </TabsTrigger>
            <TabsTrigger value="likes">
              <Heart /> Likes
            </TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Filter by name or email" className="pl-10" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>
      <Card className="divide-y">
        {!shown && <Loader2 className="mx-auto my-10 h-6 w-6 animate-spin" />}
        {shown?.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">Nothing here yet.</p>}
        {shown?.map((i) => (
          <div key={i.id} className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-3 p-3">
            <Person info={i.fromInfo} email={i.from} />
            <span className={cn('flex h-8 w-8 items-center justify-center rounded-full', kind === 'matches' ? 'bg-brand text-white' : i.super ? 'bg-sky-50 text-sky-500' : 'bg-accent text-primary')}>
              {kind === 'matches' ? <Sparkles className="h-4 w-4" /> : i.super ? <Star className="h-4 w-4 fill-current" /> : <ArrowRight className="h-4 w-4" />}
            </span>
            <Person info={i.toInfo} email={i.to} />
            <div className="text-right text-xs text-muted-foreground">
              <div>{timeAgo(i.at)}</div>
              {i.lastMessageAt && <div>last msg {timeAgo(i.lastMessageAt)}</div>}
            </div>
          </div>
        ))}
      </Card>
    </AdminPage>
  );
}

function Thread({ pair, onClose }) {
  const [msgs, setMsgs] = useState(null);
  const load = () => pair && adminApi(`/messages?a=${encodeURIComponent(pair.a)}&b=${encodeURIComponent(pair.b)}`).then((r) => setMsgs(r.messages));
  useAdminLive(() => (setMsgs(null), load()), ['message'], [pair?.a, pair?.b]);
  const del = async (m) => {
    await adminApi('/messages/' + m.id, { method: 'DELETE' });
    toast.success('Message deleted');
    load();
  };
  return (
    <Sheet open={!!pair} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="flex w-full flex-col sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>
            {pair?.aName || pair?.a} & {pair?.bName || pair?.b}
          </SheetTitle>
        </SheetHeader>
        <div className="-mx-2 flex-1 space-y-2 overflow-y-auto px-2 pb-4">
          {!msgs && <Loader2 className="mx-auto mt-10 h-6 w-6 animate-spin" />}
          {msgs?.map((m) => {
            const left = m.from === pair.a;
            return (
              <div key={m.id} className={cn('group flex items-end gap-1', left ? 'justify-start' : 'flex-row-reverse')}>
                <div className={cn('max-w-[75%] rounded-2xl px-3 py-2 text-sm', left ? 'rounded-bl-md bg-secondary' : 'rounded-br-md bg-primary text-primary-foreground')}>
                  {m.type === 'image' && m.media?.url && <img src={m.media.url} alt="" className="mb-1 max-h-48 rounded-xl" />}
                  {m.type === 'call' ? <i>📞 {m.call?.kind === 'video' ? 'Video' : 'Voice'} call · {m.call?.status}</i> : m.text}
                  <div className={cn('mt-0.5 text-[10px]', left ? 'text-muted-foreground' : 'text-primary-foreground/70')}>{new Date(m.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}</div>
                </div>
                <Button variant="ghost" size="icon-sm" className="opacity-0 group-hover:opacity-100" onClick={() => del(m)} aria-label="Delete message">
                  <Trash2 className="text-destructive" />
                </Button>
              </div>
            );
          })}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function Conversations() {
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  const [q, setQ] = useState('');
  useAdminLive(() => adminApi('/conversations').then((r) => setList(r.conversations)), ['message']);
  const needle = q.trim().toLowerCase();
  const shown = list?.filter((c) => !needle || [c.a, c.b, c.aName, c.bName].some((v) => v?.toLowerCase().includes(needle)));
  return (
    <AdminPage title="Conversations" subtitle="Read-only view for moderation. Use responsibly.">
      <div className="relative mb-4">
        <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Filter by name or email" className="pl-10" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Card className="divide-y">
        {!shown && <Loader2 className="mx-auto my-10 h-6 w-6 animate-spin" />}
        {shown?.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">No conversations yet.</p>}
        {shown?.map((c) => (
          <button key={c.a + c.b} onClick={() => setOpen(c)} className="flex w-full items-center gap-3 p-4 text-left transition hover:bg-secondary/50">
            <div className="min-w-0 flex-1">
              <div className="truncate font-semibold">
                {c.aName || c.a} <span className="text-muted-foreground">&</span> {c.bName || c.b}
              </div>
              <div className="truncate text-sm text-muted-foreground">{c.last.type === 'image' ? '📷 Photo' : c.last.type === 'call' ? '📞 Call' : c.last.text}</div>
            </div>
            <div className="shrink-0 text-right text-xs text-muted-foreground">
              <div>{timeAgo(c.last.createdAt)}</div>
              <div>{c.count} msgs</div>
            </div>
          </button>
        ))}
      </Card>
      <Thread pair={open} onClose={() => setOpen(null)} />
    </AdminPage>
  );
}
