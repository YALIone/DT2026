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

export function addTag(tags: string[], raw: string, max = 12): string[] {
  const tag = raw.replace(/\s+/g, ' ').trim().slice(0, 32);
  if (!tag || tags.length >= max || tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return tags;
  return [...tags, tag];
}
