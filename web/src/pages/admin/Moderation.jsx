import { useCallback, useState } from 'react';
import { Ban, Check, Eye, EyeOff, Flag, Loader2, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import UserAvatar from '@/components/UserAvatar';
import { adminApi } from '@/lib/api';
import { REPORT_REASONS, timeAgo } from '@/lib/format';
import { AdminPage, useAdminLive } from './AdminApp';

const Empty = ({ text }) => <Card className="p-10 text-center text-sm text-muted-foreground">{text}</Card>;

export function Reports() {
  const [status, setStatus] = useState('open');
  const [list, setList] = useState(null);
  const load = useCallback(() => adminApi('/reports?status=' + status).then((r) => setList(r.reports)), [status]);
  useAdminLive(load, ['report', 'user'], [status]);
  const act = async (r, body, msg) => {
    await adminApi('/reports/' + r.id, { method: 'PATCH', body });
    toast.success(msg);
    load();
  };
  return (
    <AdminPage title="Reports" subtitle="Review what users reported">
      <Tabs value={status} onValueChange={(v) => (setList(null), setStatus(v))} className="mb-4">
        <TabsList>
          <TabsTrigger value="open">Open</TabsTrigger>
          <TabsTrigger value="actioned">Actioned</TabsTrigger>
          <TabsTrigger value="dismissed">Dismissed</TabsTrigger>
        </TabsList>
      </Tabs>
      {!list ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin" />
      ) : list.length === 0 ? (
        <Empty text="No reports here. 🎉" />
      ) : (
        <div className="grid gap-3">
          {list.map((r) => (
            <Card key={r.id} className="flex flex-wrap items-start gap-4 p-4">
              <UserAvatar src={r.toInfo?.photo} name={r.toInfo?.name || r.to} size="lg" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{r.toInfo?.name || 'Deleted user'}</span>
                  <span className="text-sm text-muted-foreground">{r.to}</span>
                  {r.targetBanned && <Badge variant="destructive">Banned</Badge>}
                  {r.totalAgainst > 1 && <Badge variant="warning">{r.totalAgainst} reports total</Badge>}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-destructive">
                  <Flag className="h-4 w-4" /> {REPORT_REASONS[r.reason]}
                </div>
                {r.details && <p className="mt-1 rounded-lg bg-secondary/60 p-2 text-sm">“{r.details}”</p>}
                <div className="mt-1 text-xs text-muted-foreground">
                  Reported by {r.fromInfo?.name || r.from} · {timeAgo(r.at)}
                  {r.adminNote && ` · Note: ${r.adminNote}`}
                </div>
              </div>
              {r.status === 'open' && (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => act(r, { status: 'dismissed' }, 'Report dismissed')}>
                    <X /> Dismiss
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => act(r, { status: 'actioned', note: 'Warned' }, 'Marked as actioned')}>
                    <Check /> Actioned
                  </Button>
                  {!r.targetBanned && (
                    <Button size="sm" variant="destructive" onClick={() => act(r, { status: 'actioned', ban: true, note: 'Banned' }, 'User banned')}>
                      <Ban /> Ban user
                    </Button>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </AdminPage>
  );
}

export function Verifications() {
  const [status, setStatus] = useState('pending');
  const [list, setList] = useState(null);
  const [notes, setNotes] = useState({});
  const load = useCallback(() => adminApi('/verifications?status=' + status).then((r) => setList(r.items)), [status]);
  useAdminLive(load, ['verification'], [status]);
  const decide = async (v, approve) => {
    await adminApi('/verifications/' + encodeURIComponent(v.email), { method: 'POST', body: { approve, note: notes[v.email] || '' } });
    toast.success(approve ? `${v.name} verified` : 'Verification rejected');
    load();
  };
  return (
    <AdminPage title="Photo verification" subtitle="Compare the selfie with profile photos">
      <Tabs value={status} onValueChange={(v) => (setList(null), setStatus(v))} className="mb-4">
        <TabsList>
          <TabsTrigger value="pending">Pending</TabsTrigger>
          <TabsTrigger value="approved">Approved</TabsTrigger>
          <TabsTrigger value="rejected">Rejected</TabsTrigger>
        </TabsList>
      </Tabs>
      {!list ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin" />
      ) : list.length === 0 ? (
        <Empty text="Nothing to review." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {list.map((v) => (
            <Card key={v.email} className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <div className="font-bold">
                    {v.name}, {v.age}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {v.email} · {v.at && timeAgo(v.at)}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                <div className="col-span-2 row-span-2">
                  <div className="mb-1 text-xs font-bold text-primary">SELFIE</div>
                  {v.selfie ? <img src={v.selfie} alt="" className="aspect-[3/4] w-full rounded-xl object-cover ring-2 ring-primary" /> : <div className="aspect-[3/4] rounded-xl bg-secondary" />}
                </div>
                {v.photos.slice(0, 4).map((p) => (
                  <img key={p} src={p} alt="" className="aspect-[3/4] w-full rounded-xl object-cover" />
                ))}
              </div>
              {status === 'pending' && (
                <div className="mt-3 flex gap-2">
                  <Input placeholder="Note if rejecting (optional)" value={notes[v.email] || ''} onChange={(e) => setNotes({ ...notes, [v.email]: e.target.value })} />
                  <Button variant="outline" onClick={() => decide(v, false)}>
                    <X /> Reject
                  </Button>
                  <Button onClick={() => decide(v, true)}>
                    <Check /> Approve
                  </Button>
                </div>
              )}
              {v.note && <p className="mt-2 text-xs text-muted-foreground">Note: {v.note}</p>}
            </Card>
          ))}
        </div>
      )}
    </AdminPage>
  );
}

export function Content() {
  const [kind, setKind] = useState('reels');
  const [list, setList] = useState(null);
  const load = useCallback(() => adminApi('/content?kind=' + kind).then((r) => setList(r.items)), [kind]);
  useAdminLive(load, ['reel', 'story', 'content'], [kind]);
  const remove = async (item) => {
    await adminApi(`/content/${kind}/${item.id}`, { method: 'DELETE' });
    toast.success('Removed and user notified');
    load();
  };
  const hide = async (item) => {
    await adminApi('/content/reels/' + item.id, { method: 'PATCH', body: { hidden: !item.hidden } });
    load();
  };
  return (
    <AdminPage title="Stories & reels" subtitle="Moderate user-posted media">
      <Tabs value={kind} onValueChange={(v) => (setList(null), setKind(v))} className="mb-4">
        <TabsList>
          <TabsTrigger value="reels">Reels</TabsTrigger>
          <TabsTrigger value="stories">Live stories</TabsTrigger>
        </TabsList>
      </Tabs>
      {!list ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin" />
      ) : list.length === 0 ? (
        <Empty text="No content yet." />
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {list.map((c) => (
            <Card key={c.id} className="overflow-hidden">
              <div className="relative aspect-[9/16] bg-black">
                {c.kind === 'video' ? <video src={c.url} poster={c.thumb || undefined} muted loop playsInline onMouseEnter={(e) => e.target.play()} onMouseLeave={(e) => e.target.pause()} className="h-full w-full object-cover" /> : <img src={c.url} alt="" className="h-full w-full object-cover" />}
                {c.hidden && <Badge className="absolute left-2 top-2" variant="destructive">Hidden</Badge>}
              </div>
              <div className="space-y-1 p-3">
                <div className="truncate text-sm font-semibold">{c.name || c.email}</div>
                {c.caption && <div className="line-clamp-2 text-xs text-muted-foreground">{c.caption}</div>}
                <div className="text-[11px] text-muted-foreground">
                  {c.views} views {c.likes != null && `· ${c.likes} likes`} · {timeAgo(c.at)}
                </div>
                <div className="flex gap-1 pt-1">
                  {kind === 'reels' && (
                    <Button size="sm" variant="outline" className="flex-1" onClick={() => hide(c)}>
                      {c.hidden ? <Eye /> : <EyeOff />} {c.hidden ? 'Show' : 'Hide'}
                    </Button>
                  )}
                  <Button size="sm" variant="destructive" className="flex-1" onClick={() => remove(c)}>
                    <Trash2 /> Remove
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </AdminPage>
  );
}
