import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCurrentUser } from '../context/AuthContext';
import { useRealtime, useSocketEvent } from '../context/RealtimeContext';
import { api, errorMessage } from '../lib/api';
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

  const go = (path: string) => {
    onClose();
    navigate(path);
  };

  return (
    <Modal open={userId !== null} onClose={onClose}>
      {error && (
        <div className="px-6 pt-2 pb-6">
          <Alert onRetry={() => setAttempt((a) => a + 1)}>{error}</Alert>
        </div>
      )}
      {!error && !user && <LoadingBlock />}
      {user && (
        <div className="px-6 pt-1 pb-6">
          <Avatar user={user} size="lg" online={isOnline(user.id)} />
          <h3 className="mt-4 text-lg font-semibold tracking-tight">{user.name}</h3>
          <p className="text-sm text-muted">{user.affiliation}</p>
          <p className="mt-4 text-sm leading-relaxed whitespace-pre-wrap">{user.bio}</p>
          <div className="mt-4 flex flex-wrap gap-1">
            {user.tags.map((tag) => (
              <TagPill key={tag} tag={tag} title="Find people with this tag" onClick={() => go(`/people?tag=${encodeURIComponent(tag)}`)} />
            ))}
          </div>
          <div className="mt-6">
            {isMe ? (
              <button type="button" className="btn btn-secondary w-full" onClick={() => go('/profile')}>
                Edit profile
              </button>
            ) : (
              <button type="button" className="btn btn-primary w-full" onClick={() => go(`/messages/${user.id}`)}>
                Send private message
              </button>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
