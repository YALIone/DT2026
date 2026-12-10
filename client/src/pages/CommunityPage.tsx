import { LayoutGrid, Moon, Plus, Presentation, Radar, Search, SearchX, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CreatePostModal from '../components/CreatePostModal';
import PostCard from '../components/PostCard';
import TagPill from '../components/TagPill';
import { Alert, EmptyState, LoadingBlock, PageHeader } from '../components/ui';
import { useSocketEvent } from '../context/RealtimeContext';
import { api, errorMessage } from '../lib/api';
import { useDebouncedValue, useTicker } from '../lib/hooks';
import type { Post, PostType, PublicUser } from '../lib/types';

const FILTERS: Array<{ value: PostType | undefined; label: string; icon: typeof Moon }> = [
  { value: undefined, label: 'All', icon: LayoutGrid },
  { value: 'MEETUP', label: 'Evening Integration', icon: Moon },
  { value: 'DISCUSSION', label: 'Conference Discussion', icon: Presentation },
];

function matchesFilters(post: Post, type: PostType | undefined, tag: string | null, q: string): boolean {
  if (type && post.type !== type) return false;
  if (tag && !post.tags.some((t) => t.toLowerCase() === tag.toLowerCase())) return false;
  const haystack = [post.title, post.content, post.sessionTitle, post.location, post.author.name, ...post.tags]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

export default function CommunityPage() {
  const [params, setParams] = useSearchParams();
  const typeParam = params.get('type');
  const type: PostType | undefined = typeParam === 'MEETUP' || typeParam === 'DISCUSSION' ? typeParam : undefined;
  const tag = params.get('tag');
  const [query, setQuery] = useState(params.get('q') ?? '');
  const debouncedQuery = useDebouncedValue(query.trim(), 300);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [creating, setCreating] = useState(false);
  useTicker();

  const updateParam = useCallback(
    (key: string, value: string | undefined | null) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value) next.set(key, value);
          else next.delete(key);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  useEffect(() => updateParam('q', debouncedQuery), [debouncedQuery, updateParam]);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setPosts(null);
    api
      .listPosts({ type, q: debouncedQuery, tag: tag ? [tag] : undefined })
      .then(({ posts }) => !cancelled && setPosts(posts))
      .catch((err) => !cancelled && setError(errorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [type, tag, debouncedQuery, attempt]);

  const upsert = useCallback(
    (post: Post) => {
      setPosts((list) => {
        if (!list) return list;
        if (list.some((p) => p.id === post.id)) return list.map((p) => (p.id === post.id ? post : p));
        return matchesFilters(post, type, tag, debouncedQuery) ? [post, ...list] : list;
      });
    },
    [type, tag, debouncedQuery],
  );

  const remove = useCallback((id: string) => setPosts((list) => list?.filter((p) => p.id !== id) ?? list), []);

  const setCommentCount = ({ postId, commentCount }: { postId: string; commentCount: number }) =>
    setPosts((list) => list?.map((p) => (p.id === postId ? { ...p, commentCount } : p)) ?? list);

  useSocketEvent<Post>('post:upsert', upsert);
  useSocketEvent<{ id: string }>('post:deleted', ({ id }) => remove(id));
  useSocketEvent<{ postId: string; commentCount: number }>('post:comment', setCommentCount);
  useSocketEvent<{ postId: string; commentCount: number }>('post:comment-deleted', setCommentCount);
  useSocketEvent<PublicUser>('user:updated', (user) =>
    setPosts(
      (list) =>
        list?.map((p) => ({
          ...p,
          author: p.author.id === user.id ? user : p.author,
          participants: p.participants.map((x) => (x.id === user.id ? { ...x, ...user } : x)),
        })) ?? list,
    ),
  );

  const counts = useMemo(() => {
    const meetups = posts?.filter((p) => p.type === 'MEETUP').length ?? 0;
    return { meetups, discussions: (posts?.length ?? 0) - meetups };
  }, [posts]);

  const filtered = !!(type || tag || debouncedQuery);

  return (
    <div className="scrollbar-thin h-full overflow-y-auto">
      <div className="mx-auto max-w-3xl space-y-5 px-4 py-6 sm:px-6">
        <PageHeader
          icon={Radar}
          title="Community"
          subtitle="Evening meetups and session discussions from fellow attendees"
          actions={
            <button type="button" onClick={() => setCreating(true)} className="btn btn-primary">
              <Plus className="h-4 w-4" /> New post
            </button>
          }
        />

        <div className="card space-y-3 p-3">
          <div className="scrollbar-thin flex gap-1 overflow-x-auto rounded-xl bg-slate-100 p-1">
            {FILTERS.map((f) => {
              const active = f.value === type;
              return (
                <button
                  key={f.label}
                  type="button"
                  onClick={() => updateParam('type', f.value)}
                  className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap transition ${
                    active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <f.icon className="h-4 w-4" />
                  {f.label}
                </button>
              );
            })}
          </div>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="input pl-10"
              placeholder="Search posts by keyword, place, author or tag…"
              aria-label="Search posts"
            />
          </div>
          {(tag || filtered) && (
            <div className="flex flex-wrap items-center gap-2 px-1 text-sm text-slate-600">
              {tag && (
                <>
                  <span>Tagged</span>
                  <TagPill tag={tag} active onRemove={() => updateParam('tag', null)} />
                </>
              )}
              {posts && (
                <span className="text-slate-500">
                  {posts.length} {posts.length === 1 ? 'post' : 'posts'}
                  {!type && posts.length > 0 && ` · ${counts.meetups} meetups, ${counts.discussions} discussions`}
                </span>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm ml-auto"
                onClick={() => {
                  setQuery('');
                  setParams({}, { replace: true });
                }}
              >
                <X className="h-3.5 w-3.5" /> Clear
              </button>
            </div>
          )}
        </div>

        {error && <Alert onRetry={() => setAttempt((a) => a + 1)}>{error}</Alert>}
        {!error && posts === null && <LoadingBlock label="Loading posts…" />}
        {posts?.length === 0 && (
          <div className="card">
            {filtered ? (
              <EmptyState icon={SearchX} title="No posts match your filters" description="Try another keyword or category." />
            ) : (
              <EmptyState
                icon={Radar}
                title="No posts yet"
                description="Propose an evening meetup or start a discussion about a session."
                action={
                  <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
                    <Plus className="h-4 w-4" /> Create the first post
                  </button>
                }
              />
            )}
          </div>
        )}

        <div className="space-y-4">
          {posts?.map((post) => (
            <PostCard key={post.id} post={post} onChange={upsert} onDeleted={remove} onTagClick={(t) => updateParam('tag', t)} />
          ))}
        </div>
      </div>

      <CreatePostModal
        open={creating}
        initialType={type ?? 'MEETUP'}
        onClose={() => setCreating(false)}
        onCreated={(post) => setPosts((list) => (list && !list.some((p) => p.id === post.id) ? [post, ...list] : list))}
      />
    </div>
  );
}
