// Tiny in-app event bus, for screens that need to tell each other something
// (e.g. a full profile opened from Discover asking the deck to swipe that card).
const listeners = new Map();

export function on(name, fn) {
  if (!listeners.has(name)) listeners.set(name, new Set());
  listeners.get(name).add(fn);
  return () => listeners.get(name)?.delete(fn);
}

export function emit(name, data) {
  listeners.get(name)?.forEach((fn) => {
    try {
      fn(data);
    } catch {}
  });
}
