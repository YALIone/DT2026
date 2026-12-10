import { initials } from '../lib/format';

const SIZES = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-14 w-14 text-lg',
  xl: 'h-20 w-20 text-2xl',
} as const;

const DOT_SIZES = {
  xs: 'h-2 w-2',
  sm: 'h-2.5 w-2.5',
  md: 'h-3 w-3',
  lg: 'h-3.5 w-3.5',
  xl: 'h-4 w-4',
} as const;

interface AvatarProps {
  user: { name: string; avatarColor: string };
  size?: keyof typeof SIZES;
  online?: boolean;
  className?: string;
}

export default function Avatar({ user, size = 'md', online, className = '' }: AvatarProps) {
  return (
    <span className={`relative inline-flex shrink-0 ${className}`}>
      <span
        className={`${SIZES[size]} inline-flex items-center justify-center rounded-full font-semibold text-white ring-2 ring-white select-none`}
        style={{ backgroundColor: user.avatarColor }}
        aria-hidden="true"
      >
        {initials(user.name)}
      </span>
      {online !== undefined && (
        <span
          className={`${DOT_SIZES[size]} absolute right-0 bottom-0 rounded-full ring-2 ring-white ${online ? 'bg-emerald-500' : 'bg-slate-300'}`}
          title={online ? 'Online' : 'Offline'}
        />
      )}
    </span>
  );
}
