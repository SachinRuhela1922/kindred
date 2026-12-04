import { useEffect, useState } from 'react';
import { Bell, EyeOff, Lock, LogOut, MapPin, ShieldBan, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import PageHeader from '@/components/PageHeader';
import UserAvatar from '@/components/UserAvatar';
import { ChoiceChips } from '@/components/ProfileFields';
import { api } from '@/lib/api';
import { INTERESTED_LABEL } from '@/lib/format';
import { shareLocation } from '@/lib/location';
import { useSession } from '@/lib/session';

function Group({ icon: Icon, title, children }) {
  return (
    <section className="rounded-3xl border bg-background">
      <h2 className="flex items-center gap-2 px-5 pb-1 pt-4 text-sm font-bold text-muted-foreground">
        <Icon className="h-4 w-4" /> {title}
      </h2>
      <div className="divide-y">{children}</div>
    </section>
  );
}

function Toggle({ label, hint, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-center gap-4 px-5 py-3.5">
      <div className="flex-1">
        <div className="flex items-center gap-1.5 text-sm font-semibold">
          {label}
        </div>
        {hint && <div className="text-xs text-muted-foreground">{hint}</div>}
      </div>
      <Switch checked={!!checked} onCheckedChange={onChange} />
    </label>
  );
}

export default function Settings() {
  const { profile, setProfile, logout } = useSession();
  const navigate = useNavigate();
  const [prefs, setPrefs] = useState(profile.prefs);
  const [blocked, setBlocked] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [confirm, setConfirm] = useState('');

  useEffect(() => {
    api('/blocks').then((r) => setBlocked(r.blocked)).catch(() => setBlocked([]));
  }, []);

  const patch = async (body) => {
    try {
      const r = await api('/me/settings', { method: 'PATCH', body });
      setProfile(r.profile);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const unblock = async (email) => {
    await api('/blocks/' + encodeURIComponent(email), { method: 'DELETE' });
    setBlocked((b) => b.filter((x) => x.email !== email));
    toast('Unblocked');
  };
  const deleteAccount = async () => {
    await api('/me', { method: 'DELETE' });
    toast('Your account was deleted. Take care! 👋');
    logout();
  };

  return (
    <div className="bg-secondary/40 pb-10">
      <PageHeader back title="Settings" />
      <div className="space-y-4 p-4">
        <Group icon={SlidersHorizontal} title="Discovery">
          <div className="space-y-6 px-5 py-4">
            <div>
              <div className="mb-2 text-sm font-semibold">Show me</div>
              <ChoiceChips options={Object.entries(INTERESTED_LABEL)} value={profile.interestedIn} onChange={(interestedIn) => patch({ interestedIn })} />
            </div>
            <div>
              <div className="mb-2 flex justify-between text-sm font-semibold">
                <span>Age range</span>
                <span className="text-primary">
                  {prefs.ageMin} – {prefs.ageMax}
                </span>
              </div>
              <Slider min={18} max={80} value={[prefs.ageMin, prefs.ageMax]} onValueChange={([ageMin, ageMax]) => setPrefs({ ...prefs, ageMin, ageMax })} onValueCommit={([ageMin, ageMax]) => patch({ prefs: { ...prefs, ageMin, ageMax } })} minStepsBetweenThumbs={1} />
            </div>
            <div>
              <div className="mb-2 flex justify-between text-sm font-semibold">
                <span>Maximum distance</span>
                <span className="text-primary">{prefs.maxDistanceKm} km</span>
              </div>
              <Slider min={1} max={500} value={[prefs.maxDistanceKm]} onValueChange={([maxDistanceKm]) => setPrefs({ ...prefs, maxDistanceKm })} onValueCommit={([maxDistanceKm]) => patch({ prefs: { ...prefs, maxDistanceKm } })} />
            </div>
          </div>
          <Toggle label="Verified profiles only" checked={profile.prefs.verifiedOnly} onChange={(v) => patch({ prefs: { ...prefs, verifiedOnly: v } })} />
          <div className="flex items-center gap-4 px-5 py-3.5">
            <MapPin className="h-5 w-5 text-muted-foreground" />
            <div className="flex-1">
              <div className="text-sm font-semibold">Location</div>
              <div className="text-xs text-muted-foreground">{profile.hasLocation ? `Using your location${profile.city ? ` · ${profile.city}` : ''}` : 'Not shared — distance filters are off'}</div>
            </div>
            <Button size="sm" variant="outline" onClick={() => shareLocation().then((p) => (setProfile(p), toast.success('Location updated'))).catch((e) => toast.error(e.message))}>
              {profile.hasLocation ? 'Update' : 'Turn on'}
            </Button>
          </div>
        </Group>

        <Group icon={Lock} title="Privacy">
          <Toggle label="Incognito mode" hint="Only people you like can see your profile" checked={profile.privacy.incognito} onChange={(v) => patch({ privacy: { incognito: v } })} />
          <Toggle label="Pause my profile" hint="Hide me from Discover. Matches can still chat." checked={profile.privacy.paused} onChange={(v) => patch({ privacy: { paused: v } })} />
          <Toggle label="Show my online status" checked={profile.privacy.showOnline} onChange={(v) => patch({ privacy: { showOnline: v } })} />
          <Toggle label="Send read receipts" hint="Let matches see when you've read their messages" checked={profile.privacy.readReceipts} onChange={(v) => patch({ privacy: { readReceipts: v } })} />
          <Toggle label="Hide my age" checked={profile.privacy.hideAge} onChange={(v) => patch({ privacy: { hideAge: v } })} />
          <Toggle label="Hide my distance" checked={profile.privacy.hideDistance} onChange={(v) => patch({ privacy: { hideDistance: v } })} />
        </Group>

        <Group icon={Bell} title="Notifications">
          <Toggle label="New messages" checked={profile.notifPrefs.messages} onChange={(v) => patch({ notifPrefs: { messages: v } })} />
          <Toggle label="New matches" checked={profile.notifPrefs.matches} onChange={(v) => patch({ notifPrefs: { matches: v } })} />
          <Toggle label="Likes & Super Likes" checked={profile.notifPrefs.likes} onChange={(v) => patch({ notifPrefs: { likes: v } })} />
          <Toggle label="Calls" checked={profile.notifPrefs.calls} onChange={(v) => patch({ notifPrefs: { calls: v } })} />
          {'Notification' in window && Notification.permission !== 'granted' && (
            <div className="px-5 py-3.5">
              <Button size="sm" variant="outline" onClick={() => Notification.requestPermission().then((p) => toast(p === 'granted' ? 'Browser notifications on' : 'Notifications are blocked in your browser settings'))}>
                Enable browser notifications
              </Button>
            </div>
          )}
        </Group>

        <Group icon={ShieldBan} title="Blocked people">
          {blocked === null ? null : blocked.length === 0 ? (
            <p className="px-5 py-4 text-sm text-muted-foreground">You haven't blocked anyone.</p>
          ) : (
            blocked.map((b) => (
              <div key={b.email} className="flex items-center gap-3 px-5 py-3">
                <UserAvatar src={b.photo} name={b.name} size="sm" />
                <span className="flex-1 text-sm font-semibold">{b.name}</span>
                <Button size="sm" variant="outline" onClick={() => unblock(b.email)}>
                  Unblock
                </Button>
              </div>
            ))
          )}
        </Group>

        <Group icon={EyeOff} title="Account">
          <button onClick={logout} className="flex w-full items-center gap-3 px-5 py-3.5 text-left text-sm font-semibold">
            <LogOut className="h-4 w-4" /> Log out
          </button>
          <button onClick={() => setDeleting(true)} className="flex w-full items-center gap-3 px-5 py-3.5 text-left text-sm font-semibold text-destructive">
            <Trash2 className="h-4 w-4" /> Delete account
          </button>
        </Group>
      </div>

      <Dialog open={deleting} onOpenChange={setDeleting}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>This permanently deletes your profile, photos, matches, messages, stories and reels. This can't be undone. Type DELETE to confirm.</DialogDescription>
          </DialogHeader>
          <Input value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="DELETE" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(false)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={confirm !== 'DELETE'} onClick={deleteAccount}>
              Delete forever
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
