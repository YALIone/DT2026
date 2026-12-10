import { UserRound, Users } from 'lucide-react';
import { NavLink } from 'react-router-dom';

/** Switches between the attendee directory and the user's own profile (Block 1). */
export default function PeopleTabs() {
  const tab = ({ isActive }: { isActive: boolean }) =>
    `inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition ${
      isActive ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
    }`;
  return (
    <div className="inline-flex rounded-xl bg-slate-200/70 p-1">
      <NavLink to="/people" className={tab}>
        <Users className="h-4 w-4" />
        Directory
      </NavLink>
      <NavLink to="/profile" className={tab}>
        <UserRound className="h-4 w-4" />
        My profile
      </NavLink>
    </div>
  );
}
