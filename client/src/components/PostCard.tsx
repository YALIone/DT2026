import {
  CalendarClock,
  ChevronDown,
  ChevronUp,
  MapPin,
  MessageSquare,
  Moon,
  Presentation,
  Trash,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import { useCurrentUser } from '../context/AuthContext';
import { useProfileModal } from '../context/ProfileModalContext';
import { api, errorMessage } from '../lib/api';
import { formatEventTime, formatTimeAgo, isPast } from '../lib/format';
import type { Post } from '../lib/types';
import Avatar from './Avatar';
import CommentsSection from './CommentsSection';
import TagPill from './TagPill';
import { Spinner } from './ui';

interface Props {
  post: Post;
  onChange: (post: Post) => void;
  onDeleted: (id: string) => void;
  onTagClick: (tag: string) => void;
}

export function PostTypeBadge({ type }: { type: Post['type'] }) {
  return type === 'MEETUP' ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold tracking-wide text-amber-800 uppercase">
      <Moon className="h-3.5 w-3.5" /> Evening Integration
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-1 text-[11px] font-bold tracking-wide text-sky-800 uppercase">
      <Presentation className="h-3.5 w-3.5" /> Session Discussion
    </span>
  );
}

export default function PostCard({ post, onChange, onDeleted, onTagClick }: Props) {
  const me = useCurrentUser();
  const { openProfile } = useProfileModal();
  const [showComments, setShowComments] = useState(false);
  const [showGoing, setShowGoing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isMeetup = post.type === 'MEETUP';
  const joined = post.participants.some((p) => p.id === me.id);
  const spotsTaken = post.participants.length;
  const full = post.maxSpots !== null && spotsTaken >= post.maxSpots;
  const past = post.eventTime ? isPast(post.eventTime) : false;
  const isAuthor = post.author.id === me.id;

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

  return (
    <article className={`card overflow-hidden border-l-4 ${isMeetup ? 'border-l-amber-400' : 'border-l-sky-400'}`}>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <PostTypeBadge type={post.type} />
          {isAuthor && (
            <button type="button" onClick={() => void remove()} className="btn btn-ghost btn-sm -mt-1 -mr-2 p-1.5 text-slate-400 hover:text-red-600" aria-label="Delete post">
              <Trash className="h-4 w-4" />
            </button>
          )}
        </div>

        <h2 className="mt-3 text-lg leading-snug font-bold text-slate-900">{post.title}</h2>

        <button type="button" onClick={() => openProfile(post.author.id)} className="mt-2 flex items-center gap-2 text-left">
          <Avatar user={post.author} size="xs" />
          <span className="text-sm text-slate-600">
            <span className="font-semibold text-slate-800 hover:underline">{post.author.name}</span>
            <span className="text-slate-400"> · {formatTimeAgo(post.createdAt)}</span>
          </span>
        </button>

        {isMeetup && (post.eventTime || post.location || post.maxSpots !== null) && (
          <div className="mt-4 grid gap-2 rounded-xl bg-amber-50/70 p-3 text-sm text-slate-700 sm:grid-cols-3">
            {post.eventTime && (
              <div className={`flex items-center gap-2 ${past ? 'text-slate-400 line-through' : ''}`}>
                <CalendarClock className="h-4 w-4 shrink-0 text-amber-600" />
                {formatEventTime(post.eventTime)}
              </div>
            )}
            {post.location && (
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-amber-600" />
                <span className="truncate" title={post.location}>
                  {post.location}
                </span>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 shrink-0 text-amber-600" />
              {post.maxSpots !== null ? `${spotsTaken} / ${post.maxSpots} going` : `${spotsTaken} going`}
              {full && <span className="rounded-full bg-red-100 px-1.5 text-[10px] font-bold text-red-700 uppercase">Full</span>}
            </div>
          </div>
        )}

        {!isMeetup && post.sessionTitle && (
          <div className="mt-4 flex items-start gap-2 rounded-xl bg-sky-50/70 p-3 text-sm text-sky-900">
            <Presentation className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
            <div>
              <span className="text-xs font-semibold tracking-wide text-sky-700 uppercase">Session</span>
              <div className="font-medium">{post.sessionTitle}</div>
            </div>
          </div>
        )}

        <p className="mt-4 text-sm leading-relaxed whitespace-pre-wrap text-slate-700">{post.content}</p>

        {post.tags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {post.tags.map((tag) => (
              <TagPill key={tag} tag={tag} size="xs" title="Filter the feed by this tag" onClick={() => onTagClick(tag)} />
            ))}
          </div>
        )}

        {isMeetup && (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void toggleRsvp()}
              disabled={busy || (!joined && (full || past))}
              className={`btn ${joined ? 'btn-secondary' : 'btn-primary'}`}
            >
              {busy ? (
                <Spinner className={`h-4 w-4 ${joined ? '' : 'text-white'}`} />
              ) : joined ? (
                <UserCheck className="h-4 w-4 text-emerald-600" />
              ) : (
                <UserPlus className="h-4 w-4" />
              )}
              {joined ? "You're going · Leave" : past ? 'Event has passed' : full ? 'Meetup is full' : 'Join / Sign up'}
            </button>
            {post.participants.length > 0 && (
              <button type="button" onClick={() => setShowGoing((v) => !v)} className="flex items-center gap-2 text-sm text-slate-600 hover:text-slate-900">
                <span className="flex -space-x-2">
                  {post.participants.slice(0, 5).map((p) => (
                    <Avatar key={p.id} user={p} size="xs" />
                  ))}
                </span>
                {showGoing ? 'Hide' : 'See'} who&apos;s going
              </button>
            )}
          </div>
        )}
        {isMeetup && showGoing && (
          <ul className="mt-3 flex flex-wrap gap-2">
            {post.participants.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => openProfile(p.id)}
                  className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-white py-0.5 pr-2.5 pl-0.5 text-xs font-medium text-slate-700 hover:border-brand-300"
                >
                  <Avatar user={p} size="xs" />
                  {p.id === me.id ? 'You' : p.name}
                  {p.id === post.author.id && <span className="text-slate-400">(host)</span>}
                </button>
              </li>
            ))}
          </ul>
        )}

        {error && <p className="mt-3 text-sm font-medium text-red-600">{error}</p>}
      </div>

      <button
        type="button"
        onClick={() => setShowComments((v) => !v)}
        className="flex w-full items-center justify-between border-t border-slate-100 px-5 py-3 text-sm font-medium text-slate-600 hover:bg-slate-50"
        aria-expanded={showComments}
      >
        <span className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4" />
          {post.commentCount} {post.commentCount === 1 ? 'comment' : 'comments'}
        </span>
        {showComments ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>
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
