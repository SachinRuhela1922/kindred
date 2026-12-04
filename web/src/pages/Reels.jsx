import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Clapperboard, Eye, Heart, Loader2, Play, Plus, Trash2, Upload, Volume2, VolumeX } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { VerifiedBadge } from '@/components/Badges';
import EmptyState from '@/components/EmptyState';
import UserAvatar from '@/components/UserAvatar';
import { api, uploadVideo } from '@/lib/api';
import { cn } from '@/lib/utils';

function Reel({ r, active, muted, setMuted, onLike, onDelete }) {
  const ref = useRef(null);
  const navigate = useNavigate();
  const [paused, setPaused] = useState(false);
  const [burst, setBurst] = useState(0);
  const viewed = useRef(false);

  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    if (active) {
      v.currentTime = 0;
      v.play().catch(() => setPaused(true));
      setPaused(false);
      if (!viewed.current) {
        viewed.current = true;
        api(`/reels/${r.id}/view`, { method: 'POST' }).catch(() => {});
      }
    } else v.pause();
  }, [active, r.id]);

  const toggle = () => {
    const v = ref.current;
    if (v.paused) {
      v.play();
      setPaused(false);
    } else {
      v.pause();
      setPaused(true);
    }
  };

  return (
    <section className="relative flex h-full w-full snap-start snap-always items-center justify-center bg-black">
      <video
        ref={ref}
        src={r.url}
        poster={r.thumb || undefined}
        loop
        playsInline
        muted={muted}
        preload={active ? 'auto' : 'metadata'}
        onClick={toggle}
        onDoubleClick={() => {
          if (!r.liked) onLike();
          setBurst((b) => b + 1);
        }}
        className="h-full w-full object-contain md:rounded-2xl"
      />
      <AnimatePresence>
        {paused && (
          <motion.div initial={{ scale: 1.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} className="pointer-events-none absolute">
            <Play className="h-20 w-20 fill-white/80 text-white/80" />
          </motion.div>
        )}
        {burst > 0 && (
          <motion.div key={burst} initial={{ scale: 0, opacity: 1 }} animate={{ scale: 1.3, opacity: 0 }} transition={{ duration: 0.8 }} className="pointer-events-none absolute">
            <Heart className="h-28 w-28 fill-primary text-primary" />
          </motion.div>
        )}
      </AnimatePresence>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent" />
      <div className="absolute bottom-0 left-0 right-16 p-4 pb-20 text-white md:pb-6">
        {r.author && (
          <button onClick={() => !r.mine && !r.official && navigate('/u/' + encodeURIComponent(r.author.email))} className="mb-2 flex items-center gap-2.5">
            <UserAvatar src={r.author.photo} name={r.author.name} size="sm" className="ring-2 ring-white" />
            <span className="font-bold">
              {r.author.name}
              {r.author.age != null && `, ${r.author.age}`}
            </span>
            {r.author.verified && <VerifiedBadge className="h-4 w-4" />}
            {!r.mine && !r.official && <span className="rounded-full border border-white/60 px-2.5 py-0.5 text-xs font-semibold">View profile</span>}
          </button>
        )}
        {r.caption && <p className="line-clamp-3 text-sm">{r.caption}</p>}
      </div>

      <div className="absolute bottom-20 right-3 flex flex-col items-center gap-5 text-white md:bottom-8">
        <button onClick={onLike} className="flex flex-col items-center gap-1" aria-label="Like">
          <motion.div whileTap={{ scale: 1.3 }}>
            <Heart className={cn('h-8 w-8 drop-shadow', r.liked && 'fill-primary text-primary')} />
          </motion.div>
          <span className="text-xs font-semibold">{r.likes}</span>
        </button>
        <div className="flex flex-col items-center gap-1">
          <Eye className="h-7 w-7 drop-shadow" />
          <span className="text-xs font-semibold">{r.views}</span>
        </div>
        <button onClick={() => setMuted(!muted)} aria-label={muted ? 'Unmute' : 'Mute'}>
          {muted ? <VolumeX className="h-7 w-7 drop-shadow" /> : <Volume2 className="h-7 w-7 drop-shadow" />}
        </button>
        {r.mine && (
          <button onClick={onDelete} aria-label="Delete reel">
            <Trash2 className="h-7 w-7 drop-shadow" />
          </button>
        )}
      </div>
    </section>
  );
}

function UploadReel({ open, onOpenChange, onPosted }) {
  const [file, setFile] = useState(null);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const post = async () => {
    if (file.size > 80 * 1024 * 1024) return toast.error('Video is too large (max 80 MB)');
    setBusy(true);
    try {
      const v = await uploadVideo(file);
      const r = await api('/reels', { method: 'POST', body: { video: { url: v.url, publicId: v.publicId }, thumb: v.thumb, caption } });
      toast.success('Reel posted 🎬');
      setFile(null);
      setCaption('');
      onOpenChange(false);
      onPosted(r.reel);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-w-sm">
        <DialogTitle>Post a reel</DialogTitle>
        <DialogDescription>Short videos help people get a feel for who you are. Up to 80 MB.</DialogDescription>
        {file ? (
          <video src={URL.createObjectURL(file)} autoPlay muted loop playsInline className="aspect-[9/16] w-full rounded-2xl bg-black object-contain" />
        ) : (
          <button onClick={() => input.current?.click()} className="flex aspect-[9/16] w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed bg-brand-soft text-primary transition hover:border-primary">
            <Upload className="h-10 w-10" />
            <span className="font-semibold">Choose a video</span>
          </button>
        )}
        <Input placeholder="Write a caption…" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={300} />
        <Button variant="brand" disabled={!file || busy} onClick={post}>
          {busy ? (
            <>
              <Loader2 className="animate-spin" /> Uploading…
            </>
          ) : (
            'Post reel'
          )}
        </Button>
        <input ref={input} type="file" accept="video/*" hidden onChange={(e) => (setFile(e.target.files[0] || null), (e.target.value = ''))} />
      </DialogContent>
    </Dialog>
  );
}

export default function Reels() {
  const [reels, setReels] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(true);
  const [mine, setMine] = useState(false);
  const [uploading, setUploading] = useState(false);
  const scroller = useRef(null);
  const loadingMore = useRef(false);
  const seed = useRef('');
  const nextSkip = useRef(0);

  // The feed comes shuffled (a new random order each visit), 10 at a time; "My reels" stays newest first
  const page = (more) =>
    mine
      ? `/reels?mine=true${more ? `&before=${encodeURIComponent(reels.at(-1).createdAt)}` : ''}`
      : `/reels?seed=${seed.current}&skip=${nextSkip.current}&limit=10`;

  const load = useCallback(async () => {
    setReels(null);
    setActive(0);
    seed.current = Math.random().toString(36).slice(2, 10);
    nextSkip.current = 0;
    const r = await api(
      mine ? '/reels?mine=true' : `/reels?seed=${seed.current}&skip=0&limit=10`
    ).catch(() => ({ reels: [], hasMore: false }));
    if (r.next != null) nextSkip.current = r.next;
    setReels(r.reels);
    setHasMore(r.hasMore);
  }, [mine]);
  useEffect(() => {
    load();
  }, [load]);

  const onScroll = async () => {
    const el = scroller.current;
    const i = Math.round(el.scrollTop / el.clientHeight);
    if (i !== active) setActive(i);
    if (hasMore && !loadingMore.current && i >= reels.length - 4) {
      loadingMore.current = true;
      const r = await api(page(true)).catch(() => null);
      if (r) {
        if (r.next != null) nextSkip.current = r.next;
        setReels((list) => [...list, ...r.reels.filter((x) => !list.some((y) => y.id === x.id))]);
        setHasMore(r.hasMore);
      }
      loadingMore.current = false;
    }
  };

  const like = async (r) => {
    setReels((list) => list.map((x) => (x.id === r.id ? { ...x, liked: !x.liked, likes: x.likes + (x.liked ? -1 : 1) } : x)));
    const res = await api(`/reels/${r.id}/like`, { method: 'POST' }).catch(() => null);
    if (res) setReels((list) => list.map((x) => (x.id === r.id ? { ...x, liked: res.liked, likes: res.likes } : x)));
  };
  const remove = async (r) => {
    await api('/reels/' + r.id, { method: 'DELETE' });
    setReels((list) => list.filter((x) => x.id !== r.id));
    toast('Reel deleted');
  };

  return (
    <div className="relative h-[calc(100dvh-4rem)] bg-black md:h-full md:py-4">
      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between bg-gradient-to-b from-black/60 to-transparent p-4 text-white md:px-8">
        <div className="flex gap-4 text-lg font-bold">
          <button className={cn(mine && 'text-white/50')} onClick={() => setMine(false)}>
            For you
          </button>
          <button className={cn(!mine && 'text-white/50')} onClick={() => setMine(true)}>
            My reels
          </button>
        </div>
        <Button size="sm" variant="brand" onClick={() => setUploading(true)}>
          <Plus /> Post
        </Button>
      </div>
      {reels === null ? (
        <div className="flex h-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-white/70" />
        </div>
      ) : reels.length === 0 ? (
        <div className="flex h-full items-center justify-center bg-background">
          <EmptyState icon={Clapperboard} title={mine ? "You haven't posted a reel yet" : 'No reels yet'} text="Share a short video to show off your vibe." action={<Button variant="brand" onClick={() => setUploading(true)}><Plus /> Post a reel</Button>} />
        </div>
      ) : (
        <div ref={scroller} onScroll={onScroll} className="scrollbar-none mx-auto h-full max-w-md snap-y snap-mandatory overflow-y-scroll">
          {reels.map((r, i) => (
            <div key={r.id} className="h-full">
              <Reel r={r} active={i === active} muted={muted} setMuted={setMuted} onLike={() => like(r)} onDelete={() => remove(r)} />
            </div>
          ))}
        </div>
      )}
      <UploadReel open={uploading} onOpenChange={setUploading} onPosted={(r) => (mine ? setReels((l) => [r, ...(l || [])]) : setMine(true))} />
    </div>
  );
}
