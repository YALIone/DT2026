import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import UserProfileModal from '../components/UserProfileModal';

interface ProfileModalValue {
  openProfile: (userId: string) => void;
}

const ProfileModalContext = createContext<ProfileModalValue | null>(null);

export function ProfileModalProvider({ children }: { children: ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const openProfile = useCallback((id: string) => setUserId(id), []);
  const value = useMemo(() => ({ openProfile }), [openProfile]);

  return (
    <ProfileModalContext.Provider value={value}>
      {children}
      <UserProfileModal userId={userId} onClose={() => setUserId(null)} />
    </ProfileModalContext.Provider>
  );
}

export function useProfileModal(): ProfileModalValue {
  const ctx = useContext(ProfileModalContext);
  if (!ctx) throw new Error('useProfileModal must be used inside <ProfileModalProvider>');
  return ctx;
}
