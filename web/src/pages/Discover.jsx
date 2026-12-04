import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useTransform } from 'framer-motion';
import { Bell, Heart, Info, MapPin, RotateCcw, SlidersHorizontal, Star, X, Zap } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Logo } from '@/components/AppShell';
import { VerifiedBadge } from '@/components/Badges';
import EmptyState from '@/components/EmptyState';
import ProfileDetails, { PhotoCarousel } from '@/components/ProfileDetails';
import { MatchDialog } from '@/components/SafetyDialogs';
import { ChoiceChips } from '@/components/ProfileFields';
import { api } from '@/lib/api';
import { LOOKING_FOR } from '@/lib/format';
import { shareLocation } from '@/lib/location';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/utils';

const SWIPE_X = 120;

const SwipeCard = forwardRef(function SwipeCard({ p, top, index, onSwipe, onInfo }, ref) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-300, 300], [-18, 18]);
  const likeOpacity = useTransform(x, [30, 120], [0, 1]);
  const nopeOpacity = useTransform(x, [-120, -30], [1, 0]);
  const superOpacity = useTransform(y, [-120, -40], [1, 0]);

  const flying = useRef(false);
  const fly = useCallback(
    async (action) => {
      if (flying.current) return;
      flying.current = true;
      const to = action === 'like' ? { x: 600, y: 40 } : action === 'pass' ? { x: -600, y: 40 } : { x: 0, y: -800 };
      animate(y, to.y, { duration: 0.35 });
      await animate(x, to.x, { duration: 0.35 });
      onSwipe(action);
    },
    [x, y, onSwipe]
  );
  useImperativeHandle(ref, () => ({ fly }), [fly]);

  return (
    <motion.div
      className="absolute inset-0 will-change-transform"
      style={{ x, y, rotate, zIndex: 10 - index }}
      initial={{ scale: 0.94, y: 16, opacity: 0 }}
      animate={{ scale: top ? 1 : 0.95, y: top ? 0 : 14, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 300, damping: 28 }}
      drag={top}
      dragElastic={0.9}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      onDragEnd={(_, info) => {
        if (info.offset.x > SWIPE_X || info.velocity.x > 700) fly('like');
        else if (info.offset.x < -SWIPE_X || info.velocity.x < -700) fly('pass');
        else if (info.offset.y < -SWIPE_X || info.velocity.y < -800) fly('super');
      }}
    >
      <PhotoCarousel photos={p.photos} className="h-full shadow-card" rounded>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />
        {/* Stamps */}
        <motion.div style={{ opacity: likeOpacity }} className="pointer-events-none absolute left-6 top-10 z-20 -rotate-12 rounded-xl border-4 border-emerald-400 px-3 py-1 text-4xl font-black tracking-wider text-emerald-400">
          LIKE
        </motion.div>
        <motion.div style={{ opacity: nopeOpacity }} className="pointer-events-none absolute right-6 top-10 z-20 rotate-12 rounded-xl border-4 border-rose-500 px-3 py-1 text-4xl font-black tracking-wider text-rose-500">
          NOPE
        </motion.div>
        <motion.div style={{ opacity: superOpacity }} className="pointer-events-none absolute bottom-48 left-1/2 z-20 -translate-x-1/2 -rotate-6 rounded-xl border-4 border-sky-400 px-3 py-1 text-3xl font-black tracking-wider text-sky-400">
          SUPER LIKE
        </motion.div>

        <div className="absolute left-3 top-5 z-20 flex flex-wrap gap-1.5">
          {p.superLikedYou && (
            <Badge className="bg-sky-500 text-white">
              <Star className="fill-white" /> Super Liked you
            </Badge>
          )}
          {p.boosted && (
            <Badge className="bg-violet-500 text-white">
              <Zap className="fill-white" /> Boosted
            </Badge>
          )}
        </div>

        <div className="absolute inset-x-0 bottom-0 z-20 p-5 text-white">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-3xl font-extrabold drop-shadow">
                  {p.name}
                  {p.age != null && <span className="font-medium">, {p.age}</span>}
                </h2>
                {p.verified && <VerifiedBadge className="h-6 w-6" />}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-white/90">
                {p.online && (
                  <span className="flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" /> Online
                  </span>
                )}
                {(p.distanceKm != null || p.city) && (
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" /> {p.distanceKm != null ? `${p.distanceKm} km away` : p.city}
                  </span>
                )}
                {LOOKING_FOR[p.lookingFor] && <span>{LOOKING_FOR[p.lookingFor].emoji} {LOOKING_FOR[p.lookingFor].label}</span>}
              </div>
            </div>
            <button onClick={(e) => (e.stopPropagation(), onInfo())} className="pointer-events-auto flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20 backdrop-blur transition hover:bg-white/30" aria-label="More info">
              <Info className="h-5 w-5" />
            </button>
          </div>
          {p.bio && <p className="mt-2 line-clamp-2 text-sm text-white/90">{p.bio}</p>}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {p.compatibility != null && <Badge variant="glass">💞 {p.compatibility}% match</Badge>}
            {p.interests.slice(0, 3).map((t) => (
              <Badge key={t} variant="glass" className={cn(p.sharedInterests?.includes(t) && 'border-white bg-white/35')}>
                {t}
              </Badge>
            ))}
          </div>
        </div>
      </PhotoCarousel>
    </motion.div>
  );
});

function ActionButton({ onClick, className, label, children, size = 'md', disabled }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={cn(
        'flex items-center justify-center rounded-full border bg-background shadow-soft transition hover:scale-110 active:scale-90 disabled:opacity-40 disabled:hover:scale-100',
        size === 'lg' ? 'h-16 w-16 [&_svg]:h-8 [&_svg]:w-8' : 'h-12 w-12 [&_svg]:h-5 [&_svg]:w-5',
        className
      )}
    >
      {children}
    </button>
  );
}

function FiltersSheet({ open, onOpenChange, filters, setFilters, onApply }) {
  const { profile, setProfile } = useSession();
  const [f, setF] = useState(filters);
  useEffect(() => setF(filters), [filters, open]);
  const save = async () => {
    setFilters(f);
    onOpenChange(false);
    // Age, distance and verified-only are saved as preferences too
    try {
      const r = await api('/me/settings', { method: 'PATCH', body: { prefs: { ageMin: f.age[0], ageMax: f.age[1], maxDistanceKm: f.distance, verifiedOnly: f.verifiedOnly } } });
      setProfile(r.profile);
    } catch {
      /* filters still apply for this session */
    }
    onApply?.();
  };
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Discovery filters</SheetTitle>
        </SheetHeader>
        <div className="space-y-7">
          <div>
            <div className="mb-2 flex justify-between text-sm font-semibold">
              <span>Age range</span>
              <span className="text-primary">
                {f.age[0]} – {f.age[1]}
              </span>
            </div>
            <Slider min={18} max={80} step={1} value={f.age} onValueChange={(age) => setF({ ...f, age })} minStepsBetweenThumbs={1} />
          </div>
          <div>
            <div className="mb-2 flex justify-between text-sm font-semibold">
              <span>Maximum distance</span>
              <span className="text-primary">{f.distance} km</span>
            </div>
            <Slider min={1} max={500} step={1} value={[f.distance]} onValueChange={([distance]) => setF({ ...f, distance })} />
            {!profile?.hasLocation && <p className="mt-2 text-xs text-muted-foreground">Turn on location to filter by distance.</p>}
          </div>
          <div>
            <div className="mb-2 text-sm font-semibold">Looking for</div>
            <ChoiceChips options={[['', 'Anything'], ...Object.entries(LOOKING_FOR).map(([k, v]) => [k, v.label])]} value={f.lookingFor} onChange={(lookingFor) => setF({ ...f, lookingFor })} />
          </div>
          <label className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Verified profiles only</div>
              <div className="text-xs text-muted-foreground">Only show people with a blue badge</div>
            </div>
            <Switch checked={f.verifiedOnly} onCheckedChange={(verifiedOnly) => setF({ ...f, verifiedOnly })} />
          </label>
          <label className="flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Online now</div>
              <div className="text-xs text-muted-foreground">People active right now</div>
            </div>
            <Switch checked={f.onlineOnly} onCheckedChange={(onlineOnly) => setF({ ...f, onlineOnly })} />
          </label>
          <Button variant="brand" size="lg" className="w-full" onClick={save}>
            Show people
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}

export default function Discover() {
  const { profile, setProfile, notifUnread } = useSession();
  const navigate = useNavigate();
  const [deck, setDeck] = useState(null);
  const [filters, setFilters] = useState(() => ({
    age: [profile?.prefs?.ageMin || 18, profile?.prefs?.ageMax || 60],
    distance: profile?.prefs?.maxDistanceKm || 100,
    verifiedOnly: !!profile?.prefs?.verifiedOnly,
    onlineOnly: false,
    lookingFor: '',
  }));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [match, setMatch] = useState(null);
  const [details, setDetails] = useState(null);
  const [quota, setQuota] = useState(null);
  const cards = useRef({}); // email -> swipe handle of a mounted card

  const load = useCallback(async () => {
    setDeck(null);
    const q = new URLSearchParams({ ageMin: filters.age[0], ageMax: filters.age[1], distance: filters.distance, verifiedOnly: filters.verifiedOnly, onlineOnly: filters.onlineOnly });
    if (filters.lookingFor) q.set('lookingFor', filters.lookingFor);
    try {
      const [r, qt] = await Promise.all([api('/discover?' + q), api('/quota')]);
      setDeck(r.profiles);
      setQuota(qt);
    } catch (err) {
      toast.error(err.message);
      setDeck([]);
    }
  }, [filters]);
  useEffect(() => {
    load();
  }, [load]);

  const swipe = useCallback(
    async (action) => {
      const p = deck?.[0];
      if (!p) return;
      setDeck((d) => d.slice(1));
      try {
        const r = await api('/swipe', { method: 'POST', body: { to: p.email, action } });
        setQuota(r.quota);
        if (r.matched) setMatch(r.profile || p);
        else if (action === 'super') toast(`You Super Liked ${p.name} ⭐`, { description: 'They will see you first.' });
      } catch (err) {
        setDeck((d) => [{ ...p, _k: Date.now() }, ...d]); // put the card back (new key so it animates in again)
        toast.error(err.message);
      }
    },
    [deck]
  );

  const press = (action) => {
    if (action === 'super' && quota && quota.supersLeft <= 0) return toast("You've used today's Super Likes", { description: 'You get 5 new ones tomorrow.' });
    const handle = deck?.[0] && cards.current[deck[0].email];
    if (handle) handle.fly(action);
    else swipe(action);
  };

  const rewind = async () => {
    try {
      const r = await api('/rewind', { method: 'POST' });
      if (r.profile) setDeck((d) => [{ ...r.profile, _k: Date.now() }, ...(d || [])]);
    } catch (err) {
      toast(err.message);
    }
  };

  const boost = async () => {
    if (profile.boostUntil) return toast("You're boosted! ⚡", { description: 'You are shown first in Discover right now.' });
    try {
      const r = await api('/boost', { method: 'POST' });
      setProfile(r.profile);
      toast.success('Boost activated ⚡', { description: "You'll be seen first for the next 30 minutes." });
    } catch (err) {
      toast(err.message);
    }
  };

  // Keyboard: ← pass, → like, ↑ super
  useEffect(() => {
    const k = (e) => {
      if (e.target.closest('input,textarea') || filtersOpen || details) return;
      if (e.key === 'ArrowLeft') press('pass');
      if (e.key === 'ArrowRight') press('like');
      if (e.key === 'ArrowUp') press('super');
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  return (
    <div className="flex h-full flex-col bg-gradient-to-b from-background to-secondary/40">
      <header className="flex items-center justify-between px-4 py-3">
        <Logo />
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" onClick={boost} aria-label="Boost" className={cn(profile?.boostUntil && 'text-violet-500')}>
            <Zap className={cn('!size-5', profile?.boostUntil && 'fill-violet-500')} />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => setFiltersOpen(true)} aria-label="Filters">
            <SlidersHorizontal className="!size-5" />
          </Button>
          <Button variant="ghost" size="icon" onClick={() => navigate('/notifications')} aria-label="Notifications" className="relative md:hidden">
            <Bell className="!size-5" />
            {notifUnread > 0 && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full border-2 border-background bg-primary" />}
          </Button>
        </div>
      </header>

      <div className="relative mx-auto w-full max-w-[420px] flex-1 px-3">
        {deck === null ? (
          <div className="flex h-full items-center justify-center">
            <div className="relative">
              <span className="absolute inset-0 animate-pulse-ring rounded-full bg-primary/40" />
              <img src={profile?.photos?.[0]?.url} alt="" className="relative h-24 w-24 rounded-full border-4 border-background object-cover shadow-card" />
            </div>
          </div>
        ) : deck.length === 0 ? (
          <EmptyState
            icon={Heart}
            title="You've seen everyone for now"
            text={profile?.hasLocation ? 'Try widening your filters, or check back later for new people.' : 'Turn on location to discover people near you, or widen your filters.'}
            action={
              <div className="flex flex-col gap-2">
                <Button variant="brand" onClick={() => setFiltersOpen(true)}>
                  <SlidersHorizontal /> Adjust filters
                </Button>
                {!profile?.hasLocation && (
                  <Button variant="outline" onClick={() => shareLocation().then((p) => (setProfile(p), load())).catch((e) => toast.error(e.message))}>
                    <MapPin /> Use my location
                  </Button>
                )}
              </div>
            }
          />
        ) : (
          <div className="relative h-full max-h-[640px] min-h-[420px]">
            <AnimatePresence>
              {deck
                .slice(0, 3)
                .reverse()
                .map((p) => {
                  const i = deck.indexOf(p);
                  return <SwipeCard key={p.email + (p._k || '')} ref={(el) => (el ? (cards.current[p.email] = el) : delete cards.current[p.email])} p={p} top={i === 0} index={i} onSwipe={swipe} onInfo={() => setDetails(p)} />;
                })}
            </AnimatePresence>
          </div>
        )}
      </div>

      {deck?.length > 0 && (
        <div className="flex items-center justify-center gap-4 py-4">
          <ActionButton onClick={rewind} label="Rewind" className="text-amber-500">
            <RotateCcw />
          </ActionButton>
          <ActionButton onClick={() => press('pass')} label="Pass" size="lg" className="text-rose-500">
            <X strokeWidth={3} />
          </ActionButton>
          <ActionButton onClick={() => press('super')} label="Super Like" className="relative text-sky-500">
            <Star className="fill-sky-500" />
            {quota && <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-500 px-1 text-[10px] font-bold text-white">{quota.supersLeft}</span>}
          </ActionButton>
          <ActionButton onClick={() => press('like')} label="Like" size="lg" className="border-0 bg-brand text-white shadow-glow">
            <Heart className="fill-white" />
          </ActionButton>
          <ActionButton onClick={boost} label="Boost" className="text-violet-500">
            <Zap className="fill-violet-500" />
          </ActionButton>
        </div>
      )}
      {quota && deck?.length > 0 && <p className="-mt-2 pb-3 text-center text-xs text-muted-foreground">{quota.supersLeft} Super Like{quota.supersLeft === 1 ? '' : 's'} left today</p>}

      <FiltersSheet open={filtersOpen} onOpenChange={setFiltersOpen} filters={filters} setFilters={setFilters} />
      <MatchDialog person={match} onClose={() => setMatch(null)} />

      <Sheet open={!!details} onOpenChange={(o) => !o && setDetails(null)}>
        <SheetContent className="p-0">
          {details && (
            <>
              <PhotoCarousel photos={details.photos} rounded={false} className="aspect-[4/5]" />
              <div className="p-6">
                <SheetTitle className="sr-only">{details.name}</SheetTitle>
                <ProfileDetails p={details} />
                <div className="sticky bottom-0 mt-6 flex justify-center gap-4 bg-gradient-to-t from-background pb-2 pt-4">
                  <ActionButton label="Pass" size="lg" className="text-rose-500" onClick={() => (setDetails(null), press('pass'))}>
                    <X strokeWidth={3} />
                  </ActionButton>
                  <ActionButton label="Super Like" className="self-center text-sky-500" onClick={() => (setDetails(null), press('super'))}>
                    <Star className="fill-sky-500" />
                  </ActionButton>
                  <ActionButton label="Like" size="lg" className="border-0 bg-brand text-white shadow-glow" onClick={() => (setDetails(null), press('like'))}>
                    <Heart className="fill-white" />
                  </ActionButton>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
