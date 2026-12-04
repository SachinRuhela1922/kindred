import { BadgeCheck, Ban, Eye, Flag, Lock, MapPin, MessageSquareWarning, PhoneCall, ShieldCheck, Users, Video, Wallet } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import PageHeader from '@/components/PageHeader';

const TIPS = [
  { icon: Lock, title: 'Protect your personal info', text: 'Never share your home address, bank details, OTPs or passwords — even with a match you trust.' },
  { icon: Wallet, title: 'Never send money', text: 'If someone asks for money, gift cards or crypto for any reason, it is a scam. Report them.' },
  { icon: Video, title: 'Video chat before you meet', text: 'A quick video call in the app helps confirm someone is who they say they are.' },
  { icon: Users, title: 'Meet in public', text: 'For first dates, choose busy public places and tell a friend where you will be.' },
  { icon: MapPin, title: 'Arrange your own transport', text: 'Stay in control of how you get to and from the date.' },
  { icon: Eye, title: 'Trust your instincts', text: "If something feels off, it's okay to leave, unmatch or block at any time." },
];

export default function Safety() {
  const navigate = useNavigate();
  return (
    <div className="pb-10">
      <PageHeader back title="Safety center" />
      <div className="space-y-5 p-4">
        <div className="rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-500 p-6 text-white shadow-soft">
          <ShieldCheck className="h-10 w-10" />
          <h2 className="mt-3 text-2xl font-extrabold">Your safety comes first</h2>
          <p className="mt-1 text-sm text-white/90">Kindred has tools to help you date with confidence. Here's how to use them.</p>
        </div>

        <section className="grid gap-3 sm:grid-cols-2">
          {[
            { icon: BadgeCheck, title: 'Photo verification', text: 'Get the blue badge and filter for verified people.', to: '/verify' },
            { icon: Flag, title: 'Report', text: 'Report from any profile or chat. Reports are anonymous.' },
            { icon: Ban, title: 'Block', text: "Blocked people can't see you or message you.", to: '/settings' },
            { icon: Lock, title: 'Privacy controls', text: 'Hide your age, distance, online status or go incognito.', to: '/settings' },
          ].map((t) => (
            <button key={t.title} onClick={() => t.to && navigate(t.to)} className="flex gap-3 rounded-2xl border p-4 text-left transition hover:bg-secondary/50">
              <t.icon className="h-6 w-6 shrink-0 text-emerald-600" />
              <div>
                <div className="font-bold">{t.title}</div>
                <div className="text-sm text-muted-foreground">{t.text}</div>
              </div>
            </button>
          ))}
        </section>

        <section className="rounded-3xl border p-5">
          <h2 className="mb-4 text-lg font-bold">Dating safety tips</h2>
          <div className="space-y-4">
            {TIPS.map((t) => (
              <div key={t.title} className="flex gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50">
                  <t.icon className="h-5 w-5 text-emerald-600" />
                </span>
                <div>
                  <div className="font-semibold">{t.title}</div>
                  <div className="text-sm text-muted-foreground">{t.text}</div>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-3xl border border-red-200 bg-red-50 p-5">
          <div className="flex items-center gap-2 font-bold text-red-900">
            <PhoneCall className="h-5 w-5" /> In an emergency
          </div>
          <p className="mt-1 text-sm text-red-900/80">If you are in immediate danger, call your local emergency number (112 in India) right away.</p>
        </section>

        <Button variant="outline" className="w-full" onClick={() => navigate('/help')}>
          <MessageSquareWarning /> Contact our safety team
        </Button>
      </div>
    </div>
  );
}
