import { useEffect, useState } from 'react';
import { Bookmark, Flag, Heart, MessageCircle, MoreHorizontal, ShieldBan, Star, X } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import PageHeader from '@/components/PageHeader';
import ProfileDetails, { PhotoCarousel } from '@/components/ProfileDetails';
import { BlockDialog, MatchDialog, ReportDialog } from '@/components/SafetyDialogs';
import { api, normEmail } from '@/lib/api';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/utils';

export default function ProfileView() {
  const { email: param } = useParams();
  const other = normEmail(param);
  const navigate = useNavigate();
  const { email: me } = useSession();
  const [data, setData] = useState(null);
  const [reels, setReels] = useState([]);
  const [dialog, setDialog] = useState(null);
  const [match, setMatch] = useState(null);

  useEffect(() => {
    if (other === me) return navigate('/me', { replace: true });
    api('/profiles/' + encodeURIComponent(other))
      .then(setData)
      .catch((err) => {
        toast.error(err.message);
        navigate(-1);
      });
    api('/reels?user=' + encodeURIComponent(other)).then((r) => setReels(r.reels)).catch(() => {});
  }, [other, me, navigate]);

  const swipe = async (action) => {
    try {
      const r = await api('/swipe', { method: 'POST', body: { to: other, action } });
      setData((d) => ({ ...d, relation: { ...d.relation, status: r.matched ? 'matched' : action === 'pass' ? 'passed' : 'liked', youSuperLiked: action === 'super' || d.relation.youSuperLiked } }));
      if (r.matched) setMatch(data.profile);
      else if (action !== 'pass') toast.success(action === 'super' ? `You Super Liked ${data.profile.name} ⭐` : `You liked ${data.profile.name}`);
    } catch (err) {
      toast.error(err.message);
    }
  };
  const toggleFav = async () => {
    const fav = data.relation.favorite;
    await api(fav ? '/favorites/' + encodeURIComponent(other) : '/favorites', fav ? { method: 'DELETE' } : { method: 'POST', body: { email: other } });
    setData((d) => ({ ...d, relation: { ...d.relation, favorite: !fav } }));
    toast(fav ? 'Removed from favorites' : 'Saved to favorites');
  };

  if (!data)
    return (
      <div className="space-y-4 p-4">
        <Skeleton className="aspect-[3/4] w-full rounded-3xl" />
        <Skeleton className="h-8 w-1/2" />
      </div>
    );
  const p = data.profile;
  const rel = data.relation;

  return (
    <div className="pb-28">
      <PageHeader
        back
        title={p.name}
        actions={
          <>
            <Button variant="ghost" size="icon" onClick={toggleFav} aria-label="Favorite">
              <Bookmark className={cn('!size-5', rel.favorite && 'fill-primary text-primary')} />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="More">
                  <MoreHorizontal className="!size-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setDialog('block')} className="text-destructive focus:text-destructive">
                  <ShieldBan /> Block {p.name}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setDialog('report')} className="text-destructive focus:text-destructive">
                  <Flag /> Report {p.name}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />
      <div className="grid gap-6 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:p-6">
        <div className="md:sticky md:top-20 md:self-start">
          <PhotoCarousel photos={p.photos} className="shadow-card" />
        </div>
        <div className="space-y-6">
          {rel.superLikedYou && (
            <div className="flex items-center gap-2 rounded-2xl bg-sky-50 px-4 py-3 text-sm font-semibold text-sky-700">
              <Star className="h-4 w-4 fill-sky-500 text-sky-500" /> {p.name} Super Liked you!
            </div>
          )}
          <ProfileDetails p={p} />
          {reels.length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Reels</h3>
              <div className="grid grid-cols-3 gap-2">
                {reels.slice(0, 6).map((r) => (
                  <video key={r.id} src={r.url} poster={r.thumb || undefined} muted playsInline loop onMouseEnter={(e) => e.target.play()} onMouseLeave={(e) => e.target.pause()} className="aspect-[9/16] w-full rounded-xl bg-black object-cover" />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-16 z-20 flex justify-center md:bottom-6 md:left-64">
        <div className="glass flex items-center gap-3 rounded-full border p-2 shadow-card">
          {rel.status === 'matched' ? (
            <Button variant="brand" size="lg" onClick={() => navigate('/chats/' + encodeURIComponent(other))}>
              <MessageCircle /> Send a message
            </Button>
          ) : rel.status === 'liked' ? (
            <div className="flex items-center gap-2 px-4 py-2 text-sm font-semibold text-primary">
              <Heart className="h-5 w-5 fill-primary" /> You {rel.youSuperLiked ? 'Super Liked' : 'liked'} {p.name}
            </div>
          ) : (
            <>
              <button onClick={() => swipe('pass')} className="flex h-14 w-14 items-center justify-center rounded-full border bg-background text-rose-500 transition hover:scale-110" aria-label="Pass">
                <X className="h-7 w-7" strokeWidth={3} />
              </button>
              <button onClick={() => swipe('super')} className="flex h-12 w-12 items-center justify-center rounded-full border bg-background text-sky-500 transition hover:scale-110" aria-label="Super Like">
                <Star className="h-5 w-5 fill-sky-500" />
              </button>
              <button onClick={() => swipe('like')} className="flex h-14 w-14 items-center justify-center rounded-full bg-brand text-white shadow-glow transition hover:scale-110" aria-label="Like">
                <Heart className="h-7 w-7 fill-white" />
              </button>
            </>
          )}
        </div>
      </div>

      <ReportDialog person={p} open={dialog === 'report'} onOpenChange={(o) => !o && setDialog(null)} onDone={(b) => b && navigate(-1)} />
      <BlockDialog person={p} open={dialog === 'block'} onOpenChange={(o) => !o && setDialog(null)} onDone={() => navigate(-1)} />
      <MatchDialog person={match} onClose={() => setMatch(null)} />
    </div>
  );
}
