import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { toast } from 'sonner';
import { api, EMAIL_KEY, onAuthLost, SOCKET_URL, TOKEN_KEY } from './api.js';

const SessionCtx = createContext(null);
export const useSession = () => useContext(SessionCtx);

/** Short two-note chime made with WebAudio (no sound file needed). */
let audioCtx;
export function chime(kind = 'message') {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const notes = kind === 'match' ? [523, 659, 784] : [740, 988];
    notes.forEach((f, i) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      const t = audioCtx.currentTime + i * 0.11;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g).connect(audioCtx.destination);
      o.start(t);
      o.stop(t + 0.3);
    });
  } catch {
    /* audio not allowed yet */
  }
}

/** System notification, only when the tab is not visible. */
function browserNotify(title, body, onClick, icon) {
  if (!('Notification' in window) || Notification.permission !== 'granted' || !document.hidden) return;
  const n = new Notification(title, { body, icon: icon || '/icon.svg', tag: title + body });
  n.onclick = () => {
    window.focus();
    onClick?.();
    n.close();
  };
}

/**
 * Holds the logged-in user, their profile, one shared socket, live counters
 * (unread messages, likes, notifications) and shows notifications for socket events.
 */
export function SessionProvider({ children }) {
  const navigate = useNavigate();
  const [email, setEmail] = useState(() => (localStorage.getItem(TOKEN_KEY) ? localStorage.getItem(EMAIL_KEY) : null));
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(!!email);
  const [blocked, setBlocked] = useState(null);
  const [socket, setSocket] = useState(null);
  const [online, setOnline] = useState(new Set());
  const [unread, setUnread] = useState({}); // email -> count
  const [likesCount, setLikesCount] = useState(0);
  const [notifUnread, setNotifUnread] = useState(0);
  const openChatRef = useRef(null);
  const navRef = useRef(navigate);
  navRef.current = navigate;

  const login = (token, e) => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(EMAIL_KEY, e);
    if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission();
    setBlocked(null);
    setLoading(true);
    setEmail(e);
  };
  const clearLocal = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EMAIL_KEY);
    setEmail(null);
    setProfile(null);
    setUnread({});
    setLikesCount(0);
    setNotifUnread(0);
  }, []);
  const logout = () => {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token) fetch('/api/auth/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } }).catch(() => {});
    clearLocal();
  };
  useEffect(() => {
    const h = () => clearLocal();
    onAuthLost.addEventListener('lost', h);
    return () => onAuthLost.removeEventListener('lost', h);
  }, [clearLocal]);

  const refreshProfile = useCallback(async () => {
    const r = await api('/me');
    setProfile(r.profile);
    return r.profile;
  }, []);

  const refreshCounts = useCallback(async () => {
    try {
      const [m, l, n] = await Promise.all([api('/matches'), api('/likes'), api('/notifications')]);
      setUnread(Object.fromEntries(m.matches.filter((x) => x.unread && x.profile.email !== openChatRef.current).map((x) => [x.profile.email, x.unread])));
      setLikesCount(l.count);
      setNotifUnread(n.unread);
    } catch {
      /* no profile yet */
    }
  }, []);

  useEffect(() => {
    if (!email) return setLoading(false);
    let alive = true;
    api('/me')
      .then((r) => alive && setProfile(r.profile))
      .catch((err) => alive && err.status === 403 && setBlocked('banned'))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [email]);

  // Unread total in the tab title
  const unreadTotal = Object.values(unread).reduce((a, b) => a + b, 0);
  useEffect(() => {
    document.title = unreadTotal ? `(${unreadTotal}) Kindred` : 'Kindred — Meet people who get you';
  }, [unreadTotal]);

  const hasProfile = !!profile;
  useEffect(() => {
    if (!email || !hasProfile) return;
    const s = io(SOCKET_URL, { auth: { token: localStorage.getItem(TOKEN_KEY), active: !document.hidden } });
    setSocket(s);
    const go = (path) => navRef.current(path);

    s.on('connect', refreshCounts);
    s.on('connect_error', (e) => e.message === 'auth failed' && clearLocal());
    s.on('presence', ({ email: who, online: on }) =>
      setOnline((prev) => {
        const n = new Set(prev);
        on ? n.add(who) : n.delete(who);
        return n;
      })
    );
    s.on('message:new', (m) => {
      if (m.from === email || m.type === 'call') return;
      const viewing = m.from === openChatRef.current && !document.hidden;
      if (viewing) return;
      if (m.from !== openChatRef.current) setUnread((u) => ({ ...u, [m.from]: (u[m.from] || 0) + 1 }));
    });
    // Every user-facing notification comes through here
    s.on('notify', (n) => {
      const open = () => {
        if (n.type === 'message' || n.type === 'match') go('/chats/' + encodeURIComponent(n.data.email));
        else if (n.type === 'like' || n.type === 'superlike') go('/likes');
        else if (n.type === 'call' && n.data?.email) go('/chats/' + encodeURIComponent(n.data.email));
        else go('/notifications');
      };
      if (n.type === 'message' && n.data?.email === openChatRef.current && !document.hidden) return;
      if (n.type !== 'message') setNotifUnread((c) => c + (n.id ? 1 : 0));
      if (n.type === 'like' || n.type === 'superlike') setLikesCount((c) => c + 1);
      if (n.type === 'call' && n.title.startsWith('Incoming')) return; // the call screen handles it
      chime(n.type === 'match' ? 'match' : 'message');
      toast(n.title, { description: n.body, action: { label: 'Open', onClick: open }, duration: 5000 });
      browserNotify(n.title, n.body, open);
    });
    s.on('match:new', () => refreshCounts());
    s.on('like:removed', () => refreshCounts());
    s.on('match:removed', ({ email: who }) => setUnread((u) => ({ ...u, [who]: 0 })));
    s.on('profile:refresh', () => refreshProfile().catch(() => {}));
    s.on('account:blocked', ({ reason }) => setBlocked(reason));

    // Tell the server when the tab is hidden, so it sends push notifications instead
    const vis = () => s.emit('app:state', { active: !document.hidden });
    document.addEventListener('visibilitychange', vis);
    return () => {
      document.removeEventListener('visibilitychange', vis);
      s.close();
      setSocket(null);
    };
  }, [email, hasProfile, refreshCounts, refreshProfile, clearLocal]);

  const markRead = useCallback((who) => setUnread((u) => (u[who] ? { ...u, [who]: 0 } : u)), []);
  const setOpenChat = useCallback((who) => {
    openChatRef.current = who;
  }, []);

  const value = {
    email,
    profile,
    setProfile,
    refreshProfile,
    loading,
    blocked,
    login,
    logout,
    socket,
    online,
    unread,
    unreadTotal,
    markRead,
    setOpenChat,
    likesCount,
    setLikesCount,
    notifUnread,
    setNotifUnread,
    refreshCounts,
  };
  return <SessionCtx.Provider value={value}>{children}</SessionCtx.Provider>;
}
