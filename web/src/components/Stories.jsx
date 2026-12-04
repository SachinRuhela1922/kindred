import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, ImagePlus, Loader2, Plus, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { api, uploadImage, uploadVideo } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { useSession } from '@/lib/session';
import UserAvatar from './UserAvatar';

const IMAGE_MS = 5000;

/** Horizontal row of story circles (me first). */
export function StoriesBar() {
  const { profile, socket } = useSession();
  const [groups, setGroups] = useState([]);
  const [viewing, setViewing] = useState(null); // index into groups
  const [composing, setComposing] = useState(false);

  const load = useCallback(() => api('/stories').then((r) => setGroups(r.groups)).catch(() => {}), []);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (!socket) return;
    socket.on('story:new', load);
    return () => socket.off('story:new', load);
  }, [socket, load]);

  const mine = groups.find((g) => g.mine);
  const others = groups.filter((g) => !g.mine);

  return (
    <>
      <div className="scrollbar-none flex gap-4 overflow-x-auto px-4 py-3">
        <div className="flex w-16 shrink-0 flex-col items-center gap-1.5">
          <button className="relative" onClick={() => (mine ? setViewing(groups.indexOf(mine)) : setComposing(true))}>
            <UserAvatar src={profile?.photos?.[0]?.url} name={profile?.name} size="lg" ring={!!mine} seen={mine?.allSeen} />
            <span
              role="button"
              onClick={(e) => {
                e.stopPropagation();
                setComposing(true);
              }}
              className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-background bg-primary text-white"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={3} />
            </span>
          </button>
          <span className="w-full truncate text-center text-xs font-medium">Your story</span>
        </div>
        {others.map((g) => (
          <button key={g.user.email} className="flex w-16 shrink-0 flex-col items-center gap-1.5" onClick={() => setViewing(groups.indexOf(g))}>
            <UserAvatar src={g.user.photo} name={g.user.name} size="lg" ring seen={g.allSeen} />
            <span className="w-full truncate text-center text-xs font-medium">{g.user.name}</span>
          </button>
        ))}
      </div>
      <StoryViewer groups={groups} start={viewing} onClose={() => (setViewing(null), load())} onDeleted={load} />
      <StoryComposer open={composing} onOpenChange={setComposing} onPosted={load} />
    </>
  );
}

export function StoryViewer({ groups, start, onClose, onDeleted }) {
  const [g, setG] = useState(start);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [viewers, setViewers] = useState(null);
  const videoRef = useRef(null);
  useEffect(() => {
    setG(start);
    if (start != null) setI(Math.max(0, groups[start]?.stories.findIndex((s) => !s.seen)));
  }, [start]); // eslint-disable-line react-hooks/exhaustive-deps

  const group = g != null ? groups[g] : null;
  const story = group?.stories[i];

  const next = useCallback(() => {
    if (!group) return;
    if (i < group.stories.length - 1) setI(i + 1);
    else if (g < groups.length - 1) {
      setG(g + 1);
      setI(0);
    } else onClose();
  }, [group, i, g, groups.length, onClose]);
  const prev = () => {
    if (i > 0) setI(i - 1);
    else if (g > 0) {
      setG(g - 1);
      setI(0);
    }
  };

  useEffect(() => {
    if (!story) return;
    setProgress(0);
    setViewers(null);
    if (!group.mine && !story.seen) api(`/stories/${story.id}/view`, { method: 'POST' }).catch(() => {});
  }, [story?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Image timer (videos advance when they end)
  useEffect(() => {
    if (!story || story.kind === 'video' || paused) return;
    const t0 = Date.now() - (progress / 100) * IMAGE_MS;
    const t = setInterval(() => {
      const p = ((Date.now() - t0) / IMAGE_MS) * 100;
      if (p >= 100) {
        clearInterval(t);
        next();
      } else setProgress(p);
    }, 50);
    return () => clearInterval(t);
  }, [story?.id, paused, next]); // eslint-disable-line react-hooks/exhaustive-deps

  const remove = async () => {
    await api('/stories/' + story.id, { method: 'DELETE' });
    toast('Story deleted');
    onDeleted?.();
    onClose();
  };
  const showViewers = async () => {
    setPaused(true);
    const r = await api(`/stories/${story.id}/viewers`);
    setViewers(r.viewers);
  };

  return (
    <AnimatePresence>
      {story && (
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} className="fixed inset-0 z-[55] flex items-center justify-center bg-black">
          <div className="relative h-full w-full max-w-md overflow-hidden md:h-[92vh] md:rounded-3xl" onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)}>
            {story.kind === 'video' ? (
              <video
                ref={videoRef}
                key={story.id}
                src={story.url}
                autoPlay
                playsInline
                className="h-full w-full object-contain"
                onTimeUpdate={(e) => setProgress((e.target.currentTime / (e.target.duration || 1)) * 100)}
                onEnded={next}
              />
            ) : (
              <img key={story.id} src={story.url} alt="" className="h-full w-full object-contain" />
            )}
            <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/70 to-transparent p-3 pb-10">
              <div className="mb-3 flex gap-1">
                {group.stories.map((s, j) => (
                  <div key={s.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/35">
                    <div className="h-full bg-white" style={{ width: j < i ? '100%' : j === i ? `${progress}%` : '0%' }} />
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2.5 text-white">
                <UserAvatar src={group.user.photo} name={group.user.name} size="sm" />
                <span className="font-semibold">{group.mine ? 'Your story' : group.user.name}</span>
                <span className="text-sm text-white/70">{timeAgo(story.createdAt)}</span>
                <button className="ml-auto rounded-full p-1.5 hover:bg-white/10" onClick={onClose} aria-label="Close">
                  <X className="h-6 w-6" />
                </button>
              </div>
            </div>
            <button className="absolute bottom-20 left-0 top-20 w-1/3" onClick={prev} aria-label="Previous" />
            <button className="absolute bottom-20 right-0 top-20 w-2/3" onClick={next} aria-label="Next" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-5 pt-12 text-white">
              {story.caption && <p className="mb-3 text-center text-lg font-medium">{story.caption}</p>}
              {group.mine && (
                <div className="flex items-center justify-between">
                  <button onClick={showViewers} className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-sm backdrop-blur">
                    <Eye className="h-4 w-4" /> {story.viewCount || 0} views
                  </button>
                  <button onClick={remove} className="rounded-full bg-white/15 p-2 backdrop-blur" aria-label="Delete story">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
            {viewers && (
              <div className="absolute inset-x-0 bottom-0 max-h-[50%] overflow-y-auto rounded-t-3xl bg-background p-5" onPointerDown={(e) => e.stopPropagation()}>
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-bold">Viewed by</h3>
                  <Button size="sm" variant="ghost" onClick={() => (setViewers(null), setPaused(false))}>
                    Close
                  </Button>
                </div>
                {viewers.length ? (
                  viewers.map((v) => (
                    <div key={v.email} className="flex items-center gap-3 py-2">
                      <UserAvatar src={v.photo} name={v.name} size="sm" />
                      <span className="font-medium">{v.name}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-muted-foreground">No views yet.</p>
                )}
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function StoryComposer({ open, onOpenChange, onPosted }) {
  const [file, setFile] = useState(null);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const preview = file ? URL.createObjectURL(file) : null;
  const isVideo = file?.type.startsWith('video/');

  const post = async () => {
    setBusy(true);
    try {
      const media = isVideo ? await uploadVideo(file) : await uploadImage(file);
      await api('/stories', { method: 'POST', body: { kind: isVideo ? 'video' : 'image', media, caption } });
      toast.success('Story posted', { description: 'Your matches can see it for 24 hours.' });
      setFile(null);
      setCaption('');
      onOpenChange(false);
      onPosted?.();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogTitle>New story</DialogTitle>
        {file ? (
          <div className="relative aspect-[9/16] overflow-hidden rounded-2xl bg-black">
            {isVideo ? <video src={preview} autoPlay muted loop playsInline className="h-full w-full object-contain" /> : <img src={preview} alt="" className="h-full w-full object-contain" />}
            <button onClick={() => setFile(null)} className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-white" aria-label="Remove">
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <button onClick={() => input.current?.click()} className="flex aspect-[9/16] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed bg-brand-soft text-primary transition hover:border-primary">
            <ImagePlus className="h-10 w-10" />
            <span className="font-semibold">Choose a photo or video</span>
            <span className="text-xs text-muted-foreground">Visible to your matches for 24 hours</span>
          </button>
        )}
        <Input placeholder="Add a caption…" value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={200} />
        <Button variant="brand" disabled={!file || busy} onClick={post}>
          {busy && <Loader2 className="animate-spin" />} Share story
        </Button>
        <input ref={input} type="file" accept="image/*,video/*" hidden onChange={(e) => (setFile(e.target.files[0] || null), (e.target.value = ''))} />
      </DialogContent>
    </Dialog>
  );
}
