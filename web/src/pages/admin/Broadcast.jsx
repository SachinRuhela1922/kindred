import { useState } from 'react';
import { Loader2, Megaphone, Send } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { adminApi } from '@/lib/api';
import { AdminPage } from './AdminApp';

export default function Broadcast() {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      const r = await adminApi('/broadcast', { method: 'POST', body: { title, body } });
      toast.success(`Sent to ${r.sent} users`);
      setTitle('');
      setBody('');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <AdminPage title="Announcements" subtitle="Send an in-app notification to every active user">
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="space-y-4 p-6">
          <div className="space-y-1.5">
            <Label>Title</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="e.g. New feature: Reels 🎬" />
          </div>
          <div className="space-y-1.5">
            <Label>Message</Label>
            <Textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={300} rows={5} placeholder="Tell everyone what's new…" />
            <div className="text-right text-xs text-muted-foreground">{body.length}/300</div>
          </div>
          <Button className="w-full" size="lg" disabled={busy || !title.trim()} onClick={send}>
            {busy ? <Loader2 className="animate-spin" /> : <Send />} Send to everyone
          </Button>
        </Card>
        <div>
          <div className="mb-2 text-sm font-semibold text-muted-foreground">Preview</div>
          <div className="flex items-start gap-3 rounded-2xl border bg-background p-4 shadow-soft">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
              <Megaphone className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="font-semibold">{title || 'Your title'}</div>
              <div className="text-sm text-muted-foreground">{body || 'Your message will appear here.'}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">just now</div>
            </div>
          </div>
        </div>
      </div>
    </AdminPage>
  );
}
