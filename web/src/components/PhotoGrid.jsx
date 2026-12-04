import { useRef, useState } from 'react';
import { ImagePlus, Loader2, Star, X } from 'lucide-react';
import { toast } from 'sonner';
import { api, uploadImage } from '@/lib/api';
import { cn } from '@/lib/utils';

const MAX = 6;

/** 6-slot photo grid. First photo is the main one; tap a photo to make it main. */
export default function PhotoGrid({ photos, onChange }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(0);

  const add = async (files) => {
    const list = [...files].slice(0, MAX - photos.length);
    if (!list.length) return;
    setBusy(list.length);
    let next = [...photos];
    for (const f of list) {
      if (f.size > 15 * 1024 * 1024) {
        toast.error(`${f.name} is larger than 15 MB`);
        setBusy((b) => b - 1);
        continue;
      }
      try {
        const up = await uploadImage(f);
        next = [...next, up];
        onChange(next);
      } catch (err) {
        toast.error(err.message);
      } finally {
        setBusy((b) => b - 1);
      }
    }
  };

  const remove = (i) => {
    const ph = photos[i];
    onChange(photos.filter((_, j) => j !== i));
    api('/upload', { method: 'DELETE', body: { publicId: ph.publicId } }).catch(() => {});
  };
  const makeMain = (i) => onChange([photos[i], ...photos.filter((_, j) => j !== i)]);

  return (
    <div>
      <div className="grid grid-cols-3 gap-2.5">
        {Array.from({ length: MAX }).map((_, i) => {
          const ph = photos[i];
          if (ph)
            return (
              <div key={ph.url} className={cn('group relative aspect-[3/4] overflow-hidden rounded-2xl bg-muted', i === 0 && 'ring-2 ring-primary ring-offset-2')}>
                <img src={ph.url} alt="" className="h-full w-full object-cover" onClick={() => makeMain(i)} />
                {i === 0 && <span className="absolute left-1.5 top-1.5 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-white">MAIN</span>}
                {i !== 0 && (
                  <button type="button" onClick={() => makeMain(i)} className="absolute left-1.5 top-1.5 rounded-full bg-black/50 p-1 text-white opacity-0 transition group-hover:opacity-100" aria-label="Make main photo">
                    <Star className="h-3.5 w-3.5" />
                  </button>
                )}
                <button type="button" onClick={() => remove(i)} className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1 text-white transition hover:bg-black" aria-label="Remove photo">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          const loading = i < photos.length + busy;
          return (
            <button
              type="button"
              key={i}
              disabled={loading}
              onClick={() => input.current?.click()}
              className="flex aspect-[3/4] items-center justify-center rounded-2xl border-2 border-dashed border-input bg-secondary/50 text-muted-foreground transition hover:border-primary hover:bg-accent hover:text-primary"
            >
              {loading ? <Loader2 className="h-6 w-6 animate-spin" /> : <ImagePlus className="h-6 w-6" />}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-muted-foreground">Add up to 6 photos. Tap a photo to make it your main one.</p>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          add(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
