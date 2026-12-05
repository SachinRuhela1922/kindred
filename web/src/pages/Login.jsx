import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, EyeOff, Heart, Loader2, Lock, Mail, MessageCircle, ShieldCheck, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from '@/components/AppShell';
import { authApi, EMAIL_RE, normEmail } from '@/lib/api';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/utils';

function PasswordInput(props) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <Input type={show ? 'text' : 'password'} className="pl-10 pr-11" {...props} />
      <button type="button" onClick={() => setShow(!show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-label={show ? 'Hide password' : 'Show password'}>
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

const HERO = [
  'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400&q=70',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&q=70',
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&q=70',
  'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=400&q=70',
];

export default function Login() {
  const { login } = useSession();
  const [mode, setMode] = useState('login'); // login | signup
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const e = normEmail(email);
  const pwOk = password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);

  const submit = async (ev) => {
    ev?.preventDefault();
    setBusy(true);
    try {
      const r = await authApi(mode === 'login' ? '/login' : '/signup', { email: e, password });
      if (mode === 'signup') toast.success('Welcome to Kindred!');
      login(r.token, r.email);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const titles = {
    login: ['Welcome back', 'Log in to keep the sparks flying.'],
    signup: ['Create your account', 'It takes less than a minute.'],
  };

  return (
    <div className="flex min-h-full">
      {/* Brand side */}
      <div className="relative hidden flex-1 overflow-hidden bg-brand lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Logo className="text-white [&>div]:bg-white/20 [&>div]:shadow-none" />
        <div className="relative z-10 max-w-md text-white">
          <h1 className="text-5xl font-black leading-[1.05] tracking-tight">Meet people who actually get you.</h1>
          <p className="mt-4 text-lg text-white/85">Swipe, match, chat, and call — with verified profiles and safety built in.</p>
          <div className="mt-8 flex gap-6 text-sm font-medium text-white/90">
            <span className="flex items-center gap-2"><Heart className="h-4 w-4" /> Smart matching</span>
            <span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4" /> Verified profiles</span>
            <span className="flex items-center gap-2"><MessageCircle className="h-4 w-4" /> Video calls</span>
          </div>
        </div>
        <div className="pointer-events-none absolute -right-16 top-1/2 grid -translate-y-1/2 rotate-6 grid-cols-2 gap-4 opacity-90">
          {HERO.map((src, i) => (
            <motion.img key={src} src={src} alt="" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.1 }} className={cn('h-60 w-44 rounded-3xl object-cover shadow-card', i % 2 && 'mt-12')} />
          ))}
        </div>
        <p className="relative z-10 text-xs text-white/70">© Kindred. Be kind, be real.</p>
      </div>

      {/* Form side */}
      <div className="flex flex-1 items-center justify-center bg-brand-soft p-6 lg:bg-background">
        <div className="w-full max-w-sm">
          <Logo className="mb-10 justify-center lg:hidden" />
          <AnimatePresence mode="wait">
            <motion.div key={mode} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.2 }}>
              <h2 className="text-3xl font-extrabold tracking-tight">{titles[mode][0]}</h2>
              <p className="mb-7 mt-1.5 text-sm text-muted-foreground">{titles[mode][1]}</p>

              <div className="mb-6 grid grid-cols-2 rounded-full bg-secondary p-1">
                  {['login', 'signup'].map((m) => (
                    <button key={m} onClick={() => setMode(m)} className={cn('rounded-full py-2 text-sm font-semibold transition', mode === m ? 'bg-background shadow-sm' : 'text-muted-foreground')}>
                      {m === 'login' ? 'Log in' : 'Sign up'}
                    </button>
                  ))}
                </div>

                <form onSubmit={submit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="email">Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" className="pl-10" value={email} onChange={(ev) => setEmail(ev.target.value)} autoFocus />
                    </div>
                  </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="pw">Password</Label>
                      <PasswordInput id="pw" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'} value={password} onChange={(ev) => setPassword(ev.target.value)} />
                      {mode === 'signup' && password && !pwOk && <p className="text-xs text-muted-foreground">Use 8+ characters with letters and numbers.</p>}
                    </div>
                  <Button type="submit" variant="brand" size="lg" className="w-full" disabled={busy || !EMAIL_RE.test(e) || (mode === 'signup' && !pwOk) || (mode === 'login' && !password)}>
                    {busy && <Loader2 className="animate-spin" />}
                    {mode === 'login' ? 'Log in' : 'Create account'}
                  </Button>
                </form>

              <p className="mt-8 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
                <Sparkles className="h-3.5 w-3.5" /> Your email stays private. We never post anything.
              </p>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
