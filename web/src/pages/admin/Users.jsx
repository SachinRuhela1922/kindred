import { useCallback, useState } from 'react';
import { Ban, BadgeCheck, Loader2, MoreHorizontal, Search, Trash2, Undo2 } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { VerifiedBadge } from '@/components/Badges';
import UserAvatar from '@/components/UserAvatar';
import { adminApi } from '@/lib/api';
import { GENDER_LABEL, LOOKING_FOR, REPORT_REASONS, timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AdminPage, useAdminLive } from './AdminApp';

function UserDetail({ email, onClose }) {
  const [d, setD] = useState(null);
  useAdminLive(() => (setD(null), email && adminApi('/users/' + encodeURIComponent(email)).then(setD).catch(() => setD(null))), ['user'], [email]);
  if (!email) return null;
  const u = d?.user;
  return (
    <Sheet open={!!email} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full sm:max-w-lg">
        {!u ? (
          <Loader2 className="mx-auto mt-20 h-6 w-6 animate-spin" />
        ) : (
          <div className="space-y-5">
            <SheetHeader>
              <SheetTitle className="flex items-center gap-2">
                {u.name}, {u.age} {u.verified && <VerifiedBadge />}
              </SheetTitle>
              <p className="text-sm text-muted-foreground">{u.email}</p>
            </SheetHeader>
            <div className="grid grid-cols-3 gap-2">
              {u.photos.map((p) => (
                <a key={p.url} href={p.url} target="_blank" rel="noreferrer">
                  <img src={p.url} alt="" className="aspect-[3/4] w-full rounded-xl object-cover" />
                </a>
              ))}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {u.banned && <Badge variant="destructive">Banned</Badge>}
              <Badge variant={u.emailVerified ? 'success' : 'warning'}>{u.emailVerified ? 'Email verified' : 'Email not verified'}</Badge>
              <Badge variant="secondary">{u.online ? 'Online' : 'Offline'}</Badge>
              <Badge variant="secondary">Photo verification: {u.verificationStatus}</Badge>
              {u.privacy?.incognito && <Badge variant="secondary">Incognito</Badge>}
              {u.privacy?.paused && <Badge variant="secondary">Paused</Badge>}
            </div>
            <div className="grid grid-cols-5 gap-2 text-center">
              {[
                ['Likes out', d.stats.likesOut],
                ['Likes in', d.stats.likesIn],
                ['Matches', d.stats.matches],
                ['Messages', d.stats.messages],
                ['Views', d.stats.views],
              ].map(([l, v]) => (
                <div key={l} className="rounded-xl bg-secondary p-2">
                  <div className="text-lg font-extrabold">{v}</div>
                  <div className="text-[10px] text-muted-foreground">{l}</div>
                </div>
              ))}
            </div>
            <dl className="grid grid-cols-[120px_1fr] gap-y-1.5 text-sm">
              <dt className="text-muted-foreground">Gender</dt>
              <dd>
                {GENDER_LABEL[u.gender]} → {GENDER_LABEL[u.interestedIn]}
              </dd>
              <dt className="text-muted-foreground">City</dt>
              <dd>{u.city || '—'}</dd>
              <dt className="text-muted-foreground">Looking for</dt>
              <dd>{LOOKING_FOR[u.lookingFor]?.label || '—'}</dd>
              <dt className="text-muted-foreground">Job</dt>
              <dd>{[u.jobTitle, u.company].filter(Boolean).join(' at ') || '—'}</dd>
              <dt className="text-muted-foreground">Joined</dt>
              <dd>{new Date(u.createdAt).toLocaleString()}</dd>
              <dt className="text-muted-foreground">Last login</dt>
              <dd>{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '—'}</dd>
            </dl>
            {u.bio && <p className="rounded-xl bg-secondary/60 p-3 text-sm">{u.bio}</p>}
            {d.reports.length > 0 && (
              <div>
                <h3 className="mb-2 font-bold text-destructive">Reports against ({d.reports.length})</h3>
                {d.reports.map((r) => (
                  <div key={r.id} className="mb-2 rounded-xl border p-3 text-sm">
                    <div className="font-semibold">{REPORT_REASONS[r.reason]}</div>
                    <div className="text-xs text-muted-foreground">
                      by {r.from} · {timeAgo(r.at)} · {r.status}
                    </div>
                    {r.details && <p className="mt-1">{r.details}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

export default function AdminUsers() {
  const [users, setUsers] = useState(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState(null);
  const [del, setDel] = useState(null);

  const load = useCallback(() => adminApi(`/users?q=${encodeURIComponent(q)}&status=${status}`).then((r) => setUsers(r.users)), [q, status]);
  useAdminLive(load, ['user', 'presence', 'verification'], [status]);

  const patch = async (email, body, msg) => {
    try {
      await adminApi('/users/' + encodeURIComponent(email), { method: 'PATCH', body });
      toast.success(msg);
      load();
    } catch (err) {
      toast.error(err.message);
    }
  };
  const remove = async () => {
    await adminApi('/users/' + encodeURIComponent(del.email), { method: 'DELETE' });
    toast.success(`${del.name} deleted`);
    setDel(null);
    load();
  };

  return (
    <AdminPage title="Users" subtitle={users ? `${users.length} shown` : ' '}>
      <Card className="mb-4 flex flex-wrap items-center gap-2 p-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load();
          }}
          className="relative min-w-[220px] flex-1"
        >
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search name, email, city… (Enter)" className="pl-10" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        {[
          ['', 'All'],
          ['active', 'Active'],
          ['banned', 'Banned'],
          ['verified', 'Verified'],
        ].map(([k, l]) => (
          <Button key={k} size="sm" variant={status === k ? 'default' : 'outline'} onClick={() => setStatus(k)}>
            {l}
          </Button>
        ))}
      </Card>
      <Card className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b bg-secondary/50 text-left text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              <th className="p-3">User</th>
              <th className="p-3">Details</th>
              <th className="p-3">Status</th>
              <th className="p-3 text-right">Matches</th>
              <th className="p-3 text-right">Msgs</th>
              <th className="p-3 text-right">Reports</th>
              <th className="p-3">Joined</th>
              <th className="p-3" />
            </tr>
          </thead>
          <tbody>
            {users?.map((u) => (
              <tr key={u.email} className={cn('border-b last:border-0 hover:bg-secondary/40', u.banned && 'bg-red-50/50')}>
                <td className="p-3">
                  <button className="flex items-center gap-3 text-left" onClick={() => setOpen(u.email)}>
                    <UserAvatar src={u.photos[0]?.url} name={u.name} size="sm" online={u.online} />
                    <div>
                      <div className="flex items-center gap-1 font-semibold">
                        {u.name} {u.verified && <VerifiedBadge className="h-4 w-4" />}
                      </div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </div>
                  </button>
                </td>
                <td className="p-3 text-muted-foreground">
                  {u.age} · {GENDER_LABEL[u.gender]} · {u.city || '—'}
                </td>
                <td className="p-3">
                  <div className="flex flex-wrap gap-1">
                    {u.banned ? <Badge variant="destructive">Banned</Badge> : <Badge variant="success">Active</Badge>}
                    {!u.emailVerified && <Badge variant="warning">No login yet</Badge>}
                  </div>
                </td>
                <td className="p-3 text-right">{u.matches}</td>
                <td className="p-3 text-right">{u.messagesSent}</td>
                <td className={cn('p-3 text-right', u.reports > 0 && 'font-bold text-destructive')}>{u.reports}</td>
                <td className="p-3 text-muted-foreground">{timeAgo(u.createdAt)}</td>
                <td className="p-3 text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon-sm" aria-label="Actions">
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => setOpen(u.email)}>View details</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => patch(u.email, { verified: !u.verified }, u.verified ? 'Verification removed' : 'Marked as verified')}>
                        <BadgeCheck /> {u.verified ? 'Remove verified badge' : 'Mark as verified'}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => patch(u.email, { banned: !u.banned }, u.banned ? 'User unbanned' : 'User banned')} className={u.banned ? '' : 'text-destructive focus:text-destructive'}>
                        {u.banned ? <Undo2 /> : <Ban />} {u.banned ? 'Unban' : 'Ban'}
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => setDel(u)} className="text-destructive focus:text-destructive">
                        <Trash2 /> Delete permanently
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {users?.length === 0 && <p className="p-8 text-center text-sm text-muted-foreground">No users found.</p>}
        {!users && <Loader2 className="mx-auto my-10 h-6 w-6 animate-spin" />}
      </Card>
      <UserDetail email={open} onClose={() => setOpen(null)} />
      <Dialog open={!!del} onOpenChange={(o) => !o && setDel(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {del?.name}?</DialogTitle>
            <DialogDescription>This removes their profile, photos, matches, messages, stories, reels and login. It cannot be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDel(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={remove}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminPage>
  );
}
