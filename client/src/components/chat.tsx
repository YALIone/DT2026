import { ArrowDown, ArrowUp } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { formatDayLabel } from '../lib/format';
import { Spinner } from './ui';

const MAX_LENGTH = 2000;

interface ComposerProps {
  placeholder: string;
  onSend: (content: string) => Promise<void>;
  onTypingChange?: (typing: boolean) => void;
  disabled?: boolean;
}

/** Message input: Enter sends, Shift+Enter inserts a newline. Keeps the draft if sending fails. */
export function Composer({ placeholder, onSend, onTypingChange, disabled }: ComposerProps) {
  const [value, setValue] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const typingRef = useRef(false);
  const typingTimer = useRef<number | undefined>(undefined);
  const typingChangeRef = useRef(onTypingChange);
  typingChangeRef.current = onTypingChange;

  const setTyping = (typing: boolean) => {
    if (typingRef.current !== typing) {
      typingRef.current = typing;
      typingChangeRef.current?.(typing);
    }
  };

  useEffect(
    () => () => {
      window.clearTimeout(typingTimer.current);
      if (typingRef.current) typingChangeRef.current?.(false);
    },
    [],
  );

  // Auto-grow up to ~6 lines.
  useLayoutEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [value]);

  const onChange = (next: string) => {
    setValue(next);
    setError(null);
    window.clearTimeout(typingTimer.current);
    if (next.trim()) {
      setTyping(true);
      typingTimer.current = window.setTimeout(() => setTyping(false), 2500);
    } else {
      setTyping(false);
    }
  };

  const submit = async () => {
    const content = value.trim();
    if (!content || sending || disabled) return;
    if (content.length > MAX_LENGTH) {
      setError(`Messages can be at most ${MAX_LENGTH} characters.`);
      return;
    }
    setSending(true);
    window.clearTimeout(typingTimer.current);
    setTyping(false);
    try {
      await onSend(content);
      setValue('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the message');
    } finally {
      setSending(false);
      textareaRef.current?.focus();
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void submit();
    }
  };

  const tooLong = value.length > MAX_LENGTH;

  return (
    <div className="border-t border-line bg-white px-4 py-3 sm:px-6">
      {error && <p className="mb-2 text-xs text-red-600">{error}</p>}
      <div className="flex items-end gap-2">
        <textarea
          ref={textareaRef}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          className={`scrollbar-thin max-h-40 min-h-9 flex-1 resize-none bg-transparent py-2 text-sm outline-none placeholder:text-neutral-400 disabled:text-muted ${
            tooLong ? 'text-red-600' : ''
          }`}
          aria-label="Message"
        />
        <button
          type="button"
          onClick={() => void submit()}
          disabled={!value.trim() || sending || disabled || tooLong}
          className="btn btn-primary h-9 w-9 shrink-0 p-0"
          aria-label="Send message"
        >
          {sending ? <Spinner /> : <ArrowUp className="h-4 w-4" />}
        </button>
      </div>
      {value.length > MAX_LENGTH - 200 && (
        <p className={`mt-1 text-right text-[11px] ${tooLong ? 'text-red-600' : 'text-muted'}`}>
          {value.length}/{MAX_LENGTH}
        </p>
      )}
    </div>
  );
}

export function DaySeparator({ iso }: { iso: string }) {
  return (
    <div className="my-6 flex items-center gap-3 text-xs text-muted">
      <div className="h-px flex-1 bg-line" />
      {formatDayLabel(iso)}
      <div className="h-px flex-1 bg-line" />
    </div>
  );
}

export function JumpToLatest({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="absolute bottom-4 left-1/2 z-10 inline-flex -translate-x-1/2 items-center gap-1 rounded-full border border-line bg-white px-3 py-1 text-xs shadow-sm hover:bg-canvas"
    >
      <ArrowDown className="h-3 w-3" /> New messages
    </button>
  );
}

/**
 * Scroll behaviour for chat lists: stays pinned to the bottom when the reader is already there,
 * shows a "new messages" prompt otherwise, and keeps position steady when older messages are prepended.
 */
export function useChatScroll(lastId: string | undefined, count: number) {
  const ref = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);
  const prependHeight = useRef<number | null>(null);
  const forceNext = useRef(false);
  const prevLast = useRef<string | undefined>(undefined);
  const [showJump, setShowJump] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prependHeight.current !== null) {
      el.scrollTop += el.scrollHeight - prependHeight.current;
      prependHeight.current = null;
    } else if (lastId !== prevLast.current) {
      if (prevLast.current === undefined || nearBottom.current || forceNext.current) {
        el.scrollTop = el.scrollHeight;
        setShowJump(false);
      } else {
        setShowJump(true);
      }
      forceNext.current = false;
    }
    prevLast.current = lastId;
  }, [lastId, count]);

  return {
    ref,
    showJump,
    onScroll: () => {
      const el = ref.current;
      if (!el) return;
      nearBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
      if (nearBottom.current) setShowJump(false);
    },
    /** Call right before prepending older messages. */
    preservePosition: () => {
      prependHeight.current = ref.current?.scrollHeight ?? null;
    },
    /** The next appended message scrolls into view even if the reader scrolled up (their own messages). */
    stickNext: () => {
      forceNext.current = true;
    },
    jumpToBottom: () => {
      ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: 'smooth' });
      setShowJump(false);
    },
  };
}

export function TypingDots() {
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[0, 150, 300].map((delay) => (
        <span key={delay} className="h-1 w-1 animate-bounce rounded-full bg-current" style={{ animationDelay: `${delay}ms` }} />
      ))}
    </span>
  );
}
