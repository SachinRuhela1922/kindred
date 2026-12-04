import { useEffect, useState } from 'react';
import { Bookmark } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Skeleton } from '@/components/ui/skeleton';
import EmptyState from '@/components/EmptyState';
import PageHeader from '@/components/PageHeader';
import { ProfileTile } from './Search';
import { api } from '@/lib/api';

export default function Favorites() {
  const navigate = useNavigate();
  const [list, setList] = useState(null);
  useEffect(() => {
    api('/favorites').then((r) => setList(r.profiles));
  }, []);
  return (
    <div>
      <PageHeader back title="Favorites" subtitle="Profiles you saved for later" />
      <div className="p-4">
        {!list ? (
          <div className="grid grid-cols-2 gap-3">
            <Skeleton className="aspect-[3/4]" />
            <Skeleton className="aspect-[3/4]" />
          </div>
        ) : list.length === 0 ? (
          <EmptyState icon={Bookmark} title="No favorites yet" text="Tap the bookmark on any profile to save it here. Favorites also show you their stories." />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {list.map((p) => (
              <ProfileTile key={p.email} p={p} onClick={() => navigate('/u/' + encodeURIComponent(p.email))} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
