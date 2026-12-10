import { Building, MessageCircle, Search, SearchX, Users, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Avatar from '../components/Avatar';
import PeopleTabs from '../components/PeopleTabs';
import TagPill from '../components/TagPill';
import { Alert, EmptyState, LoadingBlock, PageHeader } from '../components/ui';
import { useCurrentUser } from '../context/AuthContext';
import { useProfileModal } from '../context/ProfileModalContext';
import { useRealtime, useSocketEvent } from '../context/RealtimeContext';
import { api, errorMessage } from '../lib/api';
import { useDebouncedValue } from '../lib/hooks';
import { sharedTags } from '../lib/tags';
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

  // Keep the search box in the URL so filtered views can be shared and survive reloads.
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

  const toggleTag = (tag: string) => {
    const has = selectedTags.some((t) => t.toLowerCase() === tag.toLowerCase());
    setTagFilter(has ? selectedTags.filter((t) => t.toLowerCase() !== tag.toLowerCase()) : [...selectedTags, tag]);
  };

  const visible = (users ?? []).filter((u) => !onlineOnly || onlineUserIds.has(u.id));
  const filtersActive = selectedTags.length > 0 || debouncedQuery.length > 0 || onlineOnly;

  return (
    <div className="scrollbar-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <PageHeader
          icon={Users}
          title="Attendees"
          subtitle="Discover people by name, affiliation or shared interests"
          actions={<PeopleTabs />}
        />

        <div className="card space-y-4 p-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="input pl-10"
                placeholder="Search by name, affiliation, bio or tag…"
                aria-label="Search attendees"
              />
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTagFilter(me.tags)}
                className="btn btn-secondary whitespace-nowrap"
                title="Show attendees who share at least one of your tags"
              >
                Shares my tags
              </button>
              <button
                type="button"
                onClick={() => setOnlineOnly((v) => !v)}
                className={`btn whitespace-nowrap ${onlineOnly ? 'btn-primary' : 'btn-secondary'}`}
              >
                <span className={`h-2 w-2 rounded-full ${onlineOnly ? 'bg-white' : 'bg-emerald-500'}`} />
                Online
              </button>
            </div>
          </div>

          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-medium text-slate-500">Filter by tag:</span>
              {tags.slice(0, 18).map(({ tag, count }) => (
                <TagPill
                  key={tag}
                  tag={`${tag} · ${count}`}
                  active={selectedTags.some((t) => t.toLowerCase() === tag.toLowerCase())}
                  onClick={() => toggleTag(tag)}
                />
              ))}
            </div>
          )}

          {filtersActive && (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-sm text-slate-600">
              <span>
                {visible.length} {visible.length === 1 ? 'attendee' : 'attendees'} found
                {selectedTags.length > 0 && <> with any of: {selectedTags.join(', ')}</>}
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setQuery('');
                  setOnlineOnly(false);
                  setTagFilter([]);
                }}
              >
                <X className="h-3.5 w-3.5" /> Clear filters
              </button>
            </div>
          )}
        </div>

        {error && <Alert onRetry={() => setReload((r) => r + 1)}>{error}</Alert>}
        {!error && users === null && <LoadingBlock label="Loading attendees…" />}
        {users !== null && visible.length === 0 && (
          <div className="card">
            <EmptyState
              icon={SearchX}
              title="No attendees match"
              description="Try a different search term or remove some tag filters."
            />
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((user) => {
            const shared = sharedTags(user.tags, me.tags);
            return (
              <article key={user.id} className="card flex flex-col p-5 transition hover:border-brand-200 hover:shadow-md">
                <button type="button" onClick={() => openProfile(user.id)} className="flex items-start gap-3 text-left">
                  <Avatar user={user} size="lg" online={isOnline(user.id)} />
                  <div className="min-w-0">
                    <h3 className="truncate font-semibold text-slate-900 hover:text-brand-700">{user.name}</h3>
                    <p className="mt-0.5 flex items-start gap-1 text-sm text-slate-500">
                      <Building className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span className="line-clamp-2">{user.affiliation}</span>
                    </p>
                  </div>
                </button>
                <p className="mt-3 line-clamp-3 flex-1 text-sm text-slate-600">{user.bio}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {user.tags.map((tag) => (
                    <TagPill
                      key={tag}
                      tag={tag}
                      size="xs"
                      active={shared.includes(tag)}
                      title={shared.includes(tag) ? 'You share this tag' : 'Filter by this tag'}
                      onClick={() => toggleTag(tag)}
                    />
                  ))}
                </div>
                <div className="mt-4 flex gap-2 border-t border-slate-100 pt-4">
                  <button type="button" onClick={() => openProfile(user.id)} className="btn btn-secondary btn-sm flex-1">
                    View profile
                  </button>
                  <Link to={`/messages/${user.id}`} className="btn btn-primary btn-sm flex-1">
                    <MessageCircle className="h-3.5 w-3.5" />
                    Message
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
