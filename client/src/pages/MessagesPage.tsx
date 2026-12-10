import { ArrowLeft, Check, CheckCheck, Inbox, MessageCircle, MessageSquarePlus, Search, X } from 'lucide-react';
import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Avatar from '../components/Avatar';
import { Composer, DaySeparator, JumpToLatest, TypingDots, useChatScroll } from '../components/chat';
import TagPill from '../components/TagPill';
import { Alert, EmptyState, LoadingBlock, Spinner } from '../components/ui';
import { useCurrentUser } from '../context/AuthContext';
import { useProfileModal } from '../context/ProfileModalContext';
import { emitWithAck, useRealtime, useSocketEvent } from '../context/RealtimeContext';
import { api, errorMessage } from '../lib/api';
import { formatRelative, formatTime, isDifferentDay } from '../lib/format';
import { useDebouncedValue, useLatest, useTicker } from '../lib/hooks';
import type { Conversation, DirectMessage, PublicUser, SocketAck } from '../lib/types';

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
      <aside
        className={`w-full shrink-0 flex-col border-r border-slate-200 bg-white md:flex md:w-80 lg:w-96 ${
          activeId ? 'hidden' : 'flex'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">Messages</h1>
            <p className="text-xs text-slate-500">Private 1-on-1 conversations</p>
          </div>
          <button
            type="button"
            onClick={() => setComposing((v) => !v)}
            className={`btn btn-sm ${composing ? 'btn-secondary' : 'btn-primary'}`}
          >
            {composing ? <X className="h-4 w-4" /> : <MessageSquarePlus className="h-4 w-4" />}
            {composing ? 'Cancel' : 'New'}
          </button>
        </div>

        {composing ? (
          <NewConversation onPicked={() => setComposing(false)} />
        ) : (
          <div className="scrollbar-thin flex-1 overflow-y-auto">
            {error && (
              <div className="p-4">
                <Alert onRetry={loadConversations}>{error}</Alert>
              </div>
            )}
            {!error && conversations === null && <LoadingBlock label="Loading conversations…" />}
            {conversations?.length === 0 && (
              <EmptyState
                icon={Inbox}
                title="No conversations yet"
                description="Start one from an attendee's profile or with the New button."
                action={
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setComposing(true)}>
                    <MessageSquarePlus className="h-4 w-4" /> New message
                  </button>
                }
              />
            )}
            <ul>
              {conversations?.map((c) => (
                <ConversationRow key={c.user.id} conversation={c} active={c.user.id === activeId} meId={me.id} />
              ))}
            </ul>
          </div>
        )}
      </aside>

      <section className={`min-w-0 flex-1 flex-col bg-slate-50 ${activeId ? 'flex' : 'hidden md:flex'}`}>
        {activeId ? (
          <Thread key={activeId} partnerId={activeId} onRead={markLocalRead} />
        ) : (
          <div className="flex flex-1 items-center justify-center">
            <EmptyState
              icon={MessageCircle}
              title="Select a conversation"
              description="Pick a conversation on the left, or start a new one with any attendee."
            />
          </div>
        )}
      </section>
    </div>
  );
}

function ConversationRow({ conversation: c, active, meId }: { conversation: Conversation; active: boolean; meId: string }) {
  const { isOnline } = useRealtime();
  const mine = c.lastMessage.senderId === meId;
  return (
    <li>
      <Link
        to={`/messages/${c.user.id}`}
        className={`flex items-center gap-3 border-l-4 px-4 py-3 transition ${
          active ? 'border-brand-600 bg-brand-50/70' : 'border-transparent hover:bg-slate-50'
        }`}
      >
        <Avatar user={c.user} size="md" online={isOnline(c.user.id)} />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className={`truncate text-sm ${c.unreadCount ? 'font-bold text-slate-900' : 'font-semibold text-slate-800'}`}>
              {c.user.name}
            </span>
            <span className={`shrink-0 text-[11px] ${c.unreadCount ? 'font-semibold text-brand-600' : 'text-slate-400'}`}>
              {formatRelative(c.lastMessage.createdAt)}
            </span>
          </div>
          <div className="mt-0.5 flex items-center gap-2">
            <p className={`flex-1 truncate text-xs ${c.unreadCount ? 'font-medium text-slate-800' : 'text-slate-500'}`}>
              {mine && <span className="text-slate-400">You: </span>}
              {c.lastMessage.content}
            </p>
            {c.unreadCount > 0 && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[11px] font-bold text-white">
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
      <div className="border-b border-slate-100 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="input pl-10"
            placeholder="Search attendees by name or tag…"
            aria-label="Search attendees"
          />
        </div>
      </div>
      <div className="scrollbar-thin flex-1 overflow-y-auto">
        {error && (
          <div className="p-4">
            <Alert>{error}</Alert>
          </div>
        )}
        {!error && users === null && <LoadingBlock />}
        {users?.length === 0 && <EmptyState icon={Search} title="No attendees found" description="Try another name or tag." />}
        <ul>
          {users?.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                onClick={() => {
                  onPicked();
                  navigate(`/messages/${u.id}`);
                }}
                className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-slate-50"
              >
                <Avatar user={u} size="md" online={isOnline(u.id)} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-slate-900">{u.name}</div>
                  <div className="truncate text-xs text-slate-500">{u.affiliation}</div>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {u.tags.slice(0, 3).map((t) => (
                      <TagPill key={t} tag={t} size="xs" />
                    ))}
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

  if (loading) return <LoadingBlock label="Loading conversation…" />;
  if (!partner) {
    return (
      <div className="p-6">
        <Link to="/messages" className="btn btn-ghost btn-sm mb-4">
          <ArrowLeft className="h-4 w-4" /> Back
        </Link>
        <Alert onRetry={() => setAttempt((a) => a + 1)}>{error ?? 'Could not load this conversation.'}</Alert>
      </div>
    );
  }

  return (
    <>
      <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-3 py-3 sm:px-5">
        <Link to="/messages" className="btn btn-ghost btn-sm p-2 md:hidden" aria-label="Back to conversations">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <button type="button" onClick={() => openProfile(partner.id)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <Avatar user={partner} size="md" online={isOnline(partner.id)} />
          <div className="min-w-0">
            <div className="truncate font-semibold text-slate-900 hover:text-brand-700">{partner.name}</div>
            <div className="truncate text-xs text-slate-500">
              {partnerTyping ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-brand-600">
                  typing <TypingDots />
                </span>
              ) : isOnline(partner.id) ? (
                <span className="text-emerald-600">Online</span>
              ) : (
                partner.affiliation
              )}
            </div>
          </div>
        </button>
        <div className="hidden flex-wrap justify-end gap-1 lg:flex">
          {partner.tags.slice(0, 3).map((t) => (
            <TagPill key={t} tag={t} size="xs" />
          ))}
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <div ref={scroll.ref} onScroll={scroll.onScroll} className="scrollbar-thin h-full overflow-y-auto px-3 py-4 sm:px-6">
          {error && (
            <div className="mb-3">
              <Alert>{error}</Alert>
            </div>
          )}
          {hasMore && (
            <div className="mb-2 flex justify-center">
              <button type="button" onClick={() => void loadOlder()} disabled={loadingOlder} className="btn btn-secondary btn-sm">
                {loadingOlder && <Spinner className="h-3.5 w-3.5" />} Load earlier messages
              </button>
            </div>
          )}
          {messages.length === 0 && (
            <EmptyState
              icon={MessageCircle}
              title={`Say hello to ${partner.name.split(' ')[0]}`}
              description="This is the beginning of your private conversation."
            />
          )}
          {messages.map((m, i) => {
            const mine = m.senderId === me.id;
            const prev = messages[i - 1];
            const newDay = !prev || isDifferentDay(prev.createdAt, m.createdAt);
            const grouped = !newDay && prev?.senderId === m.senderId;
            return (
              <Fragment key={m.id}>
                {newDay && <DaySeparator iso={m.createdAt} />}
                <div className={`flex ${mine ? 'justify-end' : 'justify-start'} ${grouped ? 'mt-1' : 'mt-3'}`}>
                  <div className={`max-w-[85%] sm:max-w-[70%] ${mine ? 'items-end' : 'items-start'} flex flex-col`}>
                    <div
                      className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap shadow-sm ${
                        mine ? 'rounded-br-md bg-brand-600 text-white' : 'rounded-bl-md border border-slate-200 bg-white text-slate-800'
                      }`}
                    >
                      {m.content}
                    </div>
                    <div className="mt-1 flex items-center gap-1 px-1 text-[11px] text-slate-400">
                      {formatTime(m.createdAt)}
                      {mine && m.id === lastMine?.id && (
                        <span className="inline-flex items-center gap-0.5">
                          · {m.isRead ? <CheckCheck className="h-3.5 w-3.5 text-brand-500" /> : <Check className="h-3.5 w-3.5" />}
                          {m.isRead ? 'Seen' : 'Sent'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </Fragment>
            );
          })}
        </div>
        {scroll.showJump && <JumpToLatest onClick={scroll.jumpToBottom} />}
      </div>

      <Composer
        placeholder={connected ? `Message ${partner.name}…` : 'Reconnecting…'}
        disabled={!connected}
        onSend={send}
        onTypingChange={(isTyping) => socket?.emit('dm:typing', { to: partnerId, isTyping })}
      />
    </>
  );
}
