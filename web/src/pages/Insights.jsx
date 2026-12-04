import { useEffect, useState } from 'react';
import { Eye, Heart, Lightbulb, MessageCircle, Sparkles, Star, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import PageHeader from '@/components/PageHeader';
import UserAvatar from '@/components/UserAvatar';
import { api } from '@/lib/api';
import { cn } from '@/lib/utils';

/** Simple bar chart made of divs (no chart library needed). */
function Bars({ series, color = 'bg-brand' }) {
  const max = Math.max(1, ...series.map((s) => s.n));
  return (
    <div className="flex h-28 items-end gap-[3px]">
      {series.map((s) => (
        <div key={s.day} className="group relative flex h-full flex-1 items-end">
          <div className={cn('w-full rounded-t-md transition-all', s.n ? color : 'bg-secondary')} style={{ height: `${Math.max(4, (s.n / max) * 100)}%` }} />
          <span className="pointer-events-none absolute -top-7 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-1.5 py-0.5 text-[10px] text-background group-hover:block">
            {new Date(s.day).toLocaleDateString([], { day: 'numeric', month: 'short' })}: {s.n}
          </span>
        </div>
      ))}
    </div>
  );
}

function Stat({ icon: Icon, label, value, tone }) {
  return (
    <div className="rounded-2xl border p-4">
      <Icon className={cn('h-5 w-5', tone)} />
      <div className="mt-2 text-2xl font-extrabold">{value}</div>
      <div className="text-xs font-medium text-muted-foreground">{label}</div>
    </div>
  );
}

export default function Insights() {
  const navigate = useNavigate();
  const [days, setDays] = useState(30);
  const [d, setD] = useState(null);
  useEffect(() => {
    setD(null);
    api('/insights?days=' + days).then(setD);
  }, [days]);

  return (
    <div className="pb-10">
      <PageHeader back title="Insights" subtitle="How your profile is doing" />
      <div className="space-y-4 p-4">
        <div className="flex gap-2">
          {[7, 30, 90].map((n) => (
            <Button key={n} size="sm" variant={days === n ? 'default' : 'outline'} onClick={() => setDays(n)}>
              {n} days
            </Button>
          ))}
        </div>
        {!d ? (
          <Skeleton className="h-96" />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat icon={Eye} label="Profile views" value={d.totals.views} tone="text-sky-500" />
              <Stat icon={Heart} label="Likes received" value={d.totals.likesReceived} tone="text-primary" />
              <Stat icon={Sparkles} label="Matches" value={d.totals.matches} tone="text-amber-500" />
              <Stat icon={Star} label="Super Likes" value={d.totals.superLikesReceived} tone="text-sky-500" />
              <Stat icon={MessageCircle} label="Messages sent" value={d.totals.messagesSent} tone="text-emerald-500" />
              <Stat icon={MessageCircle} label="Messages received" value={d.totals.messagesReceived} tone="text-emerald-500" />
              <Stat icon={Users} label="Unique viewers" value={d.totals.uniqueViewers} tone="text-violet-500" />
              <Stat icon={Heart} label="Your like rate" value={d.totals.likeRate + '%'} tone="text-rose-400" />
            </div>

            {[
              ['Profile views', d.series.views, 'bg-sky-400'],
              ['Likes received', d.series.likes, 'bg-brand'],
              ['New matches', d.series.matches, 'bg-amber-400'],
            ].map(([title, s, c]) => (
              <section key={title} className="rounded-3xl border p-5">
                <div className="mb-4 flex items-baseline justify-between">
                  <h2 className="font-bold">{title}</h2>
                  <span className="text-sm text-muted-foreground">{s.reduce((a, b) => a + b.n, 0)} total</span>
                </div>
                <Bars series={s} color={c} />
              </section>
            ))}

            <section className="rounded-3xl border p-5">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="font-bold">Who viewed you</h2>
              </div>
              {d.viewers.length ? (
                <div className="scrollbar-none flex gap-3 overflow-x-auto">
                  {d.viewers.map((v) => (
                    <button key={v.email} onClick={() => navigate('/u/' + encodeURIComponent(v.email))} className="flex w-16 shrink-0 flex-col items-center gap-1">
                      <UserAvatar src={v.photos[0]?.url} name={v.name} size="lg" />
                      <span className="w-full truncate text-center text-xs font-medium">{v.name}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No views in this period yet.</p>
              )}
            </section>

            <section className="rounded-3xl border p-5">
              <div className="mb-2 flex justify-between text-sm font-bold">
                <span>Profile strength</span>
                <span className="text-primary">{d.profileStrength}%</span>
              </div>
              <Progress value={d.profileStrength} />
              {d.tips.length > 0 && (
                <ul className="mt-4 space-y-2.5">
                  {d.tips.map((t) => (
                    <li key={t} className="flex gap-2.5 text-sm">
                      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" /> {t}
                    </li>
                  ))}
                </ul>
              )}
              <Button variant="outline" className="mt-4 w-full" onClick={() => navigate('/me/edit')}>
                Improve my profile
              </Button>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
