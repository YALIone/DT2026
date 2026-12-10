import { useState } from 'react';
import { useCurrentUser } from '../context/AuthContext';
import { useProfileModal } from '../context/ProfileModalContext';
import { api, errorMessage } from '../lib/api';
import { formatEventTime, formatTimeAgo, isPast } from '../lib/format';
import type { Post } from '../lib/types';
import CommentsSection from './CommentsSection';
import { TagList } from './TagPill';
import { Spinner } from './ui';

interface Props {
  post: Post;
  onChange: (post: Post) => void;
  onDeleted: (id: string) => void;
  onTagClick: (tag: string) => void;
}

const LONG_BODY = 320;

export default function PostCard({ post, onChange, onDeleted, onTagClick }: Props) {
  const me = useCurrentUser();
  const { openProfile } = useProfileModal();
  const [showComments, setShowComments] = useState(false);
  const [showGoing, setShowGoing] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isMeetup = post.type === 'MEETUP';
  const joined = post.participants.some((p) => p.id === me.id);
  const spotsTaken = post.participants.length;
  const full = post.maxSpots !== null && spotsTaken >= post.maxSpots;
  const past = post.eventTime ? isPast(post.eventTime) : false;
  const isAuthor = post.author.id === me.id;
  const long = post.content.length > LONG_BODY;

  const toggleRsvp = async () => {
    setBusy(true);
    setError(null);
    try {
      const { post: updated } = await api.toggleRsvp(post.id);
      onChange(updated);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm('Delete this post and all its comments?')) return;
    try {
      await api.deletePost(post.id);
      onDeleted(post.id);
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const details = isMeetup
    ? [
        post.eventTime ? formatEventTime(post.eventTime) : null,
        post.location,
        post.maxSpots !== null ? `${spotsTaken}/${post.maxSpots}` : spotsTaken > 0 ? `${spotsTaken} going` : null,
      ].filter(Boolean)
    : [];

  return (
    <article className="py-8">
      <div className="flex items-center gap-1.5 text-xs text-muted">
        <span>{isMeetup ? 'Meetup' : 'Discussion'}</span>
        <span>·</span>
        <button type="button" onClick={() => openProfile(post.author.id)} className="hover:text-ink">
          {post.author.name}
        </button>
        <span>·</span>
        <span>{formatTimeAgo(post.createdAt)}</span>
      </div>

      <h2 className="mt-2 text-base font-semibold tracking-tight">{post.title}</h2>

      {details.length > 0 && <p className={`mt-1 text-sm ${past ? 'text-muted line-through' : 'text-ink'}`}>{details.join(' · ')}</p>}
      {!isMeetup && post.sessionTitle && <p className="mt-1 text-sm text-muted">{post.sessionTitle}</p>}

      <p className={`mt-3 text-sm leading-relaxed whitespace-pre-wrap text-neutral-700 ${long && !expanded ? 'line-clamp-4' : ''}`}>
        {post.content}
      </p>
      {long && (
        <button type="button" onClick={() => setExpanded((v) => !v)} className="link mt-1">
          {expanded ? 'Show less' : 'Show more'}
        </button>
      )}

      {post.tags.length > 0 && (
        <div className="mt-3">
          <TagList tags={post.tags} onTagClick={onTagClick} />
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        {isMeetup && (
          <button
            type="button"
            onClick={() => void toggleRsvp()}
            disabled={busy || (!joined && (full || past))}
            className={`btn ${joined ? 'btn-secondary' : 'btn-primary'}`}
            aria-pressed={joined}
          >
            {busy && <Spinner />}
            {joined ? 'Going' : past ? 'Ended' : full ? 'Full' : 'Join'}
          </button>
        )}
        {isMeetup && spotsTaken > 0 && (
          <button type="button" onClick={() => setShowGoing((v) => !v)} className="link">
            {showGoing ? 'Hide attendees' : "Who's going"}
          </button>
        )}
        <button type="button" onClick={() => setShowComments((v) => !v)} className="link" aria-expanded={showComments}>
          {post.commentCount === 0 ? 'Comment' : `${post.commentCount} ${post.commentCount === 1 ? 'comment' : 'comments'}`}
        </button>
        {isAuthor && (
          <button type="button" onClick={() => void remove()} className="link ml-auto hover:text-red-600">
            Delete
          </button>
        )}
      </div>

      {isMeetup && showGoing && (
        <p className="mt-3 text-sm text-muted">
          {post.participants.map((p, i) => (
            <span key={p.id}>
              {i > 0 && ', '}
              <button type="button" onClick={() => openProfile(p.id)} className="hover:text-ink">
                {p.id === me.id ? 'You' : p.name}
              </button>
            </span>
          ))}
        </p>
      )}

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      {showComments && (
        <CommentsSection
          postId={post.id}
          postAuthorId={post.author.id}
          onCountChange={(commentCount) => onChange({ ...post, commentCount })}
        />
      )}
    </article>
  );
}
