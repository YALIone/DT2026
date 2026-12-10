import { Compass } from 'lucide-react';
import type { ReactNode } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import Layout from './components/Layout';
import { EmptyState, Spinner } from './components/ui';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProfileModalProvider } from './context/ProfileModalContext';
import { RealtimeProvider } from './context/RealtimeContext';
import CommunityPage from './pages/CommunityPage';
import GeneralChatPage from './pages/GeneralChatPage';
import LoginPage from './pages/LoginPage';
import MessagesPage from './pages/MessagesPage';
import PeoplePage from './pages/PeoplePage';
import ProfilePage from './pages/ProfilePage';
import RegisterPage from './pages/RegisterPage';

function FullScreenLoader() {
  return (
    <div className="flex h-dvh items-center justify-center">
      <Spinner className="h-8 w-8" />
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <>{children}</>;
}

function PublicOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenLoader />;
  if (user) return <Navigate to="/people" replace />;
  return <>{children}</>;
}

function NotFound() {
  return (
    <div className="flex h-full items-center justify-center">
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="The page you are looking for does not exist."
        action={
          <Link to="/" className="btn btn-primary">
            Back to the app
          </Link>
        }
      />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<PublicOnly><LoginPage /></PublicOnly>} />
          <Route path="/register" element={<PublicOnly><RegisterPage /></PublicOnly>} />
          <Route
            element={
              <RequireAuth>
                <RealtimeProvider>
                  <ProfileModalProvider>
                    <Layout />
                  </ProfileModalProvider>
                </RealtimeProvider>
              </RequireAuth>
            }
          >
            <Route index element={<Navigate to="/people" replace />} />
            <Route path="people" element={<PeoplePage />} />
            <Route path="profile" element={<ProfilePage />} />
            <Route path="messages/:userId?" element={<MessagesPage />} />
            <Route path="general" element={<GeneralChatPage />} />
            <Route path="community" element={<CommunityPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
