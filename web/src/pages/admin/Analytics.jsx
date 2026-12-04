import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { adminApi } from '@/lib/api';
import { LOOKING_FOR } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AdminPage } from './AdminApp';

function Chart({ title, series, color }) {
  const max = Math.max(1, ...series.map((s) => s.n));
  const total = series.reduce((a, b) => a + b.n, 0);
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="font-bold">{title}</h2>
        <span className="text-sm font-semibold text-muted-foreground">{total} total</span>
      </div>
      <div className="flex h-40 items-end gap-[2px]">
        {series.map((s) => (
          <div key={s.day} className="group relative flex h-full flex-1 items-end">
            <div className={cn('w-full rounded-t', s.n ? color : 'bg-secondary')} style={{ height: `${Math.max(2, (s.n / max) * 100)}%` }} />
            <span className="pointer-events-none absolute -top-7 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-foreground px-1.5 py-0.5 text-[10px] text-background group-hover:block">
              {s.day.slice(5)}: {s.n}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
        <span>{series[0]?.day.slice(5)}</span>
        <span>{series.at(-1)?.day.slice(5)}</span>
      </div>
    </Card>
  );
}

function Split({ title, data, labels = {} }) {
  const total = Object.values(data).reduce((a, b) => a + b, 0) || 1;
  return (
    <Card className="p-5">
      <h2 className="mb-4 font-bold">{title}</h2>
      {Object.entries(data)
        .sort((a, b) => b[1] - a[1])
        .map(([k, n]) => (
          <div key={k} className="mb-3">
            <div className="mb-1 flex justify-between text-sm">
              <span className="capitalize">{labels[k] || k}</span>
              <span className="font-semibold">
                {n} · {Math.round((n / total) * 100)}%
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-secondary">
              <div className="h-full rounded-full bg-brand" style={{ width: (n / total) * 100 + '%' }} />
            </div>
          </div>
        ))}
    </Card>
  );
}

export default function Analytics() {
  const [days, setDays] = useState(30);
  const [d, setD] = useState(null);
  useEffect(() => {
    setD(null);
    adminApi('/analytics?days=' + days).then(setD);
  }, [days]);
  return (
    <AdminPage
      title="Analytics"
      subtitle="Growth and engagement over time"
      actions={[7, 30, 90].map((n) => (
        <Button key={n} size="sm" variant={days === n ? 'default' : 'outline'} onClick={() => setDays(n)}>
          {n} days
        </Button>
      ))}
    >
      {!d ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Chart title="Sign-ups" series={d.signups} color="bg-sky-400" />
          <Chart title="Matches" series={d.matches} color="bg-brand" />
          <Chart title="Likes" series={d.likes} color="bg-rose-400" />
          <Chart title="Messages" series={d.messages} color="bg-emerald-400" />
          <Chart title="Reels posted" series={d.reels} color="bg-violet-400" />
          <div className="grid gap-4">
            <Split title="Looking for" data={d.lookingFor} labels={Object.fromEntries(Object.entries(LOOKING_FOR).map(([k, v]) => [k, v.label]))} />
            <Card className="p-5">
              <div className="text-sm text-muted-foreground">Verified profiles</div>
              <div className="text-3xl font-extrabold">{d.verifiedShare}%</div>
            </Card>
          </div>
        </div>
      )}
    </AdminPage>
  );
}
