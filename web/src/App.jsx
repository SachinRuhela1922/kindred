import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { Flame, ShieldOff } from 'lucide-react';
import { Toaster } from '@/components/ui/sonner';
import { Button } from '@/components/ui/button';
import { SessionProvider, useSession } from '@/lib/session';
import { CallProvider } from '@/lib/calls';
import AppShell from '@/components/AppShell';
import Login from '@/pages/Login';
import Onboarding from '@/pages/Onboarding';
import Discover from '@/pages/Discover';

const Likes = lazy(() => import('@/pages/Likes'));
const Chats = lazy(() => import('@/pages/Chats'));
const ChatThread = lazy(() => import('@/pages/ChatThread'));
const Reels = lazy(() => import('@/pages/Reels'));
const ProfileView = lazy(() => import('@/pages/ProfileView'));
const Me = lazy(() => import('@/pages/Me'));
const EditProfile = lazy(() => import('@/pages/EditProfile'));
const Settings = lazy(() => import('@/pages/Settings'));
const Insights = lazy(() => import('@/pages/Insights'));
const Verification = lazy(() => import('@/pages/Verification'));
const Safety = lazy(() => import('@/pages/Safety'));
const Help = lazy(() => import('@/pages/Help'));
const Notifications = lazy(() => import('@/pages/Notifications'));
const Search = lazy(() => import('@/pages/Search'));
const Favorites = lazy(() => import('@/pages/Favorites'));
const AdminApp = lazy(() => import('@/pages/admin/AdminApp'));

export function Splash() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 bg-brand-soft">
      <div className="flex h-16 w-16 animate-pulse items-center justify-center rounded-2xl bg-brand shadow-glow">
        <Flame className="h-9 w-9 fill-white text-white" />
      </div>
    </div>
  );
}

function Blocked() {
  const { blocked, logout } = useSession();
  return (
    <div className="flex h-full items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-50">
          <ShieldOff className="h-8 w-8 text-destructive" />
        </div>
        <h2 className="text-xl font-bold">{blocked === 'deleted' ? 'Account deleted' : 'Account suspended'}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {blocked === 'deleted' ? 'This account no longer exists.' : 'Your account was suspended for breaking our community guidelines. Contact support if you think this is a mistake.'}
        </p>
        <Button className="mt-6" onClick={logout}>
          Log out
        </Button>
      </div>
    </div>
  );
}

function Gate({ need }) {
  const { email, profile, loading, blocked } = useSession();
  if (!email) return <Navigate to="/" replace />;
  if (loading) return <Splash />;
  if (blocked) return <Blocked />;
  if (need === 'profile' && !profile) return <Navigate to="/welcome" replace />;
  if (need === 'setup' && profile) return <Navigate to="/discover" replace />;
  return <Outlet />;
}

function LoginGate() {
  const { email } = useSession();
  return email ? <Navigate to="/discover" replace /> : <Login />;
}

function UserApp() {
  return (
    <SessionProvider>
      <CallProvider>
        <Suspense fallback={<Splash />}>
          <Routes>
            <Route path="/" element={<LoginGate />} />
            <Route element={<Gate need="setup" />}>
              <Route path="/welcome" element={<Onboarding />} />
            </Route>
            <Route element={<Gate need="profile" />}>
              <Route element={<AppShell />}>
                <Route path="/discover" element={<Discover />} />
                <Route path="/reels" element={<Reels />} />
                <Route path="/likes" element={<Likes />} />
                <Route path="/chats" element={<Chats />} />
                <Route path="/chats/:email" element={<ChatThread />} />
                <Route path="/u/:email" element={<ProfileView />} />
                <Route path="/me" element={<Me />} />
                <Route path="/me/edit" element={<EditProfile />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/insights" element={<Insights />} />
                <Route path="/verify" element={<Verification />} />
                <Route path="/safety" element={<Safety />} />
                <Route path="/help" element={<Help />} />
                <Route path="/notifications" element={<Notifications />} />
                <Route path="/search" element={<Search />} />
                <Route path="/favorites" element={<Favorites />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </CallProvider>
    </SessionProvider>
  );
}

export default function App() {
  return (
    <>
      <Routes>
        <Route
          path="/admin/*"
          element={
            <Suspense fallback={<Splash />}>
              <AdminApp />
            </Suspense>
          }
        />
        <Route path="*" element={<UserApp />} />
      </Routes>
      <Toaster />
    </>
  );
}
