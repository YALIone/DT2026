import { Globe, LogOut, MessageCircle, Newspaper, Users, type LucideIcon } from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth, useCurrentUser } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import Avatar from './Avatar';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  /** Extra paths that should mark this item as active. */
  match?: string[];
}

const NAV: NavItem[] = [
  { to: '/people', label: 'People', icon: Users, match: ['/profile'] },
  { to: '/messages', label: 'Messages', icon: MessageCircle },
  { to: '/general', label: 'General', icon: Globe },
  { to: '/community', label: 'Community', icon: Newspaper },
];

function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-ink px-1 text-[10px] font-medium text-white">
      {count > 99 ? '99+' : count}
    </span>
  );
}

export default function Layout() {
  const user = useCurrentUser();
  const { logout } = useAuth();
  const { connected, unreadDmCount } = useRealtime();
  const location = useLocation();

  const isActive = (item: NavItem) =>
    [item.to, ...(item.match ?? [])].some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`));

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      {/* Desktop sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-line bg-canvas md:flex">
        <div className="px-5 pt-6 pb-8 text-sm font-semibold tracking-tight">ConfNet</div>
        <nav className="flex-1 space-y-0.5 px-3">
          {NAV.map((item) => {
            const active = isActive(item);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm transition ${
                  active ? 'bg-neutral-200/60 font-medium text-ink' : 'text-muted hover:bg-neutral-100 hover:text-ink'
                }`}
              >
                <item.icon className="h-4 w-4" strokeWidth={1.75} />
                <span className="flex-1">{item.label}</span>
                {item.to === '/messages' && <UnreadBadge count={unreadDmCount} />}
              </NavLink>
            );
          })}
        </nav>
        {!connected && <p className="px-5 pb-2 text-xs text-muted">Reconnecting…</p>}
        <div className="flex items-center gap-1 border-t border-line p-3">
          <NavLink to="/profile" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md p-1.5 hover:bg-neutral-100">
            <Avatar user={user} size="sm" />
            <span className="truncate text-sm">{user.name}</span>
          </NavLink>
          <button type="button" onClick={() => void logout()} className="btn btn-ghost p-1.5" title="Sign out" aria-label="Sign out">
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      </aside>

      {/* Mobile header */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-line px-4 md:hidden">
        <span className="text-sm font-semibold tracking-tight">ConfNet</span>
        <div className="flex items-center gap-1">
          {!connected && <span className="mr-2 text-xs text-muted">Reconnecting…</span>}
          <NavLink to="/profile" className="p-1" aria-label="My profile">
            <Avatar user={user} size="sm" />
          </NavLink>
          <button type="button" onClick={() => void logout()} className="btn btn-ghost p-1.5" aria-label="Sign out">
            <LogOut className="h-4 w-4" strokeWidth={1.75} />
          </button>
        </div>
      </header>

      <main className="min-h-0 min-w-0 flex-1">
        <Outlet />
      </main>

      {/* Mobile bottom navigation */}
      <nav className="grid shrink-0 grid-cols-4 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.map((item) => {
          const active = isActive(item);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] ${active ? 'text-ink' : 'text-muted'}`}
            >
              <item.icon className="h-5 w-5" strokeWidth={active ? 2 : 1.75} />
              {item.label}
              {item.to === '/messages' && unreadDmCount > 0 && (
                <span className="absolute top-1 left-1/2 ml-1">
                  <UnreadBadge count={unreadDmCount} />
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
