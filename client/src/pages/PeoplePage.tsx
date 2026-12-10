import { MessageCircle, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Avatar from '../components/Avatar';
import PeopleTabs from '../components/PeopleTabs';
import TagPill, { TagList } from '../components/TagPill';
import { Alert, EmptyState, LoadingBlock, Page, PageHeader } from '../components/ui';
import { useCurrentUser } from '../context/AuthContext';
import { useProfileModal } from '../context/ProfileModalContext';
import { useRealtime, useSocketEvent } from '../context/RealtimeContext';
import { api, errorMessage } from '../lib/api';
import { useDebouncedValue } from '../lib/hooks';
import type { PublicUser, TagCount } from '../lib/types';

export default function PeoplePage() {
  const me = useCurrentUser();
  const { isOnline, onlineUserIds } = useRealtime();
  const { openProfile } = useProfileModal();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const debouncedQuery = useDebouncedValue(query.trim(), 250);
  // Keyed by content so unrelated URL changes (like `q`) don't trigger a refetch.
  const tagKey = params.getAll('tag').join('\u0000');
  const selectedTags = useMemo(() => (tagKey ? tagKey.split('\u0000') : []), [tagKey]);
  const [onlineOnly, setOnlineOnly] = useState(false);

  const [users, setUsers] = useState<PublicUser[] | null>(null);
  const [tags, setTags] = useState<TagCount[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  // Keep the search in the URL so filtered views survive reloads.
  useEffect(() => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (debouncedQuery) next.set('q', debouncedQuery);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  }, [debouncedQuery, setParams]);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    api
      .listUsers({ q: debouncedQuery, tag: selectedTags })
      .then(({ users }) => !cancelled && setUsers(users))
      .catch((err) => !cancelled && setError(errorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery, selectedTags, reload]);

  useEffect(() => {
    api
      .popularTags()
      .then(({ tags }) => setTags(tags))
      .catch(() => setTags([]));
  }, [reload]);

  useSocketEvent<PublicUser>('user:updated', (updated) => {
    setUsers((list) => list?.map((u) => (u.id === updated.id ? updated : u)) ?? list);
  });

  const setTagFilter = useCallback(
    (next: string[]) => {
      setParams(
        (prev) => {
          const p = new URLSearchParams(prev);
          p.delete('tag');
          next.forEach((t) => p.append('tag', t));
          return p;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const isSelected = (tag: string) => selectedTags.some((t) => t.toLowerCase() === tag.toLowerCase());
  const toggleTag = (tag: string) =>
    setTagFilter(isSelected(tag) ? selectedTags.filter((t) => t.toLowerCase() !== tag.toLowerCase()) : [...selectedTags, tag]);

  const visible = (users ?? []).filter((u) => !onlineOnly || onlineUserIds.has(u.id));
  const filtersActive = selectedTags.length > 0 || debouncedQuery.length > 0 || onlineOnly;
  const toggleClass = (on: boolean) => `text-sm transition ${on ? 'font-medium text-ink' : 'text-muted hover:text-ink'}`;

  return (
    <Page>
      <PageHeader title="People" actions={<PeopleTabs />} />

      <div className="mt-8 space-y-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="input pl-9"
            placeholder="Search name, affiliation or tag"
            aria-label="Search attendees"
          />
        </div>

        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {tags.slice(0, 12).map(({ tag }) => (
              <TagPill key={tag} tag={tag} active={isSelected(tag)} onClick={() => toggleTag(tag)} />
            ))}
          </div>
        )}

        <div className="flex items-center gap-4">
          <button type="button" onClick={() => setTagFilter(me.tags)} className={toggleClass(false)}>
            Shares my tags
          </button>
          <button type="button" onClick={() => setOnlineOnly((v) => !v)} className={toggleClass(onlineOnly)} aria-pressed={onlineOnly}>
            Online only
          </button>
          {filtersActive && (
            <button
              type="button"
              className="link ml-auto"
              onClick={() => {
                setQuery('');
                setOnlineOnly(false);
                setTagFilter([]);
              }}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="mt-6 border-t border-line">
        {error && (
          <div className="py-6">
            <Alert onRetry={() => setReload((r) => r + 1)}>{error}</Alert>
          </div>
        )}
        {!error && users === null && <LoadingBlock />}
        {users !== null && visible.length === 0 && <EmptyState title="No one matches" description="Try another search or fewer tags." />}

        <ul className="divide-y divide-line">
          {visible.map((user) => (
            <li key={user.id} className="flex items-center gap-4 py-3.5">
              <button type="button" onClick={() => openProfile(user.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                <Avatar user={user} size="md" online={isOnline(user.id)} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium">{user.name}</span>
                  <span className="block truncate text-sm text-muted">{user.affiliation}</span>
                </span>
              </button>
              <div className="hidden max-w-[45%] sm:block">
                <TagList tags={user.tags} onTagClick={toggleTag} />
              </div>
              <Link to={`/messages/${user.id}`} className="btn btn-ghost p-2" title={`Message ${user.name}`} aria-label={`Message ${user.name}`}>
                <MessageCircle className="h-4 w-4" strokeWidth={1.75} />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </Page>
  );
}
