import { useRef, useState, type KeyboardEvent } from 'react';
import { addTag } from '../lib/tags';
import TagPill from './TagPill';

interface TagInputProps {
  id?: string;
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions?: string[];
  max?: number;
  placeholder?: string;
  invalid?: boolean;
}

export default function TagInput({
  id,
  value,
  onChange,
  suggestions = [],
  max = 12,
  placeholder = 'Add a tag and press Enter',
  invalid,
}: TagInputProps) {
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const full = value.length >= max;
  const remaining = suggestions.filter((s) => !value.some((v) => v.toLowerCase() === s.toLowerCase()));

  const commit = (raw = draft) => {
    const next = addTag(value, raw, max);
    if (next !== value) onChange(next);
    setDraft('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Backspace' && !draft && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  return (
    <div>
      <div
        className={`input flex min-h-10 flex-wrap items-center gap-1 py-1.5 ${invalid ? 'input-error' : ''}`}
        onClick={() => inputRef.current?.focus()}
      >
        {value.map((tag) => (
          <TagPill key={tag} tag={tag} onRemove={() => onChange(value.filter((t) => t !== tag))} />
        ))}
        <input
          ref={inputRef}
          id={id}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => draft.trim() && commit()}
          disabled={full}
          maxLength={32}
          placeholder={full ? `Up to ${max} tags` : value.length ? '' : placeholder}
          className="min-w-28 flex-1 border-0 bg-transparent px-0.5 py-0.5 text-sm outline-none placeholder:text-neutral-400 disabled:cursor-not-allowed"
        />
      </div>
      {remaining.length > 0 && !full && (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
          {remaining.map((tag) => (
            <button key={tag} type="button" onClick={() => commit(tag)} className="text-xs text-muted hover:text-ink">
              + {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
