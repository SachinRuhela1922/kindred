import { api } from './api';
import { readOffline } from './offline';

/**
 * Downloads conversations in the background so a chat opens instantly (and offline),
 * even one that was never opened on this phone. Only chats with something new are fetched.
 */
let running = false;
export async function prefetchChats(matches) {
  if (running) return;
  running = true;
  try {
    for (const m of matches.filter((x) => x.last).slice(0, 30)) {
      const path = '/messages?with=' + encodeURIComponent(m.profile.email);
      const saved = await readOffline(path);
      if (saved?.messages.at(-1)?.createdAt === m.last.createdAt) continue;
      const r = await api(path).catch((err) => ({ failed: err.status })); // api() saves it on the phone
      if (r._offline || r.failed === 0) break; // no connection: try again the next time the list loads
    }
  } finally {
    running = false;
  }
}
