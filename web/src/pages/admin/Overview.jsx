import { useState } from 'react';
import { BadgeCheck, Clapperboard, Flag, Heart, Headphones, MessageCircle, Phone, Sparkles, Star, UserPlus, Users, Wifi } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AdminPage, useAdminLive } from './AdminApp';

export function StatCard({ icon: Icon, label, value, sub, tone = 'text-primary bg-accent', onClick }) {
  return (
    <Card onClick={onClick} className={cn('p-5', onClick && 'cursor-pointer transition hover:shadow-card')}>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-sm font-medium text-muted-foreground">{label}</div>
          <div className="mt-1 text-3xl font-extrabold tracking-tight">{value}</div>
          {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
        </div>
        <span className={cn('flex h-10 w-10 items-center justify-center rounded-xl', tone)}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
    </Card>
  );
}

const ACT_ICON = { user: [UserPlus, 'bg-sky-50 text-sky-600'], match: [Sparkles, 'bg-accent text-primary'], message: [MessageCircle, 'bg-emerald-50 text-emerald-600'], report: [Flag, 'bg-red-50 text-red-600'] };

export default function Overview() {
  const navigate = useNavigate();
  const [s, setS] = useState(null);
  const [act, setAct] = useState(null);
  useAdminLive(() => {
    adminApi('/stats').then(setS);
    adminApi('/activity').then((r) => setAct(r.items));
  });

  return (
    <AdminPage title="Dashboard" subtitle="Live overview of Kindred">
      {!s ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-28" />
          ))}
        </div>
      ) : (
        <>
          {(s.openReports > 0 || s.pendingVerifications > 0 || s.openTickets > 0) && (
            <div className="mb-6 grid gap-3 sm:grid-cols-3">
              {s.openReports > 0 && (
                <button onClick={() => navigate('/admin/reports')} className="flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-left text-red-900">
                  <Flag className="h-5 w-5" /> <b>{s.openReports}</b> open report{s.openReports > 1 && 's'} need review
                </button>
              )}
              {s.pendingVerifications > 0 && (
                <button onClick={() => navigate('/admin/verification')} className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-left text-sky-900">
                  <BadgeCheck className="h-5 w-5" /> <b>{s.pendingVerifications}</b> selfie{s.pendingVerifications > 1 && 's'} to verify
                </button>
              )}
              {s.openTickets > 0 && (
                <button onClick={() => navigate('/admin/support')} className="flex items-center gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-4 text-left text-violet-900">
                  <Headphones className="h-5 w-5" /> <b>{s.openTickets}</b> open support message{s.openTickets > 1 && 's'}
                </button>
              )}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard icon={Users} label="Total users" value={s.users} sub={`+${s.newUsers} in the last 24h · ${s.banned} banned`} onClick={() => navigate('/admin/users')} />
            <StatCard icon={Wifi} label="Online now" value={s.online} tone="bg-emerald-50 text-emerald-600" />
            <StatCard icon={Sparkles} label="Matches" value={s.matches} sub={`+${s.matchesToday} today`} onClick={() => navigate('/admin/matches')} />
            <StatCard icon={MessageCircle} label="Messages" value={s.messages} sub={`+${s.messagesToday} today`} tone="bg-emerald-50 text-emerald-600" onClick={() => navigate('/admin/conversations')} />
            <StatCard icon={Heart} label="Likes" value={s.likes} sub={`${s.superLikes} Super Likes`} />
            <StatCard icon={Clapperboard} label="Reels / live stories" value={`${s.reels} / ${s.activeStories}`} tone="bg-violet-50 text-violet-600" onClick={() => navigate('/admin/reels')} />
            <StatCard icon={Phone} label="Calls" value={s.calls} tone="bg-sky-50 text-sky-600" />
          </div>
          <div className="mt-6 grid gap-6 lg:grid-cols-3">
            <Card className="p-5">
              <h2 className="mb-4 font-bold">Gender split</h2>
              {['female', 'male', 'other'].map((g) => {
                const n = s.genders[g] || 0;
                const pct = s.users ? Math.round((n / s.users) * 100) : 0;
                return (
                  <div key={g} className="mb-3">
                    <div className="mb-1 flex justify-between text-sm capitalize">
                      <span>{g === 'other' ? 'Non-binary' : g === 'female' ? 'Women' : 'Men'}</span>
                      <span className="font-semibold">
                        {n} · {pct}%
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-secondary">
                      <div className="h-full rounded-full bg-brand" style={{ width: pct + '%' }} />
                    </div>
                  </div>
                );
              })}
            </Card>
            <Card className="p-5 lg:col-span-2">
              <h2 className="mb-3 font-bold">Recent activity</h2>
              <div className="max-h-96 space-y-1 overflow-y-auto">
                {act?.map((a, i) => {
                  const [Icon, tone] = ACT_ICON[a.type] || [Star, 'bg-secondary'];
                  return (
                    <div key={i} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-secondary/60">
                      <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', tone)}>
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm">{a.text}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(a.at)}</span>
                    </div>
                  );
                })}
              </div>
            </Card>
          </div>
        </>
      )}
    </AdminPage>
  );
}
