import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigationType } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ConfigProvider, useConfig } from './context/ConfigContext';
import { NotesProvider } from './context/NotesContext';
import Navbar from './components/Navbar';
import BottomBar from './components/BottomBar';
import Banner from './components/Banner';
import Home from './pages/Home';
import AuthPage from './pages/AuthPage';
import Upload from './pages/Upload';
import Profile from './pages/Profile';
import NoteDetails from './pages/NoteDetails';
import AdminPanel from './pages/AdminPanel';
import Leaderboard from './pages/Leaderboard';
import Notifications from './pages/Notifications';
import Messages from './pages/Messages';
import ChatRoom from './pages/ChatRoom';
import ManageCredits from './pages/ManageCredits';
import Maintenance from './pages/Maintenance';
import SearchPage from './pages/Search';
import MigrateSlugs from './pages/MigrateSlugs';
import Support from './pages/Support';
import PrivacyPolicy from './pages/PrivacyPolicy';
import Guidelines from './pages/Guidelines';
import Suspended from './pages/Suspended';
import NotFound from './pages/NotFound';
import Activity from './pages/Activity';
import Settings from './pages/Settings';
import Workspace from './pages/Workspace';
import PdfRearrange from './pages/tools/PdfRearrange';
import PdfMerge from './pages/tools/PdfMerge';
import PdfSplit from './pages/tools/PdfSplit';
import PdfToImg from './pages/tools/PdfToImg';
import ImgToPdf from './pages/tools/ImgToPdf';
import Scanner from './pages/tools/Scanner';
import MicroPdf from './pages/tools/MicroPdf';
import ImgCompressor from './pages/tools/ImgCompressor';
import PdfCompressor from './pages/tools/PdfCompressor';

import PdfUnlock from './pages/tools/PdfUnlock';
import PdfProtect from './pages/tools/PdfProtect';
import PdfWatermark from './pages/tools/PdfWatermark';
import Bounties from './pages/Bounties';
import { UniqueLoader } from './components/Feedback';
import ToolErrorBoundary from './components/ToolErrorBoundary';


import HelpButton from './components/HelpButton';
import LiveToast from './components/LiveToast';
import BroadcastModal from './components/BroadcastModal';

// Protected Route Component
const PrivateRoute = ({ children }) => {
  const { currentUser } = useAuth();
  return currentUser ? children : <Navigate to="/login" />;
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
  const [navHidden, setNavHidden] = React.useState(false);
  const [isMobile, setIsMobile] = React.useState(window.innerWidth < 768);
  const lastScrollY = React.useRef(0);
  const scrollTimeout = React.useRef(null);

  React.useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handleScroll = (e) => {
    const currentScrollY = e.currentTarget.scrollTop;
    const delta = currentScrollY - lastScrollY.current;

    // Professional Scroll Rules:
    // 1. Hide on scroll down if past threshold (80px)
    // 2. Show immediately on scroll up
    // 3. Always show near top
    if (delta > 5 && currentScrollY > 80) {
      setNavHidden(true);
    } else if (delta < -10 || currentScrollY < 50) {
      setNavHidden(false);
    }

    lastScrollY.current = currentScrollY;

    // 4. Show when scrolling stops (0.8s delay for cleaner experience)
    if (scrollTimeout.current) clearTimeout(scrollTimeout.current);
    scrollTimeout.current = setTimeout(() => {
      setNavHidden(false);
    }, 800);
  };

  const isAdminPage = location.pathname === '/admin';
  const isSupportPage = location.pathname === '/support';
  const isLoginPage = location.pathname === '/login';
  const isSignUpPage = location.pathname === '/signup';
  const isCreditsPage = location.pathname === '/credits';
  const isNotePage = location.pathname.startsWith('/note/');
  const isPrivacyPage = location.pathname === '/privacy';
  const isGuidelinesPage = location.pathname === '/guidelines';
  const isMessagesPage = location.pathname === '/messages';
  const isChatPage = location.pathname.startsWith('/chat/');
  const isNotificationsPage = location.pathname === '/notifications';
  const isSettingsPage = location.pathname === '/settings';
  const isToolPage = location.pathname.startsWith('/workspace/');

  const hideNav = isAdminPage || isSupportPage || isCreditsPage || isNotePage || isPrivacyPage || isGuidelinesPage || isMessagesPage || isChatPage || isNotificationsPage || isSettingsPage || isToolPage;

  const ADMIN_EMAIL = 'mrsipun476@gmail.com';
  const isActualAdmin = currentUser?.email === ADMIN_EMAIL;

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

  // Global Auth Loader: Prevents "flickering" login page on refresh
  if (loading) {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-main)' }}>
        <UniqueLoader label="Securing session..." />
      </div>
    );
  }

  // Global Config Loader: Prevents race conditions with guest access guards
  if (!config?.configLoaded) {
    return (
      <div style={{ height: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-main)' }}>
        <UniqueLoader label="Syncing config..." />
      </div>
    );
  }

  // Maintenance Mode Guard
  if (config?.maintenanceMode && !isActualAdmin) {
    return <Maintenance />;
  }

  // Guest Access Guard
  if (!config?.allowGuest && !currentUser && !isLoginPage) {
    return <Navigate to="/login" />;
  }

  // Account Suspension Guard (5 Strikes)
  if (userProfile?.reports >= 5 && !isActualAdmin) {
    return <Suspended />;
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
      {!hideNav && <Navbar hidden={navHidden} />}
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
          {children}
        </div>
      </div>
      {!hideNav && <BottomBar hidden={navHidden} />}
      <HelpButton />
      <LiveToast />
      <BroadcastModal />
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
              <Route path="/admin/migrate-slugs" element={<MigrateSlugs />} />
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
                  <PrivateRoute>
                    <AdminPanel />
                  </PrivateRoute>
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
