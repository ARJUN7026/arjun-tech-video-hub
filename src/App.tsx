import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth, isVerifiedAdminEmail } from './lib/firebase';
import {
  checkIsRegisteredAdmin,
  fetchChannelProfile,
  fetchPublishedVideos,
} from './lib/videoService';
import { updateDocumentMeta } from './lib/share';
import {
  ChannelProfile,
  DEFAULT_CHANNEL_PROFILE,
  DEFAULT_OG_COVER_URL,
  VideoRecord,
} from './types/video';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { HomePage } from './pages/HomePage';
import { WatchPage } from './pages/WatchPage';
import { AdminPage } from './pages/AdminPage';

function getCurrentRoute(): string {
  if (typeof window === 'undefined') return '/';
  const params = new URLSearchParams(window.location.search);
  const queryVideo = params.get('v');
  if (queryVideo) {
    return `/watch/${queryVideo}`;
  }
  return window.location.pathname || '/';
}

export default function App() {
  const [route, setRoute] = useState<string>(getCurrentRoute);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [profile, setProfile] = useState<ChannelProfile>(DEFAULT_CHANNEL_PROFILE);
  const [videos, setVideos] = useState<VideoRecord[]>([]);
  const [loadingVideos, setLoadingVideos] = useState(true);
  const [videosError, setVideosError] = useState<string | null>(null);

  const navigate = useCallback((path: string) => {
    window.history.pushState({}, '', path);
    const cleanPath = path.split('?')[0] || '/';
    setRoute(cleanPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(getCurrentRoute());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser || !currentUser.emailVerified) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }

      if (isVerifiedAdminEmail(currentUser)) {
        setIsAdmin(true);
        setAuthReady(true);
        return;
      }

      const registered = await checkIsRegisteredAdmin(currentUser.uid);
      setIsAdmin(registered);
      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  const loadPublicData = useCallback(async () => {
    setLoadingVideos(true);
    setVideosError(null);
    try {
      const [loadedProfile, loadedVideos] = await Promise.all([
        fetchChannelProfile(),
        fetchPublishedVideos(),
      ]);
      setProfile(loadedProfile);
      setVideos(loadedVideos);
    } catch (err) {
      setVideosError(
        err instanceof Error
          ? err.message
          : 'Unable to load videos right now. Please try again.'
      );
    } finally {
      setLoadingVideos(false);
    }
  }, []);

  useEffect(() => {
    void loadPublicData();
  }, [loadPublicData]);

  // Reset OG metadata when returning to home or admin
  useEffect(() => {
    if (!route.startsWith('/watch/')) {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      updateDocumentMeta({
        title: `${profile.channelName} — VideoLink Hub`,
        description: profile.bioIntro,
        imageUrl: `${origin}${DEFAULT_OG_COVER_URL}`,
        url: `${origin}/`,
      });
    }
  }, [route, profile]);

  const watchMatch = route.match(/^\/watch\/([a-zA-Z0-9_-]+)$/);
  const openUploadFlag =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('upload') === '1';

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
        <Header currentPath={route} isAdmin={isAdmin} onNavigate={navigate} />

        <main>
          {route === '/admin' ? (
            <AdminPage
              user={user}
              authReady={authReady}
              isAdmin={isAdmin}
              profile={profile}
              openUploadInitially={openUploadFlag}
              onProfileUpdated={setProfile}
              onVideosChanged={() => void loadPublicData()}
              onOpenWatch={(id) => navigate(`/watch/${id}`)}
            />
          ) : watchMatch ? (
            <WatchPage
              videoId={watchMatch[1]}
              profile={profile}
              libraryVideos={videos}
              onNavigate={navigate}
              onOpenWatch={(id) => navigate(`/watch/${id}`)}
            />
          ) : (
            <HomePage
              profile={profile}
              videos={videos}
              loading={loadingVideos}
              error={videosError}
              isAdmin={isAdmin}
              onRetry={() => void loadPublicData()}
              onOpenWatch={(id) => navigate(`/watch/${id}`)}
              onNavigate={navigate}
            />
          )}
        </main>

        <footer className="hidden border-t border-slate-200 bg-white py-6 text-xs text-slate-500 md:block">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6">
            <p>
              {profile.channelName} · VideoLink Hub
            </p>
            <div className="flex items-center gap-6">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="hover:text-slate-900"
              >
                Public Library
              </button>
              <button
                type="button"
                onClick={() => navigate('/admin')}
                className="hover:text-slate-900"
              >
                Admin Studio
              </button>
            </div>
          </div>
        </footer>
      </div>
    </ErrorBoundary>
  );
}
