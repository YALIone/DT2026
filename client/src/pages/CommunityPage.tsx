import { Search } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CreatePostModal from '../components/CreatePostModal';
import PostCard from '../components/PostCard';
import TagPill from '../components/TagPill';
import { Alert, EmptyState, LoadingBlock, Page, PageHeader } from '../components/ui';
import { useSocketEvent } from '../context/RealtimeContext';
import { api, errorMessage } from '../lib/api';
import { useDebouncedValue, useTicker } from '../lib/hooks';
import type { Post, PostType, PublicUser } from '../lib/types';

const FILTERS: Array<{ value: PostType | undefined; label: string }> = [
  { value: undefined, label: 'All' },
  { value: 'MEETUP', label: 'Evening Integration' },
  { value: 'DISCUSSION', label: 'Conference Discussion' },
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

  const filtered = !!(type || tag || debouncedQuery);

  return (
    <Page width="max-w-2xl">
      <PageHeader
        title="Community"
        actions={
          <button type="button" onClick={() => setCreating(true)} className="btn btn-primary">
            New post
          </button>
        }
      />

      <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-line">
        {FILTERS.map((f) => {
          const active = f.value === type;
          return (
            <button
              key={f.label}
              type="button"
              onClick={() => updateParam('type', f.value)}
              className={`-mb-px border-b py-2.5 text-sm transition ${
                active ? 'border-ink font-medium text-ink' : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex items-center gap-3">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="input pl-9"
            placeholder="Search posts"
            aria-label="Search posts"
          />
        </div>
        {tag && <TagPill tag={tag} active onRemove={() => updateParam('tag', null)} />}
        {filtered && (
          <button
            type="button"
            className="link"
            onClick={() => {
              setQuery('');
              setParams({}, { replace: true });
            }}
          >
            Clear
          </button>
        )}
      </div>

      <div className="mt-2">
        {error && (
          <div className="py-6">
            <Alert onRetry={() => setAttempt((a) => a + 1)}>{error}</Alert>
          </div>
        )}
        {!error && posts === null && <LoadingBlock />}
        {posts?.length === 0 &&
          (filtered ? (
            <EmptyState title="No matching posts" />
          ) : (
            <EmptyState
              title="No posts yet"
              action={
                <button type="button" className="link" onClick={() => setCreating(true)}>
                  Write the first one
                </button>
              }
            />
          ))}

        <div className="divide-y divide-line">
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
    </Page>
  );
}
