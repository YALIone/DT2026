import { ArrowLeft, Search, SquarePen, X } from 'lucide-react';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Avatar from '../components/Avatar';
import { Composer, DaySeparator, JumpToLatest, TypingDots, useChatScroll } from '../components/chat';
import { TagList } from '../components/TagPill';
import { Alert, EmptyState, LoadingBlock, Spinner } from '../components/ui';
import { useCurrentUser } from '../context/AuthContext';
import { useProfileModal } from '../context/ProfileModalContext';
import { emitWithAck, useRealtime, useSocketEvent } from '../context/RealtimeContext';
import { api, errorMessage } from '../lib/api';
import { formatRelative, formatTime, isDifferentDay } from '../lib/format';
import { useDebouncedValue, useLatest, useTicker } from '../lib/hooks';
import type { Conversation, DirectMessage, PublicUser, SocketAck } from '../lib/types';

const GROUP_WINDOW_MS = 5 * 60 * 1000;

export default function MessagesPage() {
  const { userId: activeId } = useParams();
  const me = useCurrentUser();
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const activeIdRef = useLatest(activeId);
  const conversationsRef = useLatest(conversations);
  useTicker();

  const loadConversations = useCallback(() => {
    api
      .conversations()
      .then(({ conversations }) => {
        setConversations(conversations);
        setError(null);
      })
      .catch((err) => setError(errorMessage(err)));
  }, []);

  useEffect(loadConversations, [loadConversations]);

  useSocketEvent<DirectMessage>('dm:message', (message) => {
    const partnerId = message.senderId === me.id ? message.receiverId : message.senderId;
    const list = conversationsRef.current;
    if (!list?.some((c) => c.user.id === partnerId)) {
      loadConversations();
      return;
    }
    const incomingElsewhere = message.senderId === partnerId && partnerId !== activeIdRef.current;
    setConversations((current) => {
      if (!current) return current;
      const existing = current.find((c) => c.user.id === partnerId);
      if (!existing) return current;
      const updated = {
        ...existing,
        lastMessage: message,
        unreadCount: incomingElsewhere ? existing.unreadCount + 1 : existing.unreadCount,
      };
      return [updated, ...current.filter((c) => c.user.id !== partnerId)];
    });
  });

  useSocketEvent<PublicUser>('user:updated', (user) => {
    setConversations((list) => list?.map((c) => (c.user.id === user.id ? { ...c, user } : c)) ?? list);
  });

  const markLocalRead = useCallback((partnerId: string) => {
    setConversations((list) => list?.map((c) => (c.user.id === partnerId ? { ...c, unreadCount: 0 } : c)) ?? list);
  }, []);

  return (
    <div className="flex h-full">
      <aside className={`w-full shrink-0 flex-col border-r border-line md:flex md:w-72 lg:w-80 ${activeId ? 'hidden' : 'flex'}`}>
        <div className="flex h-14 items-center justify-between px-5">
          <h1 className="text-sm font-semibold">Messages</h1>
          <button
            type="button"
            onClick={() => setComposing((v) => !v)}
            className="btn btn-ghost -mr-2 p-1.5"
            title={composing ? 'Cancel' : 'New message'}
            aria-label={composing ? 'Cancel' : 'New message'}
          >
            {composing ? <X className="h-4 w-4" /> : <SquarePen className="h-4 w-4" strokeWidth={1.75} />}
          </button>
        </div>

        {composing ? (
          <NewConversation onPicked={() => setComposing(false)} />
        ) : (
          <div className="scrollbar-thin flex-1 overflow-y-auto">
            {error && (
              <div className="px-5 py-4">
                <Alert onRetry={loadConversations}>{error}</Alert>
              </div>
            )}
            {!error && conversations === null && <LoadingBlock />}
            {conversations?.length === 0 && (
              <EmptyState
                title="No conversations"
                action={
                  <button type="button" className="link" onClick={() => setComposing(true)}>
                    Start one
                  </button>
                }
              />
            )}
            <ul className="px-2">
              {conversations?.map((c) => (
                <ConversationRow key={c.user.id} conversation={c} active={c.user.id === activeId} meId={me.id} />
              ))}
            </ul>
          </div>
        )}
      </aside>

      <section className={`min-w-0 flex-1 flex-col ${activeId ? 'flex' : 'hidden md:flex'}`}>
        {activeId ? (
          <Thread key={activeId} partnerId={activeId} onRead={markLocalRead} />
        ) : (
          <div className="flex flex-1 items-center justify-center text-sm text-muted">Select a conversation</div>
        )}
      </section>
    </div>
  );
}

function ConversationRow({ conversation: c, active, meId }: { conversation: Conversation; active: boolean; meId: string }) {
  const { isOnline } = useRealtime();
  const unread = c.unreadCount > 0;
  return (
    <li>
      <Link
        to={`/messages/${c.user.id}`}
        className={`flex items-center gap-3 rounded-md px-3 py-2.5 transition ${active ? 'bg-neutral-100' : 'hover:bg-canvas'}`}
      >
        <Avatar user={c.user} size="md" online={isOnline(c.user.id)} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className={`truncate text-sm ${unread ? 'font-semibold' : ''}`}>{c.user.name}</span>
            <span className="shrink-0 text-xs text-muted">{formatRelative(c.lastMessage.createdAt)}</span>
          </div>
          <div className="flex items-center gap-2">
            <p className={`flex-1 truncate text-sm ${unread ? 'text-ink' : 'text-muted'}`}>
              {c.lastMessage.senderId === meId && 'You: '}
              {c.lastMessage.content}
            </p>
            {unread && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 text-[10px] font-medium text-white">
                {c.unreadCount}
              </span>
            )}
          </div>
        </div>
      </Link>
    </li>
  );
}

function NewConversation({ onPicked }: { onPicked: () => void }) {
  const navigate = useNavigate();
  const { isOnline } = useRealtime();
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query.trim(), 200);
  const [users, setUsers] = useState<PublicUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    api
      .listUsers({ q: debounced })
      .then(({ users }) => !cancelled && setUsers(users))
      .catch((err) => !cancelled && setError(errorMessage(err)));
    return () => {
      cancelled = true;
    };
  }, [debounced]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-4 pb-2">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-neutral-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="input pl-9"
            placeholder="Name or tag"
            aria-label="Search attendees"
          />
        </div>
      </div>
      <div className="scrollbar-thin flex-1 overflow-y-auto px-2">
        {error && (
          <div className="px-3 py-4">
            <Alert>{error}</Alert>
          </div>
        )}
        {!error && users === null && <LoadingBlock />}
        {users?.length === 0 && <EmptyState title="No one found" />}
        <ul>
          {users?.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                onClick={() => {
                  onPicked();
                  navigate(`/messages/${u.id}`);
                }}
                className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left hover:bg-canvas"
              >
                <Avatar user={u} size="md" online={isOnline(u.id)} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{u.name}</div>
                  <div className="mt-1">
                    <TagList tags={u.tags} max={2} />
                  </div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function Thread({ partnerId, onRead }: { partnerId: string; onRead: (partnerId: string) => void }) {
  const me = useCurrentUser();
  const { socket, connected, isOnline } = useRealtime();
  const { openProfile } = useProfileModal();
  const [partner, setPartner] = useState<PublicUser | null>(null);
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const scroll = useChatScroll(messages[messages.length - 1]?.id, messages.length);

  const markRead = useCallback(() => {
    api
      .markRead(partnerId)
      .then(() => onRead(partnerId))
      .catch(() => undefined);
  }, [partnerId, onRead]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .directMessages(partnerId)
      .then((data) => {
        if (cancelled) return;
        setPartner(data.user);
        setMessages(data.messages);
        setHasMore(data.hasMore);
        markRead();
      })
      .catch((err) => !cancelled && setError(errorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [partnerId, attempt, markRead]);

  // Clear a stale typing indicator if the partner disconnects mid-sentence.
  useEffect(() => {
    if (!partnerTyping) return;
    const id = window.setTimeout(() => setPartnerTyping(false), 6000);
    return () => window.clearTimeout(id);
  }, [partnerTyping]);

  const appendMessage = useCallback((message: DirectMessage) => {
    setMessages((list) => (list.some((m) => m.id === message.id) ? list : [...list, message]));
  }, []);

  useSocketEvent<DirectMessage>('dm:message', (message) => {
    const relevant =
      (message.senderId === partnerId && message.receiverId === me.id) ||
      (message.senderId === me.id && message.receiverId === partnerId);
    if (!relevant) return;
    appendMessage(message);
    if (message.senderId === partnerId) {
      setPartnerTyping(false);
      if (document.visibilityState === 'visible') markRead();
    }
  });

  useSocketEvent<{ readerId: string }>('dm:read', ({ readerId }) => {
    if (readerId !== partnerId) return;
    setMessages((list) => list.map((m) => (m.senderId === me.id && !m.isRead ? { ...m, isRead: true } : m)));
  });

  useSocketEvent<{ from: string; isTyping: boolean }>('dm:typing', ({ from, isTyping }) => {
    if (from === partnerId) setPartnerTyping(isTyping);
  });

  useSocketEvent<PublicUser>('user:updated', (user) => {
    if (user.id === partnerId) setPartner(user);
  });

  // Catch up on messages that arrived while the tab was hidden.
  useEffect(() => {
    const onVisible = () => document.visibilityState === 'visible' && markRead();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [markRead]);

  const loadOlder = async () => {
    if (!messages.length || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const data = await api.directMessages(partnerId, messages[0].createdAt);
      scroll.preservePosition();
      setMessages((list) => [...data.messages.filter((m) => !list.some((x) => x.id === m.id)), ...list]);
      setHasMore(data.hasMore);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoadingOlder(false);
    }
  };

  const send = async (content: string) => {
    scroll.stickNext();
    const res = await emitWithAck<SocketAck<DirectMessage>>(socket, 'dm:send', { to: partnerId, content });
    if (!res.ok) throw new Error(res.error);
    appendMessage(res.message);
  };

  const lastMine = [...messages].reverse().find((m) => m.senderId === me.id);

  if (loading) return <LoadingBlock />;
  if (!partner) {
    return (
      <div className="space-y-4 p-6">
        <Link to="/messages" className="link inline-flex items-center gap-1 md:hidden">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <Alert onRetry={() => setAttempt((a) => a + 1)}>{error ?? 'Could not load this conversation.'}</Alert>
      </div>
    );
  }

  return (
    <>
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-3 sm:px-6">
        <Link to="/messages" className="btn btn-ghost p-1.5 md:hidden" aria-label="Back to conversations">
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <button type="button" onClick={() => openProfile(partner.id)} className="flex min-w-0 items-baseline gap-2 text-left">
          <span className="truncate text-sm font-semibold hover:underline">{partner.name}</span>
          {partnerTyping && (
            <span className="inline-flex items-center gap-1 text-xs text-muted">
              typing <TypingDots />
            </span>
          )}
        </button>
      </header>

      <div className="relative min-h-0 flex-1">
        <div ref={scroll.ref} onScroll={scroll.onScroll} className="scrollbar-thin h-full overflow-y-auto px-4 py-6 sm:px-8">
          <div className="mx-auto max-w-2xl">
            {error && (
              <div className="mb-4">
                <Alert>{error}</Alert>
              </div>
            )}
            {hasMore && (
              <div className="mb-4 flex justify-center">
                <button type="button" onClick={() => void loadOlder()} disabled={loadingOlder} className="link inline-flex items-center gap-1.5">
                  {loadingOlder && <Spinner className="h-3 w-3" />} Load earlier
                </button>
              </div>
            )}
            {messages.length === 0 && (
              <div className="py-16 text-center">
                <Avatar user={partner} size="lg" className="mb-3" online={isOnline(partner.id)} />
                <p className="text-sm text-muted">Say hello to {partner.name.split(' ')[0]}.</p>
              </div>
            )}
            {messages.map((m, i) => {
              const mine = m.senderId === me.id;
              const prev = messages[i - 1];
              const next = messages[i + 1];
              const newDay = !prev || isDifferentDay(prev.createdAt, m.createdAt);
              const continues = (a: DirectMessage | undefined, b: DirectMessage | undefined) =>
                !!a &&
                !!b &&
                a.senderId === b.senderId &&
                !isDifferentDay(a.createdAt, b.createdAt) &&
                new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() < GROUP_WINDOW_MS;
              const grouped = !newDay && continues(prev, m);
              const lastInGroup = !continues(m, next);
              return (
                <Fragment key={m.id}>
                  {newDay && <DaySeparator iso={m.createdAt} />}
                  <div className={`flex flex-col ${mine ? 'items-end' : 'items-start'} ${grouped ? 'mt-0.5' : 'mt-4'}`}>
                    <div
                      title={formatTime(m.createdAt)}
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap sm:max-w-[70%] ${
                        mine ? 'bg-ink text-white' : 'bg-neutral-100 text-ink'
                      }`}
                    >
                      {m.content}
                    </div>
                    {lastInGroup && (
                      <span className="mt-1 px-1 text-[11px] text-muted">
                        {formatTime(m.createdAt)}
                        {mine && m.id === lastMine?.id && (m.isRead ? ' · Seen' : ' · Sent')}
                      </span>
                    )}
                  </div>
                </Fragment>
              );
            })}
          </div>
        </div>
        {scroll.showJump && <JumpToLatest onClick={scroll.jumpToBottom} />}
      </div>

      <Composer
        placeholder={connected ? `Message ${partner.name.split(' ')[0]}` : 'Reconnecting…'}
        disabled={!connected}
        onSend={send}
        onTypingChange={(isTyping) => socket?.emit('dm:typing', { to: partnerId, isTyping })}
      />
    </>
  );
}
