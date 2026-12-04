import { useState } from 'react';
import { Briefcase, ChevronLeft, ChevronRight, GraduationCap, MapPin, Ruler, Search, Sparkles } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { GENDER_LABEL, LOOKING_FOR, lastSeenText } from '@/lib/format';
import { cn } from '@/lib/utils';
import { VerifiedBadge } from './Badges';

/** Photo carousel with tap zones and progress bars (like stories). */
export function PhotoCarousel({ photos, className, children, rounded = true }) {
  const [i, setI] = useState(0);
  const list = photos?.length ? photos : [{ url: '' }];
  const go = (d) => setI((x) => Math.max(0, Math.min(list.length - 1, x + d)));
  return (
    <div className={cn('relative aspect-[3/4] w-full overflow-hidden bg-muted', rounded && 'rounded-3xl', className)}>
      {list.map((p, j) => (
        <img key={p.url + j} src={p.url} alt="" draggable={false} className={cn('absolute inset-0 h-full w-full select-none object-cover transition-opacity duration-300', j === i ? 'opacity-100' : 'opacity-0')} />
      ))}
      {list.length > 1 && (
        <>
          <div className="absolute inset-x-2 top-2 z-10 flex gap-1">
            {list.map((_, j) => (
              <div key={j} className={cn('h-1 flex-1 rounded-full', j === i ? 'bg-white' : 'bg-white/40')} />
            ))}
          </div>
          <button className="absolute inset-y-0 left-0 z-10 w-1/3" onClick={(e) => (e.stopPropagation(), go(-1))} aria-label="Previous photo">
            {i > 0 && <ChevronLeft className="ml-2 hidden h-8 w-8 rounded-full bg-black/30 p-1 text-white md:block" />}
          </button>
          <button className="absolute inset-y-0 right-0 z-10 flex w-1/3 items-center justify-end" onClick={(e) => (e.stopPropagation(), go(1))} aria-label="Next photo">
            {i < list.length - 1 && <ChevronRight className="mr-2 hidden h-8 w-8 rounded-full bg-black/30 p-1 text-white md:block" />}
          </button>
        </>
      )}
      {children}
    </div>
  );
}

export function CompatibilityRing({ value, size = 56 }) {
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth="5" className="fill-none stroke-secondary" />
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth="5" strokeLinecap="round" stroke="url(#cg)" fill="none" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} className="transition-all duration-700" />
        <defs>
          <linearGradient id="cg" x1="0" x2="1">
            <stop offset="0%" stopColor="hsl(346 84% 58%)" />
            <stop offset="100%" stopColor="hsl(14 90% 60%)" />
          </linearGradient>
        </defs>
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-extrabold">{value}%</span>
    </div>
  );
}

const Row = ({ icon: Icon, children }) =>
  children ? (
    <div className="flex items-center gap-2.5 text-sm">
      <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
      <span>{children}</span>
    </div>
  ) : null;

/** Everything below the photos on a profile page. */
export default function ProfileDetails({ p, mine }) {
  const look = LOOKING_FOR[p.lookingFor];
  const shared = new Set((p.sharedInterests || []).map((s) => s.toLowerCase()));
  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-3xl font-extrabold tracking-tight">
            {p.name}
            {p.age != null && <span className="font-medium">, {p.age}</span>}
          </h1>
          {p.verified && <VerifiedBadge className="h-6 w-6" />}
         
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
          {p.online ? <span className="flex items-center gap-1.5 font-medium text-success"><span className="h-2 w-2 rounded-full bg-success" /> Online now</span> : p.lastSeen && !mine && <span>{lastSeenText(p.lastSeen)}</span>}
          {(p.city || p.distanceKm != null) && (
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5" />
              {[p.city, p.distanceKm != null && `${p.distanceKm < 1 ? 'less than 1' : p.distanceKm} km away`].filter(Boolean).join(' · ')}
            </span>
          )}
        </div>
      </div>

      {p.compatibility != null && !mine && (
        <div className="flex items-center gap-4 rounded-2xl bg-brand-soft p-4">
          <CompatibilityRing value={p.compatibility} />
          <div>
            <div className="font-bold">Compatibility</div>
            <div className="text-sm text-muted-foreground">
              {p.sharedInterests?.length ? `You both like ${p.sharedInterests.slice(0, 3).join(', ')}` : 'Based on your preferences and location'}
            </div>
          </div>
        </div>
      )}

      {look && (
        <div className="rounded-2xl border p-4">
          <div className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <Search className="h-3.5 w-3.5" /> Looking for
          </div>
          <div className="text-lg font-semibold">
            {look.emoji} {look.label}
          </div>
        </div>
      )}

      {p.bio && (
        <div>
          <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">About me</h3>
          <p className="whitespace-pre-line leading-relaxed">{p.bio}</p>
        </div>
      )}

      {(p.jobTitle || p.school || p.height || p.gender) && (
        <div className="space-y-2.5 rounded-2xl border p-4">
          <Row icon={Briefcase}>{[p.jobTitle, p.company && `at ${p.company}`].filter(Boolean).join(' ')}</Row>
          <Row icon={GraduationCap}>{p.school}</Row>
          <Row icon={Ruler}>{p.height ? `${p.height} cm` : null}</Row>
          <Row icon={Sparkles}>{GENDER_LABEL[p.gender]}</Row>
        </div>
      )}

      {p.prompts?.map((pr) => (
        <div key={pr.q} className="rounded-2xl bg-secondary/60 p-5">
          <div className="text-sm font-semibold text-muted-foreground">{pr.q}</div>
          <div className="mt-1.5 text-xl font-bold leading-snug">{pr.a}</div>
        </div>
      ))}

      {p.interests?.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Interests</h3>
          <div className="flex flex-wrap gap-2">
            {p.interests.map((t) => (
              <Badge key={t} variant={shared.has(t.toLowerCase()) ? 'default' : 'secondary'} className="px-3 py-1 text-sm font-medium">
                {t}
              </Badge>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
