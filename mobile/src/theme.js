// Kindred design tokens (light theme)
export const C = {
  bg: '#ffffff',
  soft: '#f6f6f9',
  soft2: '#eeeef3',
  border: '#ececf1',
  text: '#16161d',
  muted: '#73737f',
  faint: '#a1a1aa',
  primary: '#f4386b',
  primarySoft: '#fff0f4',
  orange: '#ff7a45',
  gold: '#f5a524',
  goldSoft: '#fff7e6',
  sky: '#0ea5e9',
  skySoft: '#e8f6fd',
  violet: '#8b5cf6',
  violetSoft: '#f3efff',
  success: '#16a34a',
  successSoft: '#e9f9ef',
  danger: '#e11d48',
  dangerSoft: '#fdecef',
  online: '#22c55e',
  white: '#ffffff',
  black: '#000000',
  overlay: 'rgba(10,10,15,0.55)',
};

export const GRAD = {
  brand: ['#fd267a', '#ff6036'],
  gold: ['#f7b733', '#fc6d1a'],
  violet: ['#8b5cf6', '#d946ef'],
  sky: ['#38bdf8', '#2563eb'],
  green: ['#34d399', '#059669'],
  dark: ['#1f1f2b', '#0b0b10'],
  fade: ['transparent', 'rgba(0,0,0,0.85)'],
};

export const R = { sm: 10, md: 16, lg: 22, xl: 28, full: 999 };

export const shadow = {
  shadowColor: '#16161d',
  shadowOpacity: 0.08,
  shadowRadius: 14,
  shadowOffset: { width: 0, height: 6 },
  elevation: 4,
};

export const shadowLg = {
  shadowColor: '#16161d',
  shadowOpacity: 0.16,
  shadowRadius: 24,
  shadowOffset: { width: 0, height: 12 },
  elevation: 10,
};

export const T = {
  h1: { fontSize: 30, fontWeight: '800', color: C.text, letterSpacing: -0.6 },
  h2: { fontSize: 22, fontWeight: '800', color: C.text, letterSpacing: -0.3 },
  h3: { fontSize: 17, fontWeight: '700', color: C.text },
  body: { fontSize: 15, color: C.text, lineHeight: 21 },
  muted: { fontSize: 14, color: C.muted, lineHeight: 20 },
  small: { fontSize: 12, color: C.muted },
  label: { fontSize: 13, fontWeight: '700', color: C.muted, textTransform: 'uppercase', letterSpacing: 0.6 },
};
