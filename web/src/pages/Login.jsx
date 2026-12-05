import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Eye, EyeOff, Heart, Loader2, Lock, Mail, MessageCircle, ShieldCheck, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Logo } from '@/components/AppShell';
import { authApi, EMAIL_RE, normEmail } from '@/lib/api';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/utils';

function OtpInput({ value, onChange, onComplete }) {
  const refs = useRef([]);
  const digits = value.padEnd(6, ' ').split('').slice(0, 6);
  const set = (i, ch) => {
    const arr = value.padEnd(6, ' ').split('');
    arr[i] = ch;
    const next = arr.join('').replace(/\s+$/, '');
    onChange(next);
    if (next.replace(/\s/g, '').length === 6) onComplete?.(next);
  };
  return (
    <div className="flex justify-between gap-2" onPaste={(e) => {
      const t = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
      if (t) {
        e.preventDefault();
        onChange(t);
        refs.current[Math.min(5, t.length)]?.focus();
        if (t.length === 6) onComplete?.(t);
      }
    }}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => (refs.current[i] = el)}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={1}
          value={d.trim()}
          autoFocus={i === 0}
          onChange={(e) => {
            const ch = e.target.value.replace(/\D/g, '').slice(-1);
            if (!ch) return;
            set(i, ch);
            refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace') {
              e.preventDefault();
              if (d.trim()) set(i, ' ');
              else if (i > 0) {
                set(i - 1, ' ');
                refs.current[i - 1]?.focus();
              }
            }
            if (e.key === 'ArrowLeft') refs.current[i - 1]?.focus();
            if (e.key === 'ArrowRight') refs.current[i + 1]?.focus();
          }}
          className={cn('h-14 w-12 rounded-2xl border-2 bg-background text-center text-2xl font-bold outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15', d.trim() && 'border-primary/60')}
        />
      ))}
    </div>
  );
}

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
  const [mode, setMode] = useState('login'); // login | signup | verify | forgot | reset
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const purpose = mode === 'reset' ? 'reset' : 'verify';

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const run = async (fn) => {
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  const e = normEmail(email);
  const pwOk = password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);

  const submit = (ev) => {
    ev?.preventDefault();
    if (mode === 'login')
      return run(async () => {
        try {
          const r = await authApi('/login', { email: e, password });
          login(r.token, r.email);
        } catch (err) {
          if (err.code === 'NEED_VERIFY') {
            setMode('verify');
            setCooldown(60);
            toast(err.message);
          } else throw err;
        }
      });
    if (mode === 'signup')
      return run(async () => {
        await authApi('/signup', { email: e, password });
        setMode('verify');
        setCode('');
        setCooldown(60);
        toast.success('Check your inbox', { description: `We sent a 6-digit code to ${e}` });
      });
    if (mode === 'forgot')
      return run(async () => {
        await authApi('/forgot', { email: e });
        setMode('reset');
        setCode('');
        setPassword('');
        setCooldown(60);
        toast.success('If that email is registered, a reset code is on its way.');
      });
  };
  const verify = (c = code) =>
    run(async () => {
      const r = mode === 'reset' ? await authApi('/reset', { email: e, code: c, password }) : await authApi('/verify', { email: e, code: c });
      toast.success(mode === 'reset' ? 'Password updated' : 'Email verified — welcome!');
      login(r.token, r.email);
    });
  const resend = () =>
    run(async () => {
      await authApi('/resend', { email: e, purpose });
      setCooldown(60);
      toast.success('New code sent');
    });

  const titles = {
    login: ['Welcome back', 'Log in to keep the sparks flying.'],
    signup: ['Create your account', 'It takes less than a minute.'],
    verify: ['Verify your email', `Enter the 6-digit code we sent to ${e}`],
    forgot: ['Forgot password?', "Enter your email and we'll send you a reset code."],
    reset: ['Set a new password', `Enter the code sent to ${e} and choose a new password.`],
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
              {mode !== 'login' && mode !== 'signup' && (
                <button onClick={() => setMode('login')} className="mb-6 flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
                  <ArrowLeft className="h-4 w-4" /> Back to log in
                </button>
              )}
              <h2 className="text-3xl font-extrabold tracking-tight">{titles[mode][0]}</h2>
              <p className="mb-7 mt-1.5 text-sm text-muted-foreground">{titles[mode][1]}</p>

              {(mode === 'login' || mode === 'signup') && (
                <div className="mb-6 grid grid-cols-2 rounded-full bg-secondary p-1">
                  {['login', 'signup'].map((m) => (
                    <button key={m} onClick={() => setMode(m)} className={cn('rounded-full py-2 text-sm font-semibold transition', mode === m ? 'bg-background shadow-sm' : 'text-muted-foreground')}>
                      {m === 'login' ? 'Log in' : 'Sign up'}
                    </button>
                  ))}
                </div>
              )}

              {(mode === 'login' || mode === 'signup' || mode === 'forgot') && (
                <form onSubmit={submit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="email">Email</Label>
                    <div className="relative">
                      <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" className="pl-10" value={email} onChange={(ev) => setEmail(ev.target.value)} autoFocus />
                    </div>
                  </div>
                  {mode !== 'forgot' && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="pw">Password</Label>
                        {mode === 'login' && (
                          <button type="button" onClick={() => setMode('forgot')} className="text-xs font-semibold text-primary hover:underline">
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <PasswordInput id="pw" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'} value={password} onChange={(ev) => setPassword(ev.target.value)} />
                      {mode === 'signup' && password && !pwOk && <p className="text-xs text-muted-foreground">Use 8+ characters with letters and numbers.</p>}
                    </div>
                  )}
                  <Button type="submit" variant="brand" size="lg" className="w-full" disabled={busy || !EMAIL_RE.test(e) || (mode === 'signup' && !pwOk) || (mode === 'login' && !password)}>
                    {busy && <Loader2 className="animate-spin" />}
                    {mode === 'login' ? 'Log in' : mode === 'signup' ? 'Create account' : 'Send reset code'}
                  </Button>
                </form>
              )}

              {(mode === 'verify' || mode === 'reset') && (
                <div className="space-y-5">
                  <OtpInput value={code} onChange={setCode} onComplete={(c) => mode === 'verify' && verify(c)} />
                  {mode === 'reset' && (
                    <div className="space-y-1.5">
                      <Label>New password</Label>
                      <PasswordInput autoComplete="new-password" placeholder="At least 8 characters" value={password} onChange={(ev) => setPassword(ev.target.value)} />
                    </div>
                  )}
                  <Button variant="brand" size="lg" className="w-full" disabled={busy || code.length !== 6 || (mode === 'reset' && !pwOk)} onClick={() => verify()}>
                    {busy && <Loader2 className="animate-spin" />}
                    {mode === 'reset' ? 'Reset password' : 'Verify & continue'}
                  </Button>
                  <p className="text-center text-xs text-muted-foreground">Can't find the email? Check your Spam folder too.</p>
                  <p className="text-center text-sm text-muted-foreground">
                    Didn't get it?{' '}
                    <button disabled={cooldown > 0 || busy} onClick={resend} className="font-semibold text-primary disabled:text-muted-foreground">
                      {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                    </button>
                  </p>
                </div>
              )}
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
