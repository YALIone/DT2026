import { Building, MessageCircle, UserRoundPen } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCurrentUser } from '../context/AuthContext';
import { useRealtime, useSocketEvent } from '../context/RealtimeContext';
import { api, errorMessage } from '../lib/api';
import { sharedTags } from '../lib/tags';
import type { PublicUser } from '../lib/types';
import Avatar from './Avatar';
import Modal from './Modal';
import TagPill from './TagPill';
import { Alert, LoadingBlock } from './ui';

interface Props {
  userId: string | null;
  onClose: () => void;
}

export default function UserProfileModal({ userId, onClose }: Props) {
  const me = useCurrentUser();
  const { isOnline } = useRealtime();
  const navigate = useNavigate();
  const [user, setUser] = useState<PublicUser | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setUser(null);
    setError(null);
    (userId === me.id ? Promise.resolve({ user: me as PublicUser }) : api.getUser(userId))
      .then(({ user }) => !cancelled && setUser(user))
      .catch((err) => !cancelled && setError(errorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [userId, me, attempt]);

  useSocketEvent<PublicUser>('user:updated', (updated) => {
    if (updated.id === user?.id) setUser(updated);
  });

  const isMe = userId === me.id;
  const shared = user ? sharedTags(user.tags, me.tags) : [];

  const go = (path: string) => {
    onClose();
    navigate(path);
  };

  return (
    <Modal open={userId !== null} onClose={onClose} title="Attendee profile">
      {error && (
        <div className="p-5">
          <Alert onRetry={() => setAttempt((a) => a + 1)}>{error}</Alert>
        </div>
      )}
      {!error && !user && <LoadingBlock label="Loading profile…" />}
      {user && (
        <div className="p-5">
          <div className="flex items-start gap-4">
            <Avatar user={user} size="xl" online={isOnline(user.id)} />
            <div className="min-w-0 pt-1">
              <h3 className="text-lg font-bold text-slate-900">
                {user.name}
                {isMe && <span className="ml-2 text-xs font-medium text-slate-400">(you)</span>}
              </h3>
              <p className="mt-0.5 flex items-start gap-1.5 text-sm text-slate-600">
                <Building className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                {user.affiliation}
              </p>
              <p className={`mt-1 text-xs font-medium ${isOnline(user.id) ? 'text-emerald-600' : 'text-slate-400'}`}>
                {isOnline(user.id) ? '● Online now' : 'Offline'}
              </p>
            </div>
          </div>

          <div className="mt-5">
            <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">About</h4>
            <p className="mt-1.5 text-sm leading-relaxed whitespace-pre-wrap text-slate-700">{user.bio}</p>
          </div>

          <div className="mt-5">
            <h4 className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Expertise & interests</h4>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {user.tags.map((tag) => (
                <TagPill
                  key={tag}
                  tag={tag}
                  active={!isMe && shared.includes(tag)}
                  title="Find attendees with this tag"
                  onClick={() => go(`/people?tag=${encodeURIComponent(tag)}`)}
                />
              ))}
            </div>
            {!isMe && shared.length > 0 && (
              <p className="mt-2 text-xs text-slate-500">
                You share {shared.length} {shared.length === 1 ? 'interest' : 'interests'} (highlighted).
              </p>
            )}
          </div>

          <div className="mt-6 flex gap-2">
            {isMe ? (
              <button type="button" className="btn btn-secondary flex-1" onClick={() => go('/profile')}>
                <UserRoundPen className="h-4 w-4" />
                Edit my profile
              </button>
            ) : (
              <button type="button" className="btn btn-primary flex-1" onClick={() => go(`/messages/${user.id}`)}>
                <MessageCircle className="h-4 w-4" />
                Send Private Message
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
