export const SUGGESTED_TAGS = [
  'Detection',
  'Cryptography',
  'AI Security',
  'Machine Learning',
  'Cybersecurity',
  'Big Data',
  'Data Engineering',
  'Networking',
  'Embedded Systems',
  'Post-Quantum',
  'Privacy',
  'Cloud Security',
];

export const AVATAR_COLORS = [
  '#4f46e5',
  '#2563eb',
  '#0891b2',
  '#059669',
  '#65a30d',
  '#d97706',
  '#dc2626',
  '#db2777',
  '#7c3aed',
  '#475569',
];

// Full class strings so Tailwind can detect them at build time.
const TAG_STYLES = [
  'bg-indigo-50 text-indigo-700 ring-indigo-200',
  'bg-sky-50 text-sky-700 ring-sky-200',
  'bg-emerald-50 text-emerald-700 ring-emerald-200',
  'bg-amber-50 text-amber-800 ring-amber-200',
  'bg-rose-50 text-rose-700 ring-rose-200',
  'bg-violet-50 text-violet-700 ring-violet-200',
  'bg-teal-50 text-teal-700 ring-teal-200',
  'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-200',
];

/** Stable color per tag, so the same tag looks the same everywhere. */
export function tagStyle(tag: string): string {
  let hash = 0;
  for (const ch of tag.toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return TAG_STYLES[hash % TAG_STYLES.length];
}

export function sharedTags(a: string[], b: string[]): string[] {
  const lower = new Set(b.map((t) => t.toLowerCase()));
  return a.filter((t) => lower.has(t.toLowerCase()));
}

export function addTag(tags: string[], raw: string, max = 12): string[] {
  const tag = raw.replace(/\s+/g, ' ').trim().slice(0, 32);
  if (!tag || tags.length >= max || tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return tags;
  return [...tags, tag];
}
