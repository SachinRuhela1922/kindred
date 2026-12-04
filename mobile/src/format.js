export const avatarColor = (s) => `hsl(${[...String(s)].reduce((h, ch) => h + ch.charCodeAt(0), 0) % 360}, 65%, 58%)`;

const pad = (n) => String(n).padStart(2, '0');
export const timeShort = (d) => {
  const t = new Date(d);
  const h = t.getHours();
  return `${h % 12 || 12}:${pad(t.getMinutes())} ${h < 12 ? 'AM' : 'PM'}`;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const dateShort = (d) => {
  const t = new Date(d);
  return `${t.getDate()} ${MONTHS[t.getMonth()]}`;
};
export const dateLong = (d) => {
  const t = new Date(d);
  return `${t.getDate()} ${MONTHS[t.getMonth()]} ${t.getFullYear()}`;
};

export function timeAgo(d) {
  const s = Math.floor((Date.now() - new Date(d)) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d`;
  return dateShort(d);
}

export function lastSeenText(d) {
  if (!d) return '';
  const s = Math.floor((Date.now() - new Date(d)) / 1000);
  if (s < 120) return 'Active just now';
  if (s < 3600) return `Active ${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `Active ${Math.floor(s / 3600)}h ago`;
  return `Active ${Math.floor(s / 86400)}d ago`;
}

export function dayLabel(d) {
  const date = new Date(d);
  const today = new Date();
  const yest = new Date(Date.now() - 86400_000);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yest.toDateString()) return 'Yesterday';
  return `${DAYS[date.getDay()]}, ${dateShort(d)}`;
}


export const duration = (sec) => {
  if (!sec) return '';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m ? `${m}m ${s}s` : `${s}s`;
};

export const clock = (sec) => `${pad(Math.floor(sec / 60))}:${pad(sec % 60)}`;

export const GENDER_LABEL = { male: 'Man', female: 'Woman', other: 'Non-binary', everyone: 'Everyone' };
export const INTERESTED_LABEL = { male: 'Men', female: 'Women', everyone: 'Everyone' };

export const LOOKING_FOR = {
  'long-term': { label: 'Long-term partner', emoji: '💘' },
  'short-term': { label: 'Something casual', emoji: '🥂' },
  'new-friends': { label: 'New friends', emoji: '👋' },
  'figuring-out': { label: 'Still figuring it out', emoji: '🤔' },
};

export const REPORT_REASONS = {
  'fake-profile': 'Fake profile or impersonation',
  'inappropriate-photos': 'Inappropriate photos',
  harassment: 'Harassment or bullying',
  'spam-or-scam': 'Spam or scam',
  underage: 'May be under 18',
  'offensive-messages': 'Offensive messages',
  other: 'Something else',
};

export const PROMPTS = [
  'My ideal Sunday',
  'Two truths and a lie',
  "I'm looking for someone who",
  'The way to win me over is',
  'My most irrational fear',
  'A perfect first date',
  'I geek out on',
  'My love language is',
  "We'll get along if",
  'My simple pleasures',
];

export const INTEREST_OPTIONS = [
  'Travel', 'Music', 'Movies', 'Foodie', 'Coffee', 'Fitness', 'Yoga', 'Reading', 'Gaming', 'Cooking',
  'Photography', 'Art', 'Dancing', 'Hiking', 'Cricket', 'Football', 'Tech', 'Fashion', 'Pets', 'Startups',
  'Poetry', 'Netflix', 'Road trips', 'Anime', 'Writing', 'Volunteering', 'Meditation', 'Running', 'Concerts', 'Board games',
];

export const ICEBREAKERS = ['Hey! How is your week going? 😊', 'Two truths and a lie — go!', "What's the best trip you've ever taken?", 'Coffee or chai? ☕'];

export const fullName = (p) => (p?.age ? `${p.name}, ${p.age}` : p?.name || '');
