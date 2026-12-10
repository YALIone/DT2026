import { Globe, LogOut, MessageCircle, Radar, Users, WifiOff, type LucideIcon } from 'lucide-react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth, useCurrentUser } from '../context/AuthContext';
import { useRealtime } from '../context/RealtimeContext';
import Avatar from './Avatar';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  /** Extra paths that should mark this item as active. */
  match?: string[];
}

const NAV: NavItem[] = [
  { to: '/people', label: 'Attendees & Profile', shortLabel: 'People', icon: Users, match: ['/profile'] },
  { to: '/messages', label: 'Private Messages', shortLabel: 'Messages', icon: MessageCircle },
  { to: '/general', label: 'General Chat', shortLabel: 'General', icon: Globe },
  { to: '/community', label: 'Community Posts', shortLabel: 'Community', icon: Radar },
];

function Badge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1.5 text-[11px] font-bold text-white">
      {count > 99 ? '99+' : count}
    </span>
  );
}

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <img src="/favicon.svg" alt="" className="h-8 w-8" />
      <div className="leading-tight">
        <div className="text-[15px] font-bold tracking-tight text-slate-900">ConfNet</div>
        <div className="text-[11px] font-medium text-slate-500">Conference Community</div>
      </div>
    </div>
  );
}

export default function Layout() {
  const user = useCurrentUser();
  const { logout } = useAuth();
  const { connected, unreadDmCount, onlineUserIds } = useRealtime();
  const location = useLocation();

  const isActive = (item: NavItem) =>
    [item.to, ...(item.match ?? [])].some((p) => location.pathname === p || location.pathname.startsWith(`${p}/`));

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white md:flex">
        <div className="px-5 pt-5 pb-6">
          <Logo />
        </div>
        <nav className="flex-1 space-y-1 px-3">
          {NAV.map((item) => {
            const active = isActive(item);
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <item.icon className={`h-5 w-5 ${active ? 'text-brand-600' : 'text-slate-400'}`} />
                <span className="flex-1">{item.label}</span>
                {item.to === '/messages' && <Badge count={unreadDmCount} />}
              </NavLink>
            );
          })}
        </nav>
        <div className="mx-3 mb-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
          {connected ? (
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              {onlineUserIds.size} {onlineUserIds.size === 1 ? 'attendee' : 'attendees'} online
            </span>
          ) : (
            <span className="flex items-center gap-1.5 text-amber-600">
              <WifiOff className="h-3.5 w-3.5" /> Reconnecting…
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 border-t border-slate-200 p-3">
          <NavLink to="/profile" className="flex min-w-0 flex-1 items-center gap-3 rounded-xl p-1.5 hover:bg-slate-100">
            <Avatar user={user} size="sm" />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-900">{user.name}</div>
              <div className="truncate text-xs text-slate-500">{user.affiliation}</div>
            </div>
          </NavLink>
          <button type="button" onClick={() => void logout()} className="btn btn-ghost btn-sm p-2" title="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </aside>

      {/* Mobile header */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 md:hidden">
        <Logo />
        <div className="flex items-center gap-1">
          {!connected && <WifiOff className="mr-1 h-4 w-4 text-amber-500" aria-label="Reconnecting" />}
          <NavLink to="/profile" className="rounded-full p-1" aria-label="My profile">
            <Avatar user={user} size="sm" />
          </NavLink>
          <button type="button" onClick={() => void logout()} className="btn btn-ghost btn-sm p-2" aria-label="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="min-h-0 min-w-0 flex-1">
        <Outlet />
      </main>

      {/* Mobile bottom navigation */}
      <nav className="grid shrink-0 grid-cols-4 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
        {NAV.map((item) => {
          const active = isActive(item);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={`relative flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
                active ? 'text-brand-600' : 'text-slate-500'
              }`}
            >
              <item.icon className="h-5 w-5" />
              {item.shortLabel}
              {item.to === '/messages' && unreadDmCount > 0 && (
                <span className="absolute top-1 left-1/2 ml-1.5">
                  <Badge count={unreadDmCount} />
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
