import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { BadgeCheck, BarChart3, Clapperboard, FileSpreadsheet, Flag, Flame, Heart, Headphones, LayoutDashboard, Loader2, Lock, LogOut, Megaphone, Menu, MessagesSquare, ShieldAlert, Users } from 'lucide-react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { io } from 'socket.io-client';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { ADMIN_KEY, adminApi, SOCKET_URL } from '@/lib/api';
import { cn } from '@/lib/utils';
import Overview from './Overview';
import AdminUsers from './Users';
import { Reports, Verifications, Content } from './Moderation';
import Inbox from './Inbox';
import Reels from './Reels';
import { Matches, Conversations } from './Matches';
import ImportExport from './ImportExport';
import Broadcast from './Broadcast';
import Analytics from './Analytics';

const LiveCtx = createContext({ tick: 0, last: null });
/**
 * Calls `load` on mount and whenever `deps` change, and again whenever the server
 * reports a change of one of `kinds` (any change if `kinds` is omitted).
 */
export function useAdminLive(load, kinds, deps = []) {
  const { tick, last } = useContext(LiveCtx);
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    loadRef.current();
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!kinds || kinds.some((k) => last?.kind?.startsWith(k))) loadRef.current();
  }, [tick]); // eslint-disable-line react-hooks/exhaustive-deps
}

function Login({ onDone }) {
  const [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await adminApi('/login', { method: 'POST', body: { password: pw } });
      localStorage.setItem(ADMIN_KEY, r.token);
      onDone();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex min-h-full items-center justify-center bg-zinc-950 p-6">
      <form onSubmit={submit} className="w-full max-w-sm rounded-3xl bg-background p-8 shadow-card">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand">
            <Flame className="h-6 w-6 fill-white text-white" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold">Kindred Admin</h1>
            <p className="text-xs text-muted-foreground">Restricted area</p>
          </div>
        </div>
        <div className="relative">
          <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="password" autoFocus placeholder="Admin password" className="pl-10" value={pw} onChange={(e) => setPw(e.target.value)} />
        </div>
        <Button type="submit" className="mt-4 w-full" size="lg" disabled={busy || !pw}>
          {busy && <Loader2 className="animate-spin" />} Sign in
        </Button>
      </form>
    </div>
  );
}

const NAV = [
  ['Dashboard', '', LayoutDashboard],
  ['Analytics', 'analytics', BarChart3],
  ['Users', 'users', Users],
  ['Matches & likes', 'matches', Heart],
  ['Conversations', 'conversations', MessagesSquare],
  ['Reports', 'reports', Flag, 'openReports'],
  ['Verification', 'verification', BadgeCheck, 'pendingVerifications'],
  ['Reels', 'reels', Clapperboard],
  ['Stories & reel moderation', 'content', ShieldAlert],
  ['Support inbox', 'support', Headphones, 'openTickets'],
  ['Announcements', 'broadcast', Megaphone],
  ['Import / export', 'import-export', FileSpreadsheet],
];

function Sidebar({ counts, onLogout, onNavigate }) {
  return (
    <div className="flex h-full flex-col bg-zinc-950 p-3 text-zinc-300">
      <div className="mb-6 flex items-center gap-2.5 px-3 pt-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand">
          <Flame className="h-5 w-5 fill-white text-white" />
        </div>
        <div>
          <div className="font-extrabold text-white">Kindred</div>
          <div className="text-[11px] text-zinc-500">Admin console</div>
        </div>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto">
        {NAV.map(([label, to, Icon, countKey]) => (
          <NavLink
            key={to}
            to={'/admin/' + to}
            end={to === ''}
            onClick={onNavigate}
            className={({ isActive }) => cn('flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition hover:bg-zinc-800 hover:text-white', isActive && 'bg-zinc-800 text-white')}
          >
            <Icon className="h-4 w-4" />
            <span className="flex-1">{label}</span>
            {countKey && counts?.[countKey] > 0 && <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold text-white">{counts[countKey]}</span>}
          </NavLink>
        ))}
      </nav>
      <button onClick={onLogout} className="mt-2 flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium hover:bg-zinc-800 hover:text-white">
        <LogOut className="h-4 w-4" /> Sign out
      </button>
    </div>
  );
}

export function AdminPage({ title, subtitle, actions, children }) {
  return (
    <div className="mx-auto max-w-7xl p-4 md:p-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
          {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

export default function AdminApp() {
  const [authed, setAuthed] = useState(() => !!localStorage.getItem(ADMIN_KEY));
  const [live, setLive] = useState({ tick: 0, last: null });
  const [counts, setCounts] = useState(null);
  const [menu, setMenu] = useState(false);

  const logout = () => {
    adminApi('/logout', { method: 'POST' }).catch(() => {});
    localStorage.removeItem(ADMIN_KEY);
    setAuthed(false);
  };

  useEffect(() => {
    if (!authed) return;
    const loadCounts = () =>
      adminApi('/stats')
        .then(setCounts)
        .catch((err) => err.status === 401 && (localStorage.removeItem(ADMIN_KEY), setAuthed(false)));
    loadCounts();
    const s = io(SOCKET_URL, { auth: { adminToken: localStorage.getItem(ADMIN_KEY) } });
    s.on('admin:update', (ev) => {
      setLive((l) => ({ tick: l.tick + 1, last: ev }));
      if (['report', 'verification', 'ticket'].includes(ev.kind)) loadCounts();
      if (ev.kind === 'report') toast('New report received', { icon: '🚩' });
      if (ev.kind === 'ticket') toast('New support message', { icon: '💬' });
    });
    s.on('connect_error', (e) => e.message === 'admin auth failed' && (localStorage.removeItem(ADMIN_KEY), setAuthed(false)));
    return () => s.close();
  }, [authed]);

  if (!authed) return <Login onDone={() => setAuthed(true)} />;
  return (
    <LiveCtx.Provider value={live}>
      <div className="flex h-full bg-secondary/40">
        <aside className="hidden w-60 shrink-0 lg:block">
          <Sidebar counts={counts} onLogout={logout} />
        </aside>
        <Sheet open={menu} onOpenChange={setMenu}>
          <SheetContent side="left" className="w-64 p-0">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            <Sidebar counts={counts} onLogout={logout} onNavigate={() => setMenu(false)} />
          </SheetContent>
        </Sheet>
        <main className="min-w-0 flex-1 overflow-y-auto">
          <div className="sticky top-0 z-10 flex items-center gap-2 border-b bg-background/90 px-4 py-2 backdrop-blur lg:hidden">
            <Button variant="ghost" size="icon" onClick={() => setMenu(true)} aria-label="Menu">
              <Menu />
            </Button>
            <span className="font-bold">Kindred Admin</span>
          </div>
          <Routes>
            <Route index element={<Overview />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="matches" element={<Matches />} />
            <Route path="conversations" element={<Conversations />} />
            <Route path="reports" element={<Reports />} />
            <Route path="verification" element={<Verifications />} />
            <Route path="content" element={<Content />} />
            <Route path="support" element={<Inbox />} />
            <Route path="reels" element={<Reels />} />
            <Route path="broadcast" element={<Broadcast />} />
            <Route path="import-export" element={<ImportExport />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </main>
      </div>
    </LiveCtx.Provider>
  );
}
