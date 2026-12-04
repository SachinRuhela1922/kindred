import { useEffect, useState } from 'react';
import { BadgeCheck, BarChart3, Heart, Bookmark, ChevronRight, Eye, HelpCircle, LogOut, Pencil, Search, Settings, Shield, Star, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { VerifiedBadge } from '@/components/Badges';
import PageHeader from '@/components/PageHeader';
import ProfileDetails, { PhotoCarousel } from '@/components/ProfileDetails';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';

function MenuItem({ icon: Icon, label, hint, onClick, tone = 'text-foreground' }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition hover:bg-secondary/60">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-secondary">
        <Icon className={`h-[18px] w-[18px] ${tone}`} />
      </span>
      <span className="flex-1">
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
      <ChevronRight className="h-4 w-4 text-muted-foreground" />
    </button>
  );
}

export default function Me() {
  const { profile, logout, likesCount } = useSession();
  const navigate = useNavigate();
  const [preview, setPreview] = useState(false);
  const [quota, setQuota] = useState(null);
  const [strength, setStrength] = useState(null);
  useEffect(() => {
    api('/quota').then(setQuota).catch(() => {});
    api('/insights?days=7').then((r) => setStrength(r.profileStrength)).catch(() => {});
  }, []);
  const p = profile;
  const v = p.verification?.status;

  return (
    <div className="pb-6">
      <PageHeader title="Profile" actions={<Button variant="ghost" size="icon" onClick={() => navigate('/settings')} aria-label="Settings"><Settings className="!size-5" /></Button>} />
      <div className="flex flex-col items-center px-4 pt-6 text-center">
        <div className="relative">
          <svg className="absolute -inset-2 h-[calc(100%+16px)] w-[calc(100%+16px)] -rotate-90" viewBox="0 0 120 120">
            <circle cx="60" cy="60" r="56" fill="none" strokeWidth="4" className="stroke-secondary" />
            <circle cx="60" cy="60" r="56" fill="none" strokeWidth="4" strokeLinecap="round" stroke="url(#mg)" strokeDasharray={352} strokeDashoffset={352 * (1 - (strength ?? 0) / 100)} className="transition-all duration-700" />
            <defs>
              <linearGradient id="mg">
                <stop offset="0%" stopColor="hsl(346 84% 58%)" />
                <stop offset="100%" stopColor="hsl(14 90% 60%)" />
              </linearGradient>
            </defs>
          </svg>
          <img src={p.photos[0]?.url} alt="" className="h-28 w-28 rounded-full object-cover" />
          <button onClick={() => navigate('/me/edit')} className="absolute bottom-0 right-0 flex h-9 w-9 items-center justify-center rounded-full bg-brand text-white shadow-glow" aria-label="Edit profile">
            <Pencil className="h-4 w-4" />
          </button>
        </div>
        {strength != null && <span className="-mt-2 rounded-full bg-background px-2.5 py-0.5 text-xs font-bold text-primary shadow-soft">{strength}% complete</span>}
        <h2 className="mt-3 flex items-center gap-2 text-2xl font-extrabold">
          {p.name}, {p.age} {p.verified && <VerifiedBadge className="h-6 w-6" />}
        </h2>
        <div className="mt-1 flex items-center gap-2 text-sm text-muted-foreground">
          {p.city}
        </div>
        <div className="mt-4 flex gap-2">
          <Button variant="outline" onClick={() => setPreview(true)}>
            <Eye /> Preview
          </Button>
          <Button variant="brand" onClick={() => navigate('/me/edit')}>
            <Pencil /> Edit profile
          </Button>
        </div>
      </div>

      {/* Quick stats */}
      <div className="mx-4 mt-6 grid grid-cols-3 gap-2">
        <button onClick={() => navigate('/discover')} className="rounded-2xl border p-3 text-center transition hover:bg-secondary/50">
          <Star className="mx-auto h-5 w-5 fill-sky-500 text-sky-500" />
          <div className="mt-1 text-lg font-extrabold">{quota?.supersLeft ?? '–'}</div>
          <div className="text-[11px] font-medium text-muted-foreground">Super Likes today</div>
        </button>
        <button onClick={() => navigate('/discover')} className="rounded-2xl border p-3 text-center transition hover:bg-secondary/50">
          <Zap className="mx-auto h-5 w-5 fill-violet-500 text-violet-500" />
          <div className="mt-1 text-lg font-extrabold">{p.boostUntil ? 'On' : p.boostReadyAt ? new Date(p.boostReadyAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : 'Ready'}</div>
          <div className="text-[11px] font-medium text-muted-foreground">{p.boostUntil ? 'Boost active' : p.boostReadyAt ? 'Next Boost' : 'Free Boost'}</div>
        </button>
        <button onClick={() => navigate('/likes')} className="rounded-2xl border p-3 text-center transition hover:bg-secondary/50">
          <Heart className="mx-auto h-5 w-5 fill-primary text-primary" />
          <div className="mt-1 text-lg font-extrabold">{likesCount}</div>
          <div className="text-[11px] font-medium text-muted-foreground">Likes you</div>
        </button>
      </div>

      {v !== 'approved' && (
        <button onClick={() => navigate('/verify')} className="mx-4 mt-4 flex w-[calc(100%-2rem)] items-center gap-4 rounded-3xl border border-sky-200 bg-sky-50 p-4 text-left transition hover:bg-sky-100">
          <BadgeCheck className="h-9 w-9 shrink-0 fill-sky-500 text-white" />
          <div className="flex-1">
            <div className="font-bold text-sky-900">{v === 'pending' ? 'Verification in review' : 'Get verified'}</div>
            <div className="text-sm text-sky-800/80">{v === 'pending' ? "We'll let you know soon." : 'Show people your photos are really you.'}</div>
          </div>
          <ChevronRight className="text-sky-700" />
        </button>
      )}

      <div className="mx-4 mt-4 divide-y overflow-hidden rounded-3xl border">
        <MenuItem icon={BarChart3} label="Insights" hint="Profile views, likes and matches" onClick={() => navigate('/insights')} tone="text-primary" />
        <MenuItem icon={Bookmark} label="Favorites" hint="Profiles you saved" onClick={() => navigate('/favorites')} />
        <MenuItem icon={Search} label="Search" hint="Find people by name, city or interest" onClick={() => navigate('/search')} />
        <MenuItem icon={Settings} label="Settings" hint="Discovery, privacy, notifications" onClick={() => navigate('/settings')} />
        <MenuItem icon={Shield} label="Safety center" onClick={() => navigate('/safety')} tone="text-emerald-600" />
        <MenuItem icon={HelpCircle} label="Help & feedback" onClick={() => navigate('/help')} />
        <MenuItem icon={LogOut} label="Log out" onClick={logout} tone="text-destructive" />
      </div>
      {strength != null && strength < 100 && (
        <div className="mx-4 mt-4 rounded-3xl border p-5">
          <div className="mb-2 flex justify-between text-sm font-semibold">
            <span>Profile strength</span>
            <span className="text-primary">{strength}%</span>
          </div>
          <Progress value={strength} />
          <Button variant="link" className="mt-1 h-auto px-0" onClick={() => navigate('/insights')}>
            See tips to improve
          </Button>
        </div>
      )}

      <Sheet open={preview} onOpenChange={setPreview}>
        <SheetContent className="p-0">
          <PhotoCarousel photos={p.photos} rounded={false} className="aspect-[4/5]" />
          <div className="p-6">
            <SheetTitle className="mb-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">This is how others see you</SheetTitle>
            <ProfileDetails p={p} mine />
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
