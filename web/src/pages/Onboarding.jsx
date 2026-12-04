import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Loader2, LogOut, MapPin } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import PhotoGrid from '@/components/PhotoGrid';
import { AboutFields, BasicsFields, PromptFields, WorkFields, emptyProfile, toPayload } from '@/components/ProfileFields';
import { Logo } from '@/components/AppShell';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { shareLocation } from '@/lib/location';

const STEPS = [
  { key: 'basics', title: "Let's start with the basics", sub: 'This is how you will appear on Kindred.' },
  { key: 'photos', title: 'Add your best photos', sub: 'Profiles with 3+ photos get twice as many matches.' },
  { key: 'about', title: 'Tell people about you', sub: 'Help us find people you will click with.' },
  { key: 'more', title: 'A little more', sub: 'Optional, but it helps start conversations.' },
  { key: 'location', title: 'Find people near you', sub: 'We show distance only, never your exact location.' },
];

export default function Onboarding() {
  const { setProfile, logout } = useSession();
  const [step, setStep] = useState(0);
  const [f, setF] = useState(emptyProfile);
  const [busy, setBusy] = useState(false);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));

  const valid = [
    f.name.trim() && Number(f.age) >= 18 && Number(f.age) <= 100 && f.gender,
    f.photos.length >= 1,
    f.lookingFor && f.interests.length >= 3,
    true,
    true,
  ][step];

  const finish = async (withLocation) => {
    setBusy(true);
    try {
      const r = await api('/me', { method: 'PUT', body: toPayload({ ...f, prompts: f.prompts.filter((p) => p.a.trim()) }) });
      let profile = r.profile;
      if (withLocation) profile = (await shareLocation().catch((err) => (toast(err.message), null))) || profile;
      toast.success(`Welcome to Kindred, ${profile.name}! 🎉`);
      setProfile(profile);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const s = STEPS[step];
  return (
    <div className="flex min-h-full flex-col bg-brand-soft">
      <header className="mx-auto flex w-full max-w-xl items-center justify-between px-5 pt-5">
        {step > 0 ? (
          <Button variant="ghost" size="icon" onClick={() => setStep(step - 1)} aria-label="Back">
            <ArrowLeft className="!size-5" />
          </Button>
        ) : (
          <Logo />
        )}
        <Button variant="ghost" size="sm" onClick={logout}>
          <LogOut /> Log out
        </Button>
      </header>
      <div className="mx-auto w-full max-w-xl px-5 pt-4">
        <Progress value={((step + 1) / STEPS.length) * 100} />
        <p className="mt-2 text-xs font-medium text-muted-foreground">
          Step {step + 1} of {STEPS.length}
        </p>
      </div>
      <main className="mx-auto w-full max-w-xl flex-1 px-5 py-6">
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.22 }}>
            <h1 className="text-3xl font-extrabold tracking-tight">{s.title}</h1>
            <p className="mb-6 mt-1.5 text-muted-foreground">{s.sub}</p>
            <div className="rounded-3xl border bg-background p-5 shadow-soft">
              {s.key === 'basics' && <BasicsFields f={f} set={set} />}
              {s.key === 'photos' && <PhotoGrid photos={f.photos} onChange={(photos) => set({ photos })} />}
              {s.key === 'about' && <AboutFields f={f} set={set} />}
              {s.key === 'more' && (
                <div className="space-y-6">
                  <WorkFields f={f} set={set} />
                  <div>
                    <h3 className="mb-2 font-semibold">Prompts</h3>
                    <PromptFields f={f} set={set} />
                  </div>
                </div>
              )}
              {s.key === 'location' && (
                <div className="flex flex-col items-center py-6 text-center">
                  <div className="relative mb-6">
                    <span className="absolute inset-0 animate-pulse-ring rounded-full bg-primary/30" />
                    <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-brand shadow-glow">
                      <MapPin className="h-11 w-11 text-white" />
                    </div>
                  </div>
                  <p className="max-w-xs text-sm text-muted-foreground">Kindred uses your location to show people nearby and how far away they are. You can change this anytime.</p>
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </main>
      <footer className="safe-bottom sticky bottom-0 mx-auto w-full max-w-xl px-5 pb-6">
        {s.key === 'location' ? (
          <div className="space-y-2">
            <Button variant="brand" size="lg" className="w-full" disabled={busy} onClick={() => finish(true)}>
              {busy && <Loader2 className="animate-spin" />} Allow location & finish
            </Button>
            <Button variant="ghost" className="w-full" disabled={busy} onClick={() => finish(false)}>
              Maybe later
            </Button>
          </div>
        ) : (
          <Button variant="brand" size="lg" className="w-full" disabled={!valid} onClick={() => setStep(step + 1)}>
            {step === 3 && !f.jobTitle && !f.prompts.length ? 'Skip' : 'Continue'}
          </Button>
        )}
        {!valid && step === 2 && <p className="mt-2 text-center text-xs text-muted-foreground">Pick what you are looking for and at least 3 interests.</p>}
      </footer>
    </div>
  );
}
