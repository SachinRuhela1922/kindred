import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import PageHeader from '@/components/PageHeader';
import PhotoGrid from '@/components/PhotoGrid';
import { AboutFields, BasicsFields, PromptFields, WorkFields, toForm, toPayload } from '@/components/ProfileFields';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';

function Section({ title, children }) {
  return (
    <section className="rounded-3xl border bg-background p-5">
      <h2 className="mb-4 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

export default function EditProfile() {
  const { profile, setProfile } = useSession();
  const navigate = useNavigate();
  const [f, setF] = useState(() => toForm(profile));
  const [busy, setBusy] = useState(false);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));

  const save = async () => {
    setBusy(true);
    try {
      const r = await api('/me', { method: 'PUT', body: toPayload({ ...f, prompts: f.prompts.filter((p) => p.a.trim()) }) });
      setProfile(r.profile);
      toast.success('Profile saved');
      navigate('/me');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-secondary/40 pb-28">
      <PageHeader back title="Edit profile" actions={<Button variant="brand" size="sm" onClick={save} disabled={busy}>{busy && <Loader2 className="animate-spin" />} Save</Button>} />
      <div className="space-y-4 p-4">
        <Section title="Photos">
          <PhotoGrid photos={f.photos} onChange={(photos) => set({ photos })} />
        </Section>
        <Section title="Basics">
          <BasicsFields f={f} set={set} />
        </Section>
        <Section title="About you">
          <AboutFields f={f} set={set} />
        </Section>
        <Section title="Prompts">
          <PromptFields f={f} set={set} />
        </Section>
        <Section title="Work & education">
          <WorkFields f={f} set={set} />
        </Section>
        <Button variant="brand" size="lg" className="w-full" onClick={save} disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} Save changes
        </Button>
      </div>
    </div>
  );
}
