import { useEffect, useState, type FormEvent } from 'react';
import { useCurrentUser } from '../context/AuthContext';
import { useProfileModal } from '../context/ProfileModalContext';
import { useSocketEvent } from '../context/RealtimeContext';
import { api, errorMessage } from '../lib/api';
import { formatTimeAgo } from '../lib/format';
import type { Comment, PublicUser } from '../lib/types';
import { Alert, Spinner } from './ui';

interface Props {
  postId: string;
  postAuthorId: string;
  onCountChange: (count: number) => void;
}

export default function CommentsSection({ postId, postAuthorId, onCountChange }: Props) {
  const me = useCurrentUser();
  const { openProfile } = useProfileModal();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    api
      .comments(postId)
      .then(({ comments }) => !cancelled && setComments(comments))
      .catch((err) => !cancelled && setError(errorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [postId, attempt]);

  useSocketEvent<{ postId: string; comment: Comment }>('post:comment', (event) => {
    if (event.postId !== postId) return;
    setComments((list) => (list && !list.some((c) => c.id === event.comment.id) ? [...list, event.comment] : list));
  });

  useSocketEvent<{ postId: string; commentId: string }>('post:comment-deleted', (event) => {
    if (event.postId !== postId) return;
    setComments((list) => list?.filter((c) => c.id !== event.commentId) ?? list);
  });

  useSocketEvent<PublicUser>('user:updated', (user) => {
    setComments((list) => list?.map((c) => (c.author.id === user.id ? { ...c, author: user } : c)) ?? list);
  });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content) return;
    setSending(true);
    setSendError(null);
    try {
      const { comment, commentCount } = await api.addComment(postId, content);
      setComments((list) => (list && !list.some((c) => c.id === comment.id) ? [...list, comment] : list));
      onCountChange(commentCount);
      setDraft('');
    } catch (err) {
      setSendError(errorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const remove = async (comment: Comment) => {
    if (!window.confirm('Delete this comment?')) return;
    try {
      const { commentCount } = await api.deleteComment(postId, comment.id);
      setComments((list) => list?.filter((c) => c.id !== comment.id) ?? list);
      onCountChange(commentCount);
    } catch (err) {
      setSendError(errorMessage(err));
    }
  };

  return (
    <div className="mt-5 border-l border-line pl-4">
      {error && <Alert onRetry={() => setAttempt((a) => a + 1)}>{error}</Alert>}
      {!error && comments === null && (
        <div className="py-2 text-muted">
          <Spinner />
        </div>
      )}
      <ul className="space-y-4">
        {comments?.map((c) => (
          <li key={c.id} className="group">
            <div className="flex items-baseline gap-2 text-xs text-muted">
              <button type="button" onClick={() => openProfile(c.author.id)} className="text-sm font-medium text-ink hover:underline">
                {c.author.name}
              </button>
              {c.author.id === postAuthorId && <span>author</span>}
              <span>{formatTimeAgo(c.createdAt)}</span>
              {c.author.id === me.id && (
                <button
                  type="button"
                  onClick={() => void remove(c)}
                  className="opacity-0 transition group-hover:opacity-100 hover:text-red-600 focus:opacity-100"
                >
                  Delete
                </button>
              )}
            </div>
            <p className="mt-0.5 text-sm leading-relaxed break-words whitespace-pre-wrap text-neutral-700">{c.content}</p>
          </li>
        ))}
      </ul>

      <form onSubmit={submit} className={comments?.length ? 'mt-4' : ''}>
        <div className="flex items-center gap-2">
          <input
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setSendError(null);
            }}
            maxLength={2000}
            className="input"
            placeholder="Add a comment"
            aria-label="Add a comment"
          />
          <button type="submit" disabled={!draft.trim() || sending} className="btn btn-secondary">
            {sending && <Spinner />}
            Post
          </button>
        </div>
        {sendError && <p className="mt-1.5 text-xs text-red-600">{sendError}</p>}
      </form>
    </div>
  );
}
