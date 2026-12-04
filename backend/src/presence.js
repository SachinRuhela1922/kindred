/**
 * Who is connected, and who actually has the app on screen.
 * A phone that goes to the background keeps its socket for a while, so "online"
 * alone is not enough to decide whether to send a push notification.
 */
export const online = new Map(); // email -> open socket count
export const active = new Map(); // email -> sockets whose app/tab is in the foreground

let io = null;
export const setIo = (server) => {
  io = server;
};
export const getIo = () => io;

export const emitTo = (email, event, data) => io?.to('u:' + email).emit(event, data);
/** Tell every open admin panel that something changed, so it refreshes live. */
export const emitAdmin = (kind, data = {}) => io?.to('admin').emit('admin:update', { kind, ...data });

export const isOnline = (email) => online.has(email);
export const isActive = (email) => (active.get(email) || 0) > 0;

export function bump(map, email, delta) {
  const n = (map.get(email) || 0) + delta;
  if (n <= 0) map.delete(email);
  else map.set(email, n);
}

/** Send an event to every connected user. */
export const emitAll = (event, data) => io?.emit(event, data);
