import { useCallback, useRef, useState } from 'react';
import { BadgeCheck, Clapperboard, Eye, EyeOff, Heart, Link2, Loader2, Pencil, Play, Trash2, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { adminApi } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { cn } from '@/lib/utils';
import { AdminPage, useAdminLive } from './AdminApp';

/** Add official reels from video links or an uploaded file. */
function AddReels({ onAdded }) {
  const [tab, setTab] = useState('link');
  const [links, setLinks] = useState('');
  const [caption, setCaption] = useState('');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState([]);
  const fileRef = useRef(null);
  const linkList = links.split(/\s+/).filter(Boolean);

  const publish = async () => {
    setBusy(true);
    setFailed([]);
    try {
      let body = { caption };
      if (tab === 'upload') {
        const fd = new FormData();
        fd.append('video', file);
        body.video = await adminApi('/reels/upload', { method: 'POST', body: fd });
      } else body.links = linkList;
      const r = await adminApi('/reels', { method: 'POST', body });
      setFailed(r.failed || []);
      toast.success(`${r.created.length} reel${r.created.length === 1 ? '' : 's'} published`, { description: 'Users see them in Reels right away.' });
      setLinks((r.failed || []).map((f) => f.link).join('\n'));
      setCaption('');
      setFile(null);
      onAdded();
    } catch (err) {
      if (err.failed) setFailed(err.failed);
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const ready = tab === 'link' ? linkList.length > 0 : !!file;
  return (
    <Card className="mb-6 p-5">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
          <Clapperboard className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-bold">Add official reels</h2>
          <p className="text-sm text-muted-foreground">They show in everyone's Reels feed from the “Kindred” account.</p>
        </div>
      </div>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="link">
            <Link2 className="mr-1.5 h-4 w-4" /> Video links
          </TabsTrigger>
          <TabsTrigger value="upload">
            <Upload className="mr-1.5 h-4 w-4" /> Upload file
          </TabsTrigger>
        </TabsList>
        <TabsContent value="link" className="space-y-2">
          <Textarea rows={4} placeholder={'https://example.com/video1.mp4\nhttps://example.com/video2.mp4'} value={links} onChange={(e) => setLinks(e.target.value)} className="font-mono text-sm" />
          <p className="text-xs text-muted-foreground">
            One link per line (up to 10). Use direct video links (MP4, MOV, WEBM) — they're copied to your storage so they stay up. YouTube/Instagram page links can't be used; download the video and upload it instead.
          </p>
        </TabsContent>
        <TabsContent value="upload">
          <input ref={fileRef} type="file" accept="video/*" hidden onChange={(e) => setFile(e.target.files?.[0] || null)} />
          {file ? (
            <div className="flex items-center gap-3 rounded-xl border p-3">
              <video src={URL.createObjectURL(file)} className="h-20 w-12 rounded-md bg-black object-cover" muted />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{file.name}</div>
                <div className="text-xs text-muted-foreground">{(file.size / 1024 / 1024).toFixed(1)} MB</div>
              </div>
              <Button size="icon-sm" variant="ghost" onClick={() => setFile(null)} aria-label="Remove file">
                <X />
              </Button>
            </div>
          ) : (
            <button onClick={() => fileRef.current?.click()} className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed p-8 text-sm text-muted-foreground transition hover:border-primary hover:text-primary">
              <Upload className="h-7 w-7" />
              Choose a video (max 80 MB)
            </button>
          )}
        </TabsContent>
      </Tabs>
      <Input className="mt-3" placeholder="Caption (optional)" maxLength={300} value={caption} onChange={(e) => setCaption(e.target.value)} />
      {failed.length > 0 && (
        <div className="mt-3 space-y-1 rounded-xl bg-destructive/10 p-3 text-sm">
          {failed.map((f) => (
            <div key={f.link}>
              <span className="break-all font-mono text-xs">{f.link}</span> — <span className="text-destructive">{f.error}</span>
            </div>
          ))}
        </div>
      )}
      <Button variant="brand" className="mt-4" disabled={!ready || busy} onClick={publish}>
        {busy ? <Loader2 className="animate-spin" /> : <Play />}
        {busy ? (tab === 'link' ? 'Copying videos… this can take a minute' : 'Uploading…') : tab === 'link' ? `Publish ${linkList.length || ''} reel${linkList.length === 1 ? '' : 's'}` : 'Publish reel'}
      </Button>
    </Card>
  );
}

function ReelCard({ r, onChange }) {
  const [editing, setEditing] = useState(false);
  const [caption, setCaption] = useState(r.caption);
  const act = async (fn, msg) => {
    try {
      await fn();
      if (msg) toast.success(msg);
      onChange();
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <Card className={cn('overflow-hidden', r.hidden && 'opacity-60')}>
      <div className="relative aspect-[9/16] bg-black">
        <video src={r.url} poster={r.thumb || undefined} muted loop playsInline preload="metadata" onMouseEnter={(e) => e.target.play().catch(() => {})} onMouseLeave={(e) => e.target.pause()} className="h-full w-full object-cover" />
        <div className="absolute left-2 top-2 flex gap-1">
          {r.official && (
            <Badge className="bg-violet-600">
              <BadgeCheck className="mr-1 h-3 w-3" /> Official
            </Badge>
          )}
          {r.hidden && <Badge variant="destructive">Hidden</Badge>}
        </div>
      </div>
      <div className="space-y-1.5 p-3">
        <div className="truncate text-sm font-semibold">{r.name || r.email}</div>
        {editing ? (
          <div className="flex gap-1">
            <Input value={caption} onChange={(e) => setCaption(e.target.value)} className="h-8 text-xs" autoFocus />
            <Button size="sm" onClick={() => act(() => adminApi('/reels/' + r.id, { method: 'PATCH', body: { caption } }), 'Caption saved').then(() => setEditing(false))}>
              Save
            </Button>
          </div>
        ) : (
          r.caption && <div className="line-clamp-2 text-xs text-muted-foreground">{r.caption}</div>
        )}
        <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
          <Eye className="h-3 w-3" /> {r.views} <Heart className="h-3 w-3" /> {r.likes} · {timeAgo(r.at)}
        </div>
        <div className="flex gap-1 pt-1">
          {r.official && (
            <Button size="icon-sm" variant="outline" onClick={() => setEditing((e) => !e)} aria-label="Edit caption">
              <Pencil />
            </Button>
          )}
          <Button size="sm" variant="outline" className="flex-1" onClick={() => act(() => adminApi('/content/reels/' + r.id, { method: 'PATCH', body: { hidden: !r.hidden } }))}>
            {r.hidden ? <Eye /> : <EyeOff />} {r.hidden ? 'Show' : 'Hide'}
          </Button>
          <Button size="icon-sm" variant="destructive" onClick={() => confirm('Delete this reel for everyone?') && act(() => adminApi('/content/reels/' + r.id, { method: 'DELETE' }), 'Reel deleted')} aria-label="Delete">
            <Trash2 />
          </Button>
        </div>
      </div>
    </Card>
  );
}

export default function Reels() {
  const [list, setList] = useState(null);
  const [filter, setFilter] = useState('all');
  const load = useCallback(() => adminApi('/content?kind=reels').then((r) => setList(r.items)), []);
  useAdminLive(load, ['reel', 'content']);
  const shown = (list || []).filter((r) => filter === 'all' || (filter === 'official' ? r.official : !r.official));
  return (
    <AdminPage title="Reels" subtitle="Post official reels and manage everything in the feed">
      <AddReels onAdded={load} />
      <div className="mb-4 flex gap-2">
        {[
          ['all', 'All'],
          ['official', 'Official'],
          ['users', 'From users'],
        ].map(([k, l]) => (
          <Button key={k} size="sm" variant={filter === k ? 'default' : 'outline'} onClick={() => setFilter(k)}>
            {l} {list && <span className="opacity-60">{k === 'all' ? list.length : list.filter((r) => (k === 'official' ? r.official : !r.official)).length}</span>}
          </Button>
        ))}
      </div>
      {!list ? (
        <Loader2 className="mx-auto h-6 w-6 animate-spin" />
      ) : shown.length === 0 ? (
        <p className="p-10 text-center text-sm text-muted-foreground">No reels here yet.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {shown.map((r) => (
            <ReelCard key={r.id} r={r} onChange={load} />
          ))}
        </div>
      )}
    </AdminPage>
  );
}
