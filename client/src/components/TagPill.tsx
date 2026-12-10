import { X } from 'lucide-react';
import type { MouseEvent } from 'react';
import { tagStyle } from '../lib/tags';

interface TagPillProps {
  tag: string;
  size?: 'xs' | 'sm';
  /** Visually emphasized, e.g. a tag the viewer shares or an active filter. */
  active?: boolean;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  onRemove?: () => void;
  title?: string;
}

export default function TagPill({ tag, size = 'sm', active, onClick, onRemove, title }: TagPillProps) {
  const sizing = size === 'xs' ? 'px-2 py-0.5 text-[11px]' : 'px-2.5 py-1 text-xs';
  const colors = active ? 'bg-brand-600 text-white ring-brand-600' : tagStyle(tag);
  const base = `inline-flex max-w-full items-center gap-1 rounded-full font-medium ring-1 ring-inset ${sizing} ${colors}`;

  if (onRemove) {
    return (
      <span className={base}>
        <span className="truncate">{tag}</span>
        <button
          type="button"
          onClick={onRemove}
          className="-mr-1 rounded-full p-0.5 opacity-70 hover:bg-black/10 hover:opacity-100"
          aria-label={`Remove ${tag}`}
        >
          <X className="h-3 w-3" />
        </button>
      </span>
    );
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} title={title} className={`${base} transition hover:brightness-95`}>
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
