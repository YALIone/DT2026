import { Send, Trash } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useCurrentUser } from '../context/AuthContext';
import { useProfileModal } from '../context/ProfileModalContext';
import { useSocketEvent } from '../context/RealtimeContext';
import { api, errorMessage } from '../lib/api';
import { formatTimeAgo } from '../lib/format';
import type { Comment, PublicUser } from '../lib/types';
import Avatar from './Avatar';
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
    <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-4">
      {error && <Alert onRetry={() => setAttempt((a) => a + 1)}>{error}</Alert>}
      {!error && comments === null && (
        <div className="flex justify-center py-4">
          <Spinner />
        </div>
      )}
      {comments?.length === 0 && <p className="py-2 text-sm text-slate-500">No comments yet. Start the conversation!</p>}
      <ul className="space-y-3">
        {comments?.map((c) => (
          <li key={c.id} className="group flex gap-3">
            <button type="button" onClick={() => openProfile(c.author.id)} className="shrink-0" aria-label={`View ${c.author.name}`}>
              <Avatar user={c.author} size="sm" />
            </button>
            <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => openProfile(c.author.id)} className="text-sm font-semibold text-slate-900 hover:underline">
                  {c.author.name}
                </button>
                {c.author.id === postAuthorId && (
                  <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 uppercase">Author</span>
                )}
                <span className="text-[11px] text-slate-400">{formatTimeAgo(c.createdAt)}</span>
                {c.author.id === me.id && (
                  <button
                    type="button"
                    onClick={() => void remove(c)}
                    className="ml-auto rounded p-1 text-slate-400 opacity-0 transition group-hover:opacity-100 hover:bg-red-50 hover:text-red-600 focus:opacity-100"
                    aria-label="Delete comment"
                  >
                    <Trash className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <p className="mt-0.5 text-sm break-words whitespace-pre-wrap text-slate-700">{c.content}</p>
            </div>
          </li>
        ))}
      </ul>

      <form onSubmit={submit} className="mt-4 flex items-start gap-3">
        <Avatar user={me} size="sm" />
        <div className="flex-1">
          <div className="flex gap-2">
            <input
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setSendError(null);
              }}
              maxLength={2000}
              className="input py-2"
              placeholder="Write a comment, ask a question or coordinate details…"
              aria-label="Write a comment"
            />
            <button type="submit" disabled={!draft.trim() || sending} className="btn btn-primary px-3" aria-label="Post comment">
              {sending ? <Spinner className="h-4 w-4 text-white" /> : <Send className="h-4 w-4" />}
            </button>
          </div>
          {sendError && <p className="mt-1.5 text-xs font-medium text-red-600">{sendError}</p>}
        </div>
      </form>
    </div>
  );
}
