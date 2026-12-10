export const MAX_TAGS = 12;
export const MAX_TAG_LENGTH = 32;

export function parseTags(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((tag): tag is string => typeof tag === 'string') : [];
  } catch {
    return [];
  }
}

/** Trims, collapses whitespace and removes case-insensitive duplicates, keeping the first spelling. */
export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of tags) {
    const clean = tag.replace(/\s+/g, ' ').trim().slice(0, MAX_TAG_LENGTH);
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }
  return result.slice(0, MAX_TAGS);
}

export function serializeTags(tags: string[]): string {
  return JSON.stringify(normalizeTags(tags));
}

export function hasAnyTag(tags: string[], wanted: string[]): boolean {
  if (wanted.length === 0) return true;
  const lower = new Set(tags.map((t) => t.toLowerCase()));
  return wanted.some((w) => lower.has(w.toLowerCase()));
}

/** Every whitespace-separated term of the query must appear somewhere in the haystack. */
export function matchesQuery(query: string | undefined, haystack: Array<string | null | undefined>): boolean {
  const terms = (query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const text = haystack.filter(Boolean).join(' \u0000 ').toLowerCase();
  return terms.every((term) => text.includes(term));
}
