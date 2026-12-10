import { X } from 'lucide-react';

interface TagPillProps {
  tag: string;
  /** Selected state, e.g. an active filter. */
  active?: boolean;
  onClick?: () => void;
  onRemove?: () => void;
  title?: string;
}

export default function TagPill({ tag, active, onClick, onRemove, title }: TagPillProps) {
  const base = `inline-flex max-w-full items-center gap-1 rounded px-1.5 py-0.5 text-xs ${
    active ? 'bg-ink text-white' : 'bg-neutral-100 text-neutral-700'
  }`;

  if (onRemove) {
    return (
      <span className={base}>
        <span className="truncate">{tag}</span>
        <button type="button" onClick={onRemove} className="opacity-60 hover:opacity-100" aria-label={`Remove ${tag}`}>
          <X className="h-3 w-3" />
        </button>
      </span>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        title={title}
        className={`${base} transition ${active ? '' : 'hover:bg-neutral-200'}`}
      >
        <span className="truncate">{tag}</span>
      </button>
    );
  }
  return (
    <span className={base} title={title}>
      <span className="truncate">{tag}</span>
    </span>
  );
}

/** A compact row of tags, showing at most `max` followed by "+N". */
export function TagList({ tags, max = 3, onTagClick }: { tags: string[]; max?: number; onTagClick?: (tag: string) => void }) {
  if (tags.length === 0) return null;
  const shown = tags.slice(0, max);
  const hidden = tags.slice(max);
  return (
    <div className="flex flex-wrap items-center gap-1">
      {shown.map((tag) => (
        <TagPill key={tag} tag={tag} onClick={onTagClick ? () => onTagClick(tag) : undefined} />
      ))}
      {hidden.length > 0 && (
        <span className="text-xs text-muted" title={hidden.join(', ')}>
          +{hidden.length}
        </span>
      )}
    </div>
  );
}
