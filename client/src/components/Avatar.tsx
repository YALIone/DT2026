import { initials } from '../lib/format';

const SIZES = {
  xs: 'h-5 w-5 text-[9px]',
  sm: 'h-7 w-7 text-[11px]',
  md: 'h-9 w-9 text-xs',
  lg: 'h-12 w-12 text-sm',
  xl: 'h-16 w-16 text-lg',
} as const;

const DOT_SIZES = {
  xs: 'h-1.5 w-1.5',
  sm: 'h-2 w-2',
  md: 'h-2.5 w-2.5',
  lg: 'h-3 w-3',
  xl: 'h-3 w-3',
} as const;

interface AvatarProps {
  user: { name: string; avatarColor: string };
  size?: keyof typeof SIZES;
  /** Shows a small presence dot when the user is online. */
  online?: boolean;
  className?: string;
}

export default function Avatar({ user, size = 'md', online, className = '' }: AvatarProps) {
  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      <span
        className={`${SIZES[size]} inline-flex items-center justify-center rounded-full font-medium text-white select-none`}
        style={{ backgroundColor: user.avatarColor }}
        aria-hidden="true"
      >
        {initials(user.name)}
      </span>
      {online && (
        <span className={`${DOT_SIZES[size]} absolute right-0 bottom-0 rounded-full bg-emerald-500 ring-2 ring-white`} title="Online" />
      )}
    </span>
  );
}
