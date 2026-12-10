import { NavLink } from 'react-router-dom';

/** Switches between the attendee directory and the user's own profile. */
export default function PeopleTabs() {
  const tab = ({ isActive }: { isActive: boolean }) =>
    `text-sm transition ${isActive ? 'font-medium text-ink' : 'text-muted hover:text-ink'}`;
  return (
    <nav className="flex items-center gap-4">
      <NavLink to="/people" className={tab}>
        Directory
      </NavLink>
      <NavLink to="/profile" className={tab}>
        Profile
      </NavLink>
    </nav>
  );
}
