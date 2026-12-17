import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigationType, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ConfigProvider, useConfig } from './context/ConfigContext';
import { NotesProvider } from './context/NotesContext';
import Navbar from './components/Navbar';
import BottomBar from './components/BottomBar';
import Banner from './components/Banner';
import Home from './pages/Home';
import AuthPage from './pages/AuthPage';
import NoteDetails from './pages/NoteDetails';
import SearchPage from './pages/Search';
import { subscribeLaunchedPdf } from './services/pdfLaunchHandler';
import RouteSkeleton from './components/Skeleton';
import ToolErrorBoundary from './components/ToolErrorBoundary';
import GlobalErrorBoundary from './components/GlobalErrorBoundary';
import { routeLoaders, scheduleIdlePrefetch } from './routes/routeLoaders';

// Lazy-loaded heavy routes & PDF workspace tools so core feed & NoteDetails stay fast on mobile
const Upload = lazy(routeLoaders['/upload']);
const Profile = lazy(routeLoaders['/profile']);
const AdminPanel = lazy(routeLoaders['/admin']);
const Leaderboard = lazy(routeLoaders['/rank']);
const Notifications = lazy(routeLoaders['/notifications']);
const Messages = lazy(routeLoaders['/messages']);
const ChatRoom = lazy(routeLoaders['/chat']);
const ManageCredits = lazy(routeLoaders['/credits']);
const Maintenance = lazy(routeLoaders['/maintenance']);
const MigrateSlugs = lazy(routeLoaders['/admin/migrate-slugs']);
const Support = lazy(routeLoaders['/support']);
const PrivacyPolicy = lazy(routeLoaders['/privacy']);
const Guidelines = lazy(routeLoaders['/guidelines']);
const Suspended = lazy(routeLoaders['/suspended']);
const NotFound = lazy(routeLoaders['/not-found']);
const Activity = lazy(routeLoaders['/activity']);
const Settings = lazy(routeLoaders['/settings']);
const Bounties = lazy(routeLoaders['/bounties']);
const Workspace = lazy(routeLoaders['/workspace']);
const PdfRearrange = lazy(routeLoaders['/workspace/pdf-rearrange']);
const PdfMerge = lazy(routeLoaders['/workspace/pdf-merge']);
const PdfSplit = lazy(routeLoaders['/workspace/pdf-split']);
const PdfToImg = lazy(routeLoaders['/workspace/pdf-to-img']);
const ImgToPdf = lazy(routeLoaders['/workspace/img-to-pdf']);
const Scanner = lazy(routeLoaders['/workspace/scanner']);
const MicroPdf = lazy(routeLoaders['/workspace/micro-pdf']);
const ImgCompressor = lazy(routeLoaders['/workspace/img-compressor']);
const PdfCompressor = lazy(routeLoaders['/workspace/pdf-compressor']);
const PdfUnlock = lazy(routeLoaders['/workspace/pdf-unlock']);
const PdfProtect = lazy(routeLoaders['/workspace/pdf-protect']);
const PdfWatermark = lazy(routeLoaders['/workspace/pdf-watermark']);
const PdfViewer = lazy(routeLoaders['/workspace/pdf-viewer']);
const PdfCrop = lazy(routeLoaders['/workspace/pdf-crop']);


import HelpButton from './components/HelpButton';
import LiveToast from './components/LiveToast';
import BroadcastModal from './components/BroadcastModal';
import InstallPwaPrompt from './components/InstallPwaPrompt';
import { throttle } from './utils/throttle';
import { isAdminUser } from './utils/adminAuth';

// Protected Route Component
const PrivateRoute = ({ children }) => {
  const { currentUser, emailVerified, loading } = useAuth();
  if (loading) return null;
  if (!currentUser) return <Navigate to="/login" />;
  if (!emailVerified) return <Navigate to="/login?verify=1" replace />;
  return children;
};

// Admin Only Route Component
const AdminRoute = ({ children }) => {
  const { currentUser, loading } = useAuth();
  if (loading) return null;
  if (!currentUser) return <Navigate to="/login" />;
  if (!isAdminUser(currentUser)) return <Navigate to="/" />;
  return children;
};

const RouteSuspenseFallback = () => {
  const { pathname } = useLocation();
  return <RouteSkeleton pathname={pathname} embedded />;
};

const ScrollManager = () => {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();

  // Restore scroll logic (Asynchronous content handling)
  React.useLayoutEffect(() => {
    const container = document.getElementById('main-content');
    if (!container) return;

    // 3. Resets to top on new links, 2. Restores only on POP
    if (navigationType !== 'POP') {
      container.scrollTop = 0;
      return;
    }

    const savedScroll = sessionStorage.getItem(`scroll_${pathname}`);
    if (!savedScroll) return;

    const targetY = parseInt(savedScroll, 10);
    if (isNaN(targetY)) return;

    // Temporarily disable smooth scrolling for instant restoration
    const originalStyle = container.style.scrollBehavior;
    container.style.scrollBehavior = 'auto';

    let isInterrupted = false;
    let observer;
    let timeoutId;
    const abortScroll = () => {
      isInterrupted = true;
      if (observer) observer.disconnect();
      if (timeoutId) clearTimeout(timeoutId);
      container.style.scrollBehavior = originalStyle;
      window.removeEventListener('wheel', abortScroll);
      window.removeEventListener('touchstart', abortScroll);
      window.removeEventListener('mousedown', abortScroll);
    };

    const performScroll = () => {
      if (isInterrupted) return true;
      container.scrollTop = targetY;

      // If we've reached the target or very close, we're done
      if (Math.abs(container.scrollTop - targetY) < 10) {
        abortScroll();
        return true;
      }
      return false;
    };

    // Add listeners to detect manual user intervention
    window.addEventListener('wheel', abortScroll, { passive: true });
    window.addEventListener('touchstart', abortScroll, { passive: true });
    window.addEventListener('mousedown', abortScroll, { passive: true });

    // Try immediately
    if (!performScroll()) {
      // 5. MutationObserver handles async content by watching for layout changes
      observer = new MutationObserver(() => {
        if (performScroll()) observer.disconnect();
      });

      observer.observe(container, {
        childList: true,
        subtree: true,
        attributes: true
      });

      // Safety timeout
      timeoutId = setTimeout(() => {
        performScroll();
        abortScroll();
      }, 2000);
    }

    // 4. Cleanup function
    return () => {
      abortScroll();
    };
  }, [pathname, navigationType]);

  // 1. Save scroll logic (On scroll + On path leave)
  React.useEffect(() => {
    const container = document.getElementById('main-content');
    if (!container) return;

    const saveCurrentPosition = () => {
      // Don't save if we are at the top (to avoid overwriting valid data with 0 during transition)
      if (container.scrollTop > 0) {
        sessionStorage.setItem(`scroll_${pathname}`, container.scrollTop.toString());
      }
    };

    let scrollTimeout;
    const handleScroll = () => {
      if (scrollTimeout) clearTimeout(scrollTimeout);
      scrollTimeout = setTimeout(saveCurrentPosition, 150); // Optimized debounce
    };

    container.addEventListener('scroll', handleScroll, { passive: true });

    // Save on leaving the current path
    return () => {
      container.removeEventListener('scroll', handleScroll);
      if (scrollTimeout) clearTimeout(scrollTimeout);
      saveCurrentPosition(); // Final save on path leave
    };
  }, [pathname]);

  return null;
};


function LogicWrapper({ children }) {
  const config = useConfig();
  const { currentUser, userProfile, loading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  React.useEffect(() => {
    return subscribeLaunchedPdf(() => {
      if (location.pathname !== '/workspace/pdf-viewer') {
        navigate('/workspace/pdf-viewer');
      }
    });
  }, [location.pathname, navigate]);
  const [navHidden, setNavHidden] = React.useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);
  const lastScrollY = React.useRef(0);
  const scrollTimeout = React.useRef(null);

  React.useEffect(() => {
    const handleResize = throttle(() => setIsMobile(window.innerWidth < 768), 150);
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      handleResize.cancel();
    };
  }, []);

  const handleScroll = React.useCallback(
    throttle((e) => {
      const target = e?.currentTarget || e?.target || document.getElementById('main-content');
      if (!target) return;
      const currentScrollY = target.scrollTop ?? 0;
      const delta = currentScrollY - lastScrollY.current;

      // Professional Scroll Rules:
      // 1. Hide on scroll down if past threshold (80px)
      // 2. Show immediately on scroll up
      // 3. Always show near top
      if (delta > 4 && currentScrollY > 36) {
        setNavHidden(true);
      } else if (delta < -10 || currentScrollY < 32) {
        setNavHidden(false);
      }

      lastScrollY.current = currentScrollY;

      // 4. Show when scrolling stops (0.8s delay for cleaner experience)
      if (scrollTimeout.current) clearTimeout(scrollTimeout.current);
      scrollTimeout.current = setTimeout(() => {
        setNavHidden(false);
      }, 800);
    }, 60),
    []
  );

  React.useEffect(() => {
    return () => handleScroll.cancel();
  }, [handleScroll]);

  const isAdminPage = location.pathname.startsWith('/admin');
  const isSupportPage = location.pathname === '/support';
  const isLoginPage = location.pathname === '/login';
  const isSignUpPage = location.pathname === '/signup';
  const isCreditsPage = location.pathname === '/credits';
  const isNotePage = location.pathname.startsWith('/note/') || location.pathname.startsWith('/notes/');
  const isPrivacyPage = location.pathname === '/privacy';
  const isGuidelinesPage = location.pathname === '/guidelines';
  const isMessagesPage = location.pathname === '/messages';
  const isChatPage = location.pathname.startsWith('/chat/');
  const isNotificationsPage = location.pathname === '/notifications';
  const isSettingsPage = location.pathname === '/settings';
  const isToolPage = location.pathname.startsWith('/workspace/');
  const isUploadPage = location.pathname === '/upload';
  const hideNav = isAdminPage || isSupportPage || isCreditsPage || isNotePage || isPrivacyPage || isGuidelinesPage || isMessagesPage || isChatPage || isNotificationsPage || isSettingsPage || isToolPage || isUploadPage;

  const isActualAdmin = isAdminUser(currentUser);

  React.useEffect(() => {
    if (!location.pathname.startsWith('/chat/') && location.pathname !== '/messages') {
      sessionStorage.setItem('last_app_page', location.pathname + location.search);
    }
  }, [location.pathname, location.search]);

  React.useEffect(() => {
    // Apply CSS variables only — title and meta description are managed
    // per-page by react-helmet-async via the <SEO> component.
    if (config?.primaryColor) document.documentElement.style.setProperty('--primary', config.primaryColor);
    if (config?.accentColor) document.documentElement.style.setProperty('--primary-accent', config.accentColor);
    if (config?.bgColor) {
      document.documentElement.style.setProperty('--bg-main', config.bgColor);
      document.documentElement.style.setProperty('--surface', config.bgColor);
    }
  }, [config]);

  // Start route warming immediately on initial mount instead of waiting up to 2s
  // for Firestore config or auth bootstrap on first unauthenticated visit.
  React.useEffect(() => {
    return scheduleIdlePrefetch();
  }, []);

  const isProtectedRoute = (
    isAdminPage ||
    isUploadPage ||
    location.pathname === '/profile' ||
    isNotificationsPage ||
    location.pathname === '/activity' ||
    isMessagesPage ||
    isChatPage ||
    isCreditsPage ||
    isSettingsPage
  );

  // Only block protected/private routes while auth state resolves.
  // Public SEO pages (/, /notes/*, /workspace/*, /bounties, /search, /rank) render immediately,
  // and guest visits to protected routes redirect without waiting for site config/Firestore.
  if (isProtectedRoute && loading) {
    return <RouteSkeleton pathname={location.pathname} />;
  }

  // Maintenance Mode Guard
  if (config?.maintenanceMode && !isActualAdmin) {
    return (
      <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
        <Maintenance />
      </Suspense>
    );
  }

  // Guest Access Guard
  if (!config?.allowGuest && !currentUser && !isLoginPage) {
    return <Navigate to="/login" />;
  }

  // Account Suspension Guard (5 Strikes)
  if (userProfile?.reports >= 5 && !isActualAdmin) {
    return (
      <Suspense fallback={<RouteSkeleton pathname={location.pathname} />}>
        <Suspended />
      </Suspense>
    );
  }


  return (
    <div style={{
      height: '100svh',
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--bg-gradient, var(--bg-main))',
      overflow: 'hidden',
      position: 'relative'
    }}>
      {!hideNav && <Banner />}
      {!hideNav && <Navbar />}
      <div
        id="main-content"
        onScroll={handleScroll}
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          WebkitOverflowScrolling: 'touch',
          position: 'relative',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        <div style={{ flex: 1, paddingBottom: hideNav ? 0 : '80px', paddingTop: hideNav ? 0 : '70px' }}>
          <GlobalErrorBoundary>
            <Suspense fallback={<RouteSuspenseFallback />}>
              {children}
            </Suspense>
          </GlobalErrorBoundary>
        </div>
      </div>
      {!hideNav && <BottomBar hidden={navHidden} />}
      <GlobalErrorBoundary>
        <HelpButton />
        <LiveToast />
        <BroadcastModal />
        <InstallPwaPrompt />
      </GlobalErrorBoundary>
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <ConfigProvider>
        <NotesProvider>
          <Router>
            <ScrollManager />
            <LogicWrapper>
              <Routes>
                <Route path="/" element={<Home />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/bounties" element={<Bounties />} />
              <Route path="/rank" element={<Leaderboard />} />
              <Route path="/login" element={<AuthPage />} />
              <Route path="/admin/migrate-slugs" element={<AdminRoute><MigrateSlugs /></AdminRoute>} />
              <Route path="/notes/:slug" element={<NoteDetails />} />
              <Route path="/note/:id" element={<NoteDetails />} />
              <Route
                path="/upload"
                element={
                  <PrivateRoute>
                    <Upload />
                  </PrivateRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <PrivateRoute>
                    <Profile />
                  </PrivateRoute>
                }
              />
              <Route
                path="/notifications"
                element={
                  <PrivateRoute>
                    <Notifications />
                  </PrivateRoute>
                }
              />
              <Route
                path="/activity"
                element={
                  <PrivateRoute>
                    <Activity />
                  </PrivateRoute>
                }
              />
              <Route
                path="/admin"
                element={
                  <AdminRoute>
                    <AdminPanel />
                  </AdminRoute>
                }
              />
              <Route
                path="/messages"
                element={
                  <PrivateRoute>
                    <Messages />
                  </PrivateRoute>
                }
              />
              <Route
                path="/chat/:roomId"
                element={
                  <PrivateRoute>
                    <ChatRoom />
                  </PrivateRoute>
                }
              />
              <Route
                path="/credits"
                element={
                  <PrivateRoute>
                    <ManageCredits />
                  </PrivateRoute>
                }
              />
              <Route path="/support" element={<Support />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
              <Route path="/guidelines" element={<Guidelines />} />
              <Route
                path="/settings"
                element={
                  <PrivateRoute>
                    <Settings />
                  </PrivateRoute>
                }
              />
              <Route path="/workspace" element={<Workspace />} />
               <Route path="/workspace/pdf-rearrange" element={<ToolErrorBoundary><PdfRearrange /></ToolErrorBoundary>} />
              <Route path="/workspace/pdf-merge" element={<ToolErrorBoundary><PdfMerge /></ToolErrorBoundary>} />
              <Route path="/workspace/pdf-split" element={<ToolErrorBoundary><PdfSplit /></ToolErrorBoundary>} />
              <Route path="/workspace/pdf-to-img" element={<ToolErrorBoundary><PdfToImg /></ToolErrorBoundary>} />
              <Route path="/workspace/img-to-pdf" element={<ToolErrorBoundary><ImgToPdf /></ToolErrorBoundary>} />
              <Route path="/workspace/scanner" element={<ToolErrorBoundary><Scanner /></ToolErrorBoundary>} />
              <Route path="/workspace/micro-pdf" element={<ToolErrorBoundary><MicroPdf /></ToolErrorBoundary>} />
              <Route path="/workspace/img-compressor" element={<ToolErrorBoundary><ImgCompressor /></ToolErrorBoundary>} />
              <Route path="/workspace/pdf-compressor" element={<ToolErrorBoundary><PdfCompressor /></ToolErrorBoundary>} />

              <Route path="/workspace/pdf-unlock" element={<ToolErrorBoundary><PdfUnlock /></ToolErrorBoundary>} />
              <Route path="/workspace/pdf-protect" element={<ToolErrorBoundary><PdfProtect /></ToolErrorBoundary>} />
              <Route path="/workspace/pdf-watermark" element={<ToolErrorBoundary><PdfWatermark /></ToolErrorBoundary>} />
              <Route path="/workspace/pdf-viewer" element={<ToolErrorBoundary><PdfViewer /></ToolErrorBoundary>} />
              <Route path="/workspace/pdf-crop" element={<ToolErrorBoundary><PdfCrop /></ToolErrorBoundary>} />
                <Route path="*" element={<NotFound />} />
              </Routes>

            {/* Spacer for mobile bottom nav */}
            <div style={{ height: '0' }} />
            </LogicWrapper>
          </Router>
        </NotesProvider>
      </ConfigProvider>
    </AuthProvider>
  );
}

export default App;
