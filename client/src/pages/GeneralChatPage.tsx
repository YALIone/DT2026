import { Fragment, useCallback, useEffect, useState } from 'react';
import Avatar from '../components/Avatar';
import { Composer, DaySeparator, JumpToLatest, TypingDots, useChatScroll } from '../components/chat';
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
  const { socket, connected, onlineUserIds } = useRealtime();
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
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5 sm:px-8">
        <h1 className="text-sm font-semibold">General</h1>
        {connected && <span className="text-xs text-muted">{onlineUserIds.size} online</span>}
      </header>

      <div className="relative min-h-0 flex-1">
        <div ref={scroll.ref} onScroll={scroll.onScroll} className="scrollbar-thin h-full overflow-y-auto px-5 py-6 sm:px-8">
          <div className="mx-auto max-w-3xl">
            {error && (
              <div className="mb-4">
                <Alert onRetry={messages.length ? undefined : () => setAttempt((a) => a + 1)}>{error}</Alert>
              </div>
            )}
            {loading && <LoadingBlock />}
            {!loading && hasMore && (
              <div className="mb-4 flex justify-center">
                <button type="button" onClick={() => void loadOlder()} disabled={loadingOlder} className="link inline-flex items-center gap-1.5">
                  {loadingOlder && <Spinner className="h-3 w-3" />} Load earlier
                </button>
              </div>
            )}
            {!loading && !error && messages.length === 0 && <EmptyState title="No messages yet" />}
            {messages.map((m, i) => {
              const prev = messages[i - 1];
              const newDay = !prev || isDifferentDay(prev.createdAt, m.createdAt);
              const grouped =
                !newDay &&
                prev?.sender.id === m.sender.id &&
                new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() < GROUP_WINDOW_MS;
              const primaryTag = m.sender.tags[0];
              return (
                <Fragment key={m.id}>
                  {newDay && <DaySeparator iso={m.createdAt} />}
                  {grouped ? (
                    <p
                      title={formatTime(m.createdAt)}
                      className="pl-11 text-sm leading-relaxed break-words whitespace-pre-wrap"
                    >
                      {m.content}
                    </p>
                  ) : (
                    <div className="mt-5 flex gap-3">
                      <button type="button" onClick={() => openProfile(m.sender.id)} className="shrink-0" aria-label={`View ${m.sender.name}`}>
                        <Avatar user={m.sender} size="sm" />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <button type="button" onClick={() => openProfile(m.sender.id)} className="text-sm font-medium hover:underline">
                            {m.sender.name}
                          </button>
                          {primaryTag && (
                            <button type="button" onClick={() => openProfile(m.sender.id)} className="text-xs text-muted hover:text-ink">
                              {primaryTag}
                            </button>
                          )}
                          <span className="text-xs text-muted">{formatTime(m.createdAt)}</span>
                        </div>
                        <p className="text-sm leading-relaxed break-words whitespace-pre-wrap">{m.content}</p>
                      </div>
                    </div>
                  )}
                </Fragment>
              );
            })}
          </div>
        </div>
        {scroll.showJump && <JumpToLatest onClick={scroll.jumpToBottom} />}
      </div>

      <div className="h-5 px-5 text-xs text-muted sm:px-8" aria-live="polite">
        {typingText && (
          <span className="mx-auto flex max-w-3xl items-center gap-1.5">
            <TypingDots /> {typingText}
          </span>
        )}
      </div>
      <Composer
        placeholder={connected ? 'Message everyone' : 'Reconnecting…'}
        disabled={!connected}
        onSend={send}
        onTypingChange={(isTyping) => socket?.emit('general:typing', isTyping)}
      />
    </div>
  );
}
