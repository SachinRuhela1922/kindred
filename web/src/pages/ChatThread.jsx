import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Check, CheckCheck, Flag, HeartCrack, ImagePlus, Loader2, MoreVertical, Phone, PhoneMissed, SendHorizontal, Shield, ShieldBan, Smile, User, Video } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import UserAvatar from '@/components/UserAvatar';
import { VerifiedBadge } from '@/components/Badges';
import { BlockDialog, ReportDialog } from '@/components/SafetyDialogs';
import { api, normEmail, uploadImage } from '@/lib/api';
import { dayLabel, duration, lastSeenText, timeShort } from '@/lib/format';
import { useSession } from '@/lib/session';
import { useCalls } from '@/lib/calls';
import { cn } from '@/lib/utils';

const QUICK_EMOJI = ['😊', '😂', '😍', '🥰', '😉', '🔥', '❤️', '👋', '🙌', '✨', '☕', '🎉'];

function Bubble({ m, mine, showSeen, other }) {
  if (m.type === 'call') {
    const missed = m.call?.status !== 'ended';
    const Icon = missed ? PhoneMissed : m.call?.kind === 'video' ? Video : Phone;
    return (
      <div className="my-2 flex justify-center">
        <div className={cn('flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium', missed ? 'text-destructive' : 'text-muted-foreground')}>
          <Icon className="h-3.5 w-3.5" />
          {m.call?.kind === 'video' ? 'Video' : 'Voice'} call · {m.call?.status === 'ended' ? duration(m.call.duration) || 'ended' : m.call?.status === 'missed' ? 'missed' : 'declined'} · {timeShort(m.createdAt)}
        </div>
      </div>
    );
  }
  return (
    <motion.div initial={{ opacity: 0, y: 8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.18 }} className={cn('flex', mine ? 'justify-end' : 'justify-start')}>
      <div className={cn('group max-w-[78%]', mine ? 'items-end' : 'items-start', 'flex flex-col')}>
        {m.type === 'image' && m.media?.url ? (
          <a href={m.media.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-2xl border shadow-sm">
            <img src={m.media.url} alt="" className="max-h-72 max-w-full object-cover" />
          </a>
        ) : null}
        {m.text && (
          <div
            className={cn(
              'whitespace-pre-wrap break-words px-4 py-2.5 text-[15px] leading-snug',
              mine ? 'rounded-3xl rounded-br-lg bg-brand text-white' : 'rounded-3xl rounded-bl-lg bg-secondary text-foreground',
              m.type === 'image' && 'mt-1'
            )}
          >
            {m.text}
          </div>
        )}
        <div className="mt-0.5 flex items-center gap-1 px-1 text-[11px] text-muted-foreground">
          {timeShort(m.createdAt)}
          {mine && (m.pending ? <Loader2 className="h-3 w-3 animate-spin" /> : m.readAt ? <CheckCheck className="h-3.5 w-3.5 text-sky-500" /> : <Check className="h-3.5 w-3.5" />)}
        </div>
        {showSeen && <div className="px-1 text-[11px] font-medium text-muted-foreground">Seen by {other}</div>}
      </div>
    </motion.div>
  );
}

export default function ChatThread() {
  const { email: param } = useParams();
  const other = normEmail(param);
  const navigate = useNavigate();
  const { email: me, socket, online, markRead, setOpenChat } = useSession();
  const { startCall } = useCalls();
  const [person, setPerson] = useState(null);
  const [msgs, setMsgs] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [text, setText] = useState('');
  const [typing, setTyping] = useState(false);
  const [emoji, setEmoji] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dialog, setDialog] = useState(null); // report | block | unmatch
  const listRef = useRef(null);
  const fileRef = useRef(null);
  const typingTimer = useRef(null);
  const stickToBottom = useRef(true);

  useEffect(() => {
    setOpenChat(other);
    markRead(other);
    return () => setOpenChat(null);
  }, [other, setOpenChat, markRead]);

  useEffect(() => {
    let alive = true;
    setMsgs(null);
    Promise.all([api('/profiles/' + encodeURIComponent(other)), api('/messages?with=' + encodeURIComponent(other))])
      .then(([p, m]) => {
        if (!alive) return;
        if (p.relation.status !== 'matched') {
          toast("You're not matched with this person anymore");
          return navigate('/chats', { replace: true });
        }
        setPerson(p.profile);
        setMsgs(m.messages);
        setHasMore(m.hasMore);
      })
      .catch((err) => {
        toast.error(err.message);
        navigate('/chats', { replace: true });
      });
    return () => {
      alive = false;
    };
  }, [other, navigate]);

  // Tell the server I've read their messages
  useEffect(() => {
    if (socket && msgs) socket.emit('message:read', { with: other });
  }, [socket, other, msgs?.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!socket) return;
    const onMsg = (m) => {
      if (![m.from, m.to].includes(other)) return;
      setMsgs((list) => {
        if (!list) return list;
        if (m.clientId && list.some((x) => x.clientId === m.clientId)) return list.map((x) => (x.clientId === m.clientId ? { ...m, pending: false } : x));
        if (list.some((x) => x.id === m.id)) return list;
        return [...list, m];
      });
      if (m.from === other) {
        setTyping(false);
        if (!document.hidden) socket.emit('message:read', { with: other });
      }
    };
    const onTyping = ({ from, typing: t }) => from === other && setTyping(t);
    const onRead = ({ by, at }) => by === other && setMsgs((list) => list?.map((x) => (x.from === me && !x.readAt ? { ...x, readAt: at } : x)));
    const onRemoved = ({ email: who }) => {
      if (who === other) {
        toast('This match has ended');
        navigate('/chats', { replace: true });
      }
    };
    const onVisible = () => !document.hidden && socket.emit('message:read', { with: other });
    socket.on('message:new', onMsg);
    socket.on('typing', onTyping);
    socket.on('message:read', onRead);
    socket.on('match:removed', onRemoved);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      socket.off('message:new', onMsg);
      socket.off('typing', onTyping);
      socket.off('message:read', onRead);
      socket.off('match:removed', onRemoved);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [socket, other, me, navigate]);

  // Auto-scroll to the newest message (unless the user scrolled up to read history)
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [msgs, typing]);

  const loadOlder = useCallback(async () => {
    if (!hasMore || !msgs?.length) return;
    const el = listRef.current;
    const before = el.scrollHeight;
    const r = await api(`/messages?with=${encodeURIComponent(other)}&before=${encodeURIComponent(msgs[0].createdAt)}`);
    stickToBottom.current = false;
    setMsgs((list) => [...r.messages, ...list]);
    setHasMore(r.hasMore);
    requestAnimationFrame(() => (el.scrollTop = el.scrollHeight - before));
  }, [hasMore, msgs, other]);

  const send = (payload) => {
    if (!socket) return;
    const clientId = Math.random().toString(36).slice(2);
    stickToBottom.current = true;
    setMsgs((list) => [...(list || []), { id: clientId, clientId, from: me, to: other, type: payload.media ? 'image' : 'text', text: payload.text || '', media: payload.media || null, createdAt: new Date().toISOString(), pending: true }]);
    socket.emit('message:send', { to: other, ...payload, clientId }, (ack) => {
      if (!ack?.ok) {
        toast.error(ack?.error || 'Message not sent');
        setMsgs((list) => list.filter((x) => x.clientId !== clientId));
      }
    });
  };

  const submit = (e) => {
    e?.preventDefault();
    const t = text.trim();
    if (!t) return;
    send({ text: t });
    setText('');
    setEmoji(false);
    socket?.emit('typing', { to: other, typing: false });
  };

  const onType = (v) => {
    setText(v);
    if (!socket) return;
    socket.emit('typing', { to: other, typing: true });
    clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => socket.emit('typing', { to: other, typing: false }), 1800);
  };

  const sendImage = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const up = await uploadImage(file);
      send({ media: up });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
    }
  };

  const unmatch = async () => {
    await api('/matches/' + encodeURIComponent(other), { method: 'DELETE' });
    toast(`You unmatched ${person.name}`);
    navigate('/chats', { replace: true });
  };

  const isOnline = online.has(other) || person?.online;
  const lastMineSeen = msgs && [...msgs].reverse().find((m) => m.from === me && m.type !== 'call');
  const icebreakers = person
    ? [
        person.prompts?.[0] && `I loved your answer to "${person.prompts[0].q}" — tell me more!`,
        person.sharedInterests?.[0] && `I see you're into ${person.sharedInterests[0]} too 👀`,
        `Hey ${person.name}! How's your week going?`,
        'Coffee or chai? ☕',
      ].filter(Boolean)
    : [];

  return (
    <div className="flex h-full flex-col bg-background">
      <header className="z-10 flex items-center gap-2 border-b bg-background/90 px-2 py-2 backdrop-blur-xl md:px-4">
        <Button variant="ghost" size="icon" onClick={() => navigate('/chats')} aria-label="Back">
          <ArrowLeft className="!size-5" />
        </Button>
        {person ? (
          <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => navigate('/u/' + encodeURIComponent(other))}>
            <UserAvatar src={person.photos[0]?.url} name={person.name} online={isOnline} />
            <div className="min-w-0">
              <div className="flex items-center gap-1 font-bold">
                <span className="truncate">{person.name}</span>
                {person.verified && <VerifiedBadge className="h-4 w-4" />}
              </div>
              <div className={cn('truncate text-xs', typing || isOnline ? 'text-success' : 'text-muted-foreground')}>{typing ? 'typing…' : isOnline ? 'Online' : lastSeenText(person.lastSeen)}</div>
            </div>
          </button>
        ) : (
          <div className="flex-1" />
        )}
        {person && (
          <>
            <Button variant="ghost" size="icon" onClick={() => startCall({ email: other, name: person.name, photo: person.photos[0]?.url }, 'audio')} aria-label="Voice call">
              <Phone className="!size-5 text-primary" />
            </Button>
            <Button variant="ghost" size="icon" onClick={() => startCall({ email: other, name: person.name, photo: person.photos[0]?.url }, 'video')} aria-label="Video call">
              <Video className="!size-5 text-primary" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="More">
                  <MoreVertical className="!size-5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => navigate('/u/' + encodeURIComponent(other))}>
                  <User /> View profile
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate('/safety')}>
                  <Shield /> Safety tips
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => setDialog('unmatch')}>
                  <HeartCrack /> Unmatch
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setDialog('block')} className="text-destructive focus:text-destructive">
                  <ShieldBan /> Block
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setDialog('report')} className="text-destructive focus:text-destructive">
                  <Flag /> Report
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )}
      </header>

      <div
        ref={listRef}
        className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4 md:px-6"
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          if (el.scrollTop < 40) loadOlder();
        }}
      >
        {msgs === null ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            {msgs.length === 0 && person && (
              <div className="flex flex-col items-center py-10 text-center">
                <div className="relative mb-4">
                  <img src={person.photos[0]?.url} alt="" className="h-28 w-28 rounded-full border-4 border-background object-cover shadow-card" />
                  <span className="absolute -bottom-1 -right-1 flex h-9 w-9 items-center justify-center rounded-full bg-brand text-lg shadow-glow">💞</span>
                </div>
                <h3 className="text-lg font-bold">You matched with {person.name}</h3>
                <p className="mt-1 text-sm text-muted-foreground">Say hi — first messages that ask a question get the most replies.</p>
                <div className="mt-5 flex w-full max-w-sm flex-col gap-2">
                  {icebreakers.map((t) => (
                    <button key={t} onClick={() => send({ text: t })} className="rounded-2xl border bg-background px-4 py-2.5 text-left text-sm font-medium transition hover:border-primary hover:bg-accent">
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {msgs.map((m, i) => {
              const newDay = i === 0 || new Date(m.createdAt).toDateString() !== new Date(msgs[i - 1].createdAt).toDateString();
              return (
                <Fragment key={m.id}>
                  {newDay && (
                    <div className="py-3 text-center">
                      <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-muted-foreground">{dayLabel(m.createdAt)}</span>
                    </div>
                  )}
                  <Bubble m={m} mine={m.from === me} other={person?.name} showSeen={m === lastMineSeen && !!m.readAt} />
                </Fragment>
              );
            })}
            <AnimatePresence>
              {typing && (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex">
                  <div className="flex gap-1 rounded-3xl rounded-bl-lg bg-secondary px-4 py-3.5">
                    {[0, 1, 2].map((d) => (
                      <span key={d} className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60" style={{ animationDelay: `${d * 0.15}s` }} />
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </div>

      <AnimatePresence>
        {emoji && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden border-t">
            <div className="flex flex-wrap gap-1 p-2">
              {QUICK_EMOJI.map((e) => (
                <button key={e} className="rounded-xl p-2 text-2xl transition hover:bg-secondary" onClick={() => setText((t) => t + e)}>
                  {e}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <form onSubmit={submit} className="safe-bottom flex items-end gap-1.5 border-t bg-background p-2.5 md:px-4">
        <Button type="button" variant="ghost" size="icon" onClick={() => fileRef.current?.click()} disabled={uploading} aria-label="Send a photo">
          {uploading ? <Loader2 className="!size-5 animate-spin" /> : <ImagePlus className="!size-5 text-muted-foreground" />}
        </Button>
        <div className="flex flex-1 items-end rounded-3xl border bg-secondary/50 pr-1 focus-within:border-primary focus-within:bg-background">
          <textarea
            rows={1}
            value={text}
            onChange={(e) => onType(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) submit(e);
            }}
            placeholder="Type a message…"
            maxLength={2000}
            className="max-h-32 min-h-[42px] flex-1 resize-none bg-transparent px-4 py-2.5 text-[15px] outline-none"
          />
          <button type="button" onClick={() => setEmoji(!emoji)} className="p-2.5 text-muted-foreground hover:text-foreground" aria-label="Emoji">
            <Smile className="h-5 w-5" />
          </button>
        </div>
        <Button type="submit" variant="brand" size="icon" disabled={!text.trim()} aria-label="Send">
          <SendHorizontal className="!size-5" />
        </Button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => (sendImage(e.target.files[0]), (e.target.value = ''))} />
      </form>

      {person && (
        <>
          <ReportDialog person={person} open={dialog === 'report'} onOpenChange={(o) => !o && setDialog(null)} onDone={(blocked) => blocked && navigate('/chats', { replace: true })} />
          <BlockDialog person={person} open={dialog === 'block'} onOpenChange={(o) => !o && setDialog(null)} onDone={() => navigate('/chats', { replace: true })} />
          <Dialog open={dialog === 'unmatch'} onOpenChange={(o) => !o && setDialog(null)}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Unmatch {person.name}?</DialogTitle>
                <DialogDescription>You'll both lose this chat and won't be able to message each other again.</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDialog(null)}>
                  Cancel
                </Button>
                <Button variant="destructive" onClick={unmatch}>
                  Unmatch
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}
