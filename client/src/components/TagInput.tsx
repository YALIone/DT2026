import { Plus } from 'lucide-react';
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
  placeholder = 'Type a tag and press Enter',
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
        className={`input flex min-h-11 flex-wrap items-center gap-1.5 py-2 ${invalid ? 'input-error' : ''}`}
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
          placeholder={full ? `Maximum of ${max} tags` : value.length ? 'Add another…' : placeholder}
          className="min-w-32 flex-1 border-0 bg-transparent p-0.5 text-sm outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
        />
      </div>
      {remaining.length > 0 && !full && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs text-slate-500">Suggestions:</span>
          {remaining.map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => commit(tag)}
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-slate-300 px-2.5 py-0.5 text-xs text-slate-600 transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700"
            >
              <Plus className="h-3 w-3" />
              {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
