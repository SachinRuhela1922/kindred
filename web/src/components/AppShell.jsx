import { Bell, Clapperboard, Flame, Heart, LogOut, MessageCircle, Search, Settings, User } from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/utils';
import UserAvatar from './UserAvatar';
import CallScreen from './CallScreen';
import { Button } from './ui/button';

export function Logo({ className }) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand shadow-glow">
        <Flame className="h-5 w-5 fill-white text-white" />
      </div>
      <span className="text-xl font-extrabold tracking-tight">kindred</span>
    </div>
  );
}

function Count({ n }) {
  if (!n) return null;
  return <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-bold text-white">{n > 99 ? '99+' : n}</span>;
}

export default function AppShell() {
  const { profile, unreadTotal, likesCount, notifUnread, logout } = useSession();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const nav = [
    { to: '/discover', label: 'Discover', icon: Flame },
    { to: '/reels', label: 'Reels', icon: Clapperboard },
    { to: '/likes', label: 'Likes', icon: Heart, count: likesCount },
    { to: '/chats', label: 'Chats', icon: MessageCircle, count: unreadTotal },
    { to: '/me', label: 'Profile', icon: User },
  ];
  const fullBleed = /^\/(chats\/.+|reels)/.test(pathname);

  return (
    <div className="flex h-full bg-secondary/40">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r bg-background px-3 py-5 md:flex">
        <Logo className="mb-8 px-3" />
        <nav className="flex flex-1 flex-col gap-1">
          {[...nav, { to: '/search', label: 'Search', icon: Search }, { to: '/notifications', label: 'Notifications', icon: Bell, count: notifUnread }, { to: '/settings', label: 'Settings', icon: Settings }].map(
            ({ to, label, icon: Icon, count }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  cn('group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground', isActive && 'bg-accent text-primary')
                }
              >
                <Icon className="h-5 w-5" />
                <span className="flex-1">{label}</span>
                <Count n={count} />
              </NavLink>
            )
          )}
        </nav>
        <div className="flex items-center gap-3 rounded-2xl border p-2.5">
          <UserAvatar src={profile?.photos?.[0]?.url} name={profile?.name} size="sm" />
          <button className="min-w-0 flex-1 text-left" onClick={() => navigate('/me')}>
            <div className="flex items-center gap-1.5 truncate text-sm font-semibold">
              {profile?.name}
            </div>
            <div className="truncate text-xs text-muted-foreground">View profile</div>
          </button>
          <Button variant="ghost" size="icon-sm" onClick={logout} aria-label="Log out">
            <LogOut />
          </Button>
        </div>
      </aside>

      <main className={cn('relative flex min-w-0 flex-1 flex-col', !fullBleed && 'pb-16 md:pb-0')}>
        <div className={cn('mx-auto flex h-full w-full flex-col overflow-y-auto bg-background', !fullBleed && 'md:max-w-3xl md:border-x')}>
          <Outlet />
        </div>
      </main>

      {/* Mobile bottom nav */}
      {!/^\/chats\/.+/.test(pathname) && (
        <nav className="glass safe-bottom fixed inset-x-0 bottom-0 z-30 flex border-t md:hidden">
          {nav.map(({ to, label, icon: Icon, count }) => (
            <NavLink key={to} to={to} className={({ isActive }) => cn('relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-semibold text-muted-foreground', isActive && 'text-primary')}>
              {({ isActive }) => (
                <>
                  <Icon className={cn('h-6 w-6 transition-transform', isActive && 'scale-110')} fill={isActive && to !== '/reels' && to !== '/me' ? 'currentColor' : 'none'} strokeWidth={isActive ? 2.25 : 1.9} />
                  {label}
                  {count > 0 && <span className="absolute right-[calc(50%-20px)] top-1 h-2.5 w-2.5 rounded-full border-2 border-background bg-primary" />}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      )}
      <CallScreen />
    </div>
  );
}
