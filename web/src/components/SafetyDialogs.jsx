import { useState } from 'react';
import { motion } from 'framer-motion';
import { Flag, Heart, MessageCircle, ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';
import { REPORT_REASONS } from '@/lib/format';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/utils';
import UserAvatar from './UserAvatar';

export function ReportDialog({ person, open, onOpenChange, onDone }) {
  const [reason, setReason] = useState('');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await api('/reports', { method: 'POST', body: { email: person.email, reason, details, block: alsoBlock } });
      toast.success('Thanks for letting us know', { description: 'Our safety team will review this report.' });
      onOpenChange(false);
      onDone?.(alsoBlock);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-red-50">
            <Flag className="h-6 w-6 text-destructive" />
          </div>
          <DialogTitle>Report {person?.name}</DialogTitle>
          <DialogDescription>Your report is anonymous. They won't know it was you.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-2">
          {Object.entries(REPORT_REASONS).map(([k, label]) => (
            <button
              key={k}
              onClick={() => setReason(k)}
              className={cn('rounded-xl border px-4 py-3 text-left text-sm font-medium transition', reason === k ? 'border-primary bg-accent text-primary' : 'hover:bg-secondary')}
            >
              {label}
            </button>
          ))}
        </div>
        <Textarea placeholder="Tell us more (optional)" value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} />
        <label className="flex items-center justify-between rounded-xl bg-secondary/60 px-4 py-3 text-sm font-medium">
          Also block {person?.name}
          <Switch checked={alsoBlock} onCheckedChange={setAlsoBlock} />
        </label>
        <DialogFooter>
          <Button variant="destructive" disabled={!reason || busy} onClick={submit} className="w-full">
            Submit report
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function BlockDialog({ person, open, onOpenChange, onDone }) {
  const [busy, setBusy] = useState(false);
  const block = async () => {
    setBusy(true);
    try {
      await api('/blocks', { method: 'POST', body: { email: person.email } });
      toast.success(`${person.name} is blocked`);
      onOpenChange(false);
      onDone?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-red-50">
            <ShieldAlert className="h-6 w-6 text-destructive" />
          </div>
          <DialogTitle>Block {person?.name}?</DialogTitle>
          <DialogDescription>You won't see each other anywhere on Kindred, and your match and chat will be removed. You can unblock later in Settings.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="destructive" disabled={busy} onClick={block}>
            Block
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** "It's a match!" celebration. */
export function MatchDialog({ person, onClose }) {
  const { profile } = useSession();
  const navigate = useNavigate();
  if (!person) return null;
  return (
    <Dialog open={!!person} onOpenChange={(o) => !o && onClose()}>
      <DialogContent hideClose className="overflow-hidden border-0 bg-brand p-0 text-white">
        <div className="flex flex-col items-center px-6 pb-8 pt-10 text-center">
          <motion.h2 initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="font-serif text-5xl font-black italic tracking-tight drop-shadow">
            It's a Match!
          </motion.h2>
          <DialogTitle className="sr-only">It's a match</DialogTitle>
          <p className="mt-2 text-white/90">You and {person.name} liked each other.</p>
          <div className="relative my-8 flex items-center">
            <motion.div initial={{ x: -60, rotate: -20, opacity: 0 }} animate={{ x: 10, rotate: -8, opacity: 1 }} transition={{ type: 'spring', delay: 0.1 }}>
              <img src={profile?.photos?.[0]?.url} alt="" className="h-36 w-28 rounded-2xl border-4 border-white object-cover shadow-card" />
            </motion.div>
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.35, type: 'spring' }} className="z-10 -mx-3 flex h-12 w-12 items-center justify-center rounded-full bg-white shadow-card">
              <Heart className="h-6 w-6 fill-primary text-primary" />
            </motion.div>
            <motion.div initial={{ x: 60, rotate: 20, opacity: 0 }} animate={{ x: -10, rotate: 8, opacity: 1 }} transition={{ type: 'spring', delay: 0.1 }}>
              <img src={person.photos?.[0]?.url} alt="" className="h-36 w-28 rounded-2xl border-4 border-white object-cover shadow-card" />
            </motion.div>
          </div>
          <Button
            size="lg"
            className="w-full bg-white text-primary hover:bg-white/90"
            onClick={() => {
              onClose();
              navigate('/chats/' + encodeURIComponent(person.email));
            }}
          >
            <MessageCircle /> Send a message
          </Button>
          <Button variant="ghost" className="mt-2 w-full text-white hover:bg-white/10" onClick={onClose}>
            Keep swiping
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function PersonRow({ person, right, onClick }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition hover:bg-secondary">
      <UserAvatar src={person.photo || person.photos?.[0]?.url} name={person.name} />
      <div className="min-w-0 flex-1 truncate font-semibold">{person.name}</div>
      {right}
    </button>
  );
}
