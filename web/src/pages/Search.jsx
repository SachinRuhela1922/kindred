import { useEffect, useState } from 'react';
import { Loader2, MapPin, Search as SearchIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Input } from '@/components/ui/input';
import { VerifiedBadge } from '@/components/Badges';
import EmptyState from '@/components/EmptyState';
import PageHeader from '@/components/PageHeader';
import { api } from '@/lib/api';
import { INTEREST_OPTIONS } from '@/lib/format';

export function ProfileTile({ p, onClick }) {
  return (
    <button onClick={onClick} className="group relative aspect-[3/4] overflow-hidden rounded-2xl bg-muted text-left shadow-soft">
      <img src={p.photos[0]?.url} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent" />
      {p.online && <span className="absolute right-2 top-2 h-3 w-3 rounded-full border-2 border-white bg-success" />}
      {p.compatibility != null && <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[11px] font-bold text-primary">{p.compatibility}%</span>}
      <div className="absolute inset-x-3 bottom-3 text-white">
        <div className="flex items-center gap-1 font-bold">
          <span className="truncate">
            {p.name}
            {p.age != null && `, ${p.age}`}
          </span>
          {p.verified && <VerifiedBadge className="h-4 w-4" />}
        </div>
        {(p.distanceKm != null || p.city) && (
          <div className="flex items-center gap-1 text-xs text-white/85">
            <MapPin className="h-3 w-3" /> {p.distanceKm != null ? `${p.distanceKm} km` : p.city}
          </div>
        )}
      </div>
    </button>
  );
}

export default function Search() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (q.trim().length < 2) return setResults(null);
    setBusy(true);
    const t = setTimeout(() => {
      api('/search?q=' + encodeURIComponent(q.trim()))
        .then((r) => setResults(r.results))
        .finally(() => setBusy(false));
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div>
      <PageHeader back title="Search" />
      <div className="p-4">
        <div className="relative">
          <SearchIcon className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input autoFocus placeholder="Name, city, interest, job…" className="h-12 rounded-full pl-11" value={q} onChange={(e) => setQ(e.target.value)} />
          {busy && <Loader2 className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />}
        </div>
        {results === null ? (
          <div className="mt-6">
            <h3 className="mb-3 text-sm font-bold text-muted-foreground">Try an interest</h3>
            <div className="flex flex-wrap gap-2">
              {INTEREST_OPTIONS.slice(0, 16).map((t) => (
                <button key={t} onClick={() => setQ(t)} className="rounded-full border px-4 py-2 text-sm font-medium transition hover:border-primary hover:bg-accent">
                  {t}
                </button>
              ))}
            </div>
          </div>
        ) : results.length === 0 ? (
          <EmptyState icon={SearchIcon} title="No one found" text="Try a different name, city or interest." />
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {results.map((p) => (
              <ProfileTile key={p.email} p={p} onClick={() => navigate('/u/' + encodeURIComponent(p.email))} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
