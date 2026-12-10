import { Globe, MessagesSquare, Users } from 'lucide-react';
import { Fragment, useCallback, useEffect, useState } from 'react';
import Avatar from '../components/Avatar';
import { Composer, DaySeparator, JumpToLatest, TypingDots, useChatScroll } from '../components/chat';
import TagPill from '../components/TagPill';
import { Alert, EmptyState, LoadingBlock, Spinner } from '../components/ui';
import { useCurrentUser } from '../context/AuthContext';
import { useProfileModal } from '../context/ProfileModalContext';
import { emitWithAck, useRealtime, useSocketEvent } from '../context/RealtimeContext';
import { api, errorMessage } from '../lib/api';
import { formatTime, isDifferentDay } from '../lib/format';
import type { GeneralMessage, PublicUser, SocketAck } from '../lib/types';

const GROUP_WINDOW_MS = 5 * 60 * 1000;

export default function GeneralChatPage() {
  const me = useCurrentUser();
  const { socket, connected, onlineUserIds, isOnline } = useRealtime();
  const { openProfile } = useProfileModal();
  const [messages, setMessages] = useState<GeneralMessage[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [typing, setTyping] = useState<Record<string, { name: string; at: number }>>({});
  const scroll = useChatScroll(messages[messages.length - 1]?.id, messages.length);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    api
      .generalMessages()
      .then((data) => {
        if (cancelled) return;
        setMessages(data.messages);
        setHasMore(data.hasMore);
      })
      .catch((err) => !cancelled && setError(errorMessage(err)))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const appendMessage = useCallback((message: GeneralMessage) => {
    setMessages((list) => (list.some((m) => m.id === message.id) ? list : [...list, message]));
  }, []);

  useSocketEvent<GeneralMessage>('general:message', (message) => {
    appendMessage(message);
    setTyping(({ [message.sender.id]: _removed, ...rest }) => rest);
  });

  useSocketEvent<{ userId: string; name: string; isTyping: boolean }>('general:typing', ({ userId, name, isTyping }) => {
    if (userId === me.id) return;
    setTyping((current) => {
      if (isTyping) return { ...current, [userId]: { name, at: Date.now() } };
      const { [userId]: _removed, ...rest } = current;
      return rest;
    });
  });

  useSocketEvent<PublicUser>('user:updated', (user) => {
    setMessages((list) => list.map((m) => (m.sender.id === user.id ? { ...m, sender: user } : m)));
  });

  // Expire typing indicators of people who went quiet without a "stopped typing" event.
  useEffect(() => {
    const id = window.setInterval(() => {
      setTyping((current) => {
        const fresh = Object.entries(current).filter(([, v]) => Date.now() - v.at < 6000);
        return fresh.length === Object.keys(current).length ? current : Object.fromEntries(fresh);
      });
    }, 2000);
    return () => window.clearInterval(id);
  }, []);

  const loadOlder = async () => {
    if (!messages.length || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const data = await api.generalMessages(messages[0].createdAt);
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
    const res = await emitWithAck<SocketAck<GeneralMessage>>(socket, 'general:send', { content });
    if (!res.ok) throw new Error(res.error);
    appendMessage(res.message);
  };

  const typingNames = Object.values(typing).map((t) => t.name.split(' ')[0]);
  const typingText =
    typingNames.length === 0
      ? null
      : typingNames.length === 1
        ? `${typingNames[0]} is typing`
        : typingNames.length === 2
          ? `${typingNames[0]} and ${typingNames[1]} are typing`
          : 'Several people are typing';

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-brand-600 text-white sm:flex">
            <Globe className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">General Conference Chat</h1>
            <p className="text-xs text-slate-500">One room for every attendee. Say hi, share news, ask questions.</p>
          </div>
        </div>
        <div
          className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${
            connected ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
          }`}
        >
          {connected ? (
            <>
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              <Users className="h-3.5 w-3.5" />
              {onlineUserIds.size} online
            </>
          ) : (
            'Reconnecting…'
          )}
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <div ref={scroll.ref} onScroll={scroll.onScroll} className="scrollbar-thin h-full overflow-y-auto px-3 py-4 sm:px-6">
          <div className="mx-auto max-w-4xl">
            {error && (
              <div className="mb-3">
                <Alert onRetry={messages.length ? undefined : () => setAttempt((a) => a + 1)}>{error}</Alert>
              </div>
            )}
            {loading && <LoadingBlock label="Loading chat history…" />}
            {!loading && hasMore && (
              <div className="mb-2 flex justify-center">
                <button type="button" onClick={() => void loadOlder()} disabled={loadingOlder} className="btn btn-secondary btn-sm">
                  {loadingOlder && <Spinner className="h-3.5 w-3.5" />} Load earlier messages
                </button>
              </div>
            )}
            {!loading && !error && messages.length === 0 && (
              <EmptyState icon={MessagesSquare} title="It's quiet in here" description="Be the first to say hello to everyone at the conference!" />
            )}
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const newDay = !prev || isDifferentDay(prev.createdAt, m.createdAt);
              const grouped =
                !newDay &&
                prev?.sender.id === m.sender.id &&
                new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() < GROUP_WINDOW_MS;
              const mine = m.sender.id === me.id;
              return (
                <Fragment key={m.id}>
                  {newDay && <DaySeparator iso={m.createdAt} />}
                  <div className={`group flex gap-3 rounded-xl px-2 hover:bg-white ${grouped ? 'py-0.5' : 'mt-2 py-1.5'}`}>
                    <div className="w-10 shrink-0">
                      {grouped ? (
                        <span className="hidden pt-0.5 text-[10px] text-slate-400 group-hover:block">{formatTime(m.createdAt)}</span>
                      ) : (
                        <button type="button" onClick={() => openProfile(m.sender.id)} aria-label={`View ${m.sender.name}'s profile`}>
                          <Avatar user={m.sender} size="md" online={isOnline(m.sender.id)} />
                        </button>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      {!grouped && (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <button
                            type="button"
                            onClick={() => openProfile(m.sender.id)}
                            className={`text-sm font-semibold hover:underline ${mine ? 'text-brand-700' : 'text-slate-900'}`}
                          >
                            {m.sender.name}
                            {mine && <span className="ml-1 font-normal text-slate-400">(you)</span>}
                          </button>
                          {m.sender.tags.slice(0, 2).map((tag) => (
                            <TagPill
                              key={tag}
                              tag={tag}
                              size="xs"
                              title={`View ${m.sender.name}'s profile`}
                              onClick={() => openProfile(m.sender.id)}
                            />
                          ))}
                          <span className="text-[11px] text-slate-400">{formatTime(m.createdAt)}</span>
                        </div>
                      )}
                      <p className="text-sm leading-relaxed break-words whitespace-pre-wrap text-slate-700">{m.content}</p>
                    </div>
                  </div>
                </Fragment>
              );
            })}
          </div>
        </div>
        {scroll.showJump && <JumpToLatest onClick={scroll.jumpToBottom} />}
      </div>

      <div className="h-6 bg-slate-50 px-6 text-xs text-slate-500" aria-live="polite">
        {typingText && (
          <span className="mx-auto flex max-w-4xl items-center gap-1.5 pt-1">
            <TypingDots /> {typingText}…
          </span>
        )}
      </div>
      <Composer
        placeholder={connected ? 'Message everyone at the conference…' : 'Reconnecting…'}
        disabled={!connected}
        onSend={send}
        onTypingChange={(isTyping) => socket?.emit('general:typing', isTyping)}
      />
    </div>
  );
}
