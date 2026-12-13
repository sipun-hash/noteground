import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Download, 
    X, 
    Share, 
    PlusSquare, 
    Smartphone, 
    CheckCircle, 
    Sparkles, 
    MoreVertical, 
    Menu, 
    Copy, 
    Check, 
    ChevronRight
} from 'lucide-react';

const InstallPwaPrompt = () => {
    const [deferredPrompt, setDeferredPrompt] = useState(null);
    const [showBanner, setShowBanner] = useState(false);
    const [showGuideModal, setShowGuideModal] = useState(false);
    const [guideTab, setGuideTab] = useState('android'); // 'android' | 'ios' | 'samsung'
    const [isInstalled, setIsInstalled] = useState(false);
    const [copiedLink, setCopiedLink] = useState(false);
    const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 768);

    useEffect(() => {
        // Track mobile vs desktop on resize
        const handleResize = () => {
            setIsMobile(window.innerWidth <= 768);
        };
        window.addEventListener('resize', handleResize);

        // 1. Detect if app is already running in standalone mode (installed)
        const isStandalone = 
            window.matchMedia('(display-mode: standalone)').matches || 
            window.navigator.standalone === true ||
            document.referrer.includes('android-app://');

        if (isStandalone) {
            setIsInstalled(true);
            return () => window.removeEventListener('resize', handleResize);
        }

        // 2. Detect mobile platform
        const userAgent = (window.navigator.userAgent || '').toLowerCase();
        const isIosDevice = /iphone|ipad|ipod/.test(userAgent);
        const isSamsungBrowser = /samsungbrowser/.test(userAgent);

        if (isIosDevice) {
            setGuideTab('ios');
        } else if (isSamsungBrowser) {
            setGuideTab('samsung');
        } else {
            setGuideTab('android');
        }

        // 3. Listen for Chromium PWA install prompt event
        const handleBeforeInstallPrompt = (e) => {
            e.preventDefault();
            setDeferredPrompt(e);
            window.__deferredPwaPrompt = e;
        };

        // 4. Listen for app installed event
        const handleAppInstalled = () => {
            setIsInstalled(true);
            setShowBanner(false);
            setShowGuideModal(false);
            setDeferredPrompt(null);
            window.__deferredPwaPrompt = null;
            console.log('[PWA] Noteground was successfully installed');
        };

        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
        window.addEventListener('appinstalled', handleAppInstalled);

        // 5. Automatic pop-up: ONLY FOR MOBILE DEVICES (Desktop does not show pop-up)
        const dismissed = sessionStorage.getItem('noteground_pwa_dismissed');
        const isMobileScreen = window.innerWidth <= 768;

        if (!dismissed && isMobileScreen) {
            // Display half-screen bottom-sheet pop-up after 3.2 seconds of browsing on mobile
            const timer = setTimeout(() => {
                setShowBanner(true);
            }, 3200);

            return () => {
                clearTimeout(timer);
                window.removeEventListener('resize', handleResize);
                window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
                window.removeEventListener('appinstalled', handleAppInstalled);
            };
        }

        // 6. Register global open handler for Settings or manual triggers
        window.__openPwaInstallPrompt = (mode = 'both') => {
            if (mode === 'shortcut') {
                setShowGuideModal(true);
            } else if (mode === 'install') {
                if (window.__deferredPwaPrompt) {
                    window.__deferredPwaPrompt.prompt();
                    window.__deferredPwaPrompt.userChoice.then((choiceResult) => {
                        if (choiceResult.outcome === 'accepted') {
                            setIsInstalled(true);
                            setShowBanner(false);
                        }
                    });
                } else {
                    setShowGuideModal(true);
                }
            } else {
                setShowBanner(true);
            }
        };

        return () => {
            window.removeEventListener('resize', handleResize);
            window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
            window.removeEventListener('appinstalled', handleAppInstalled);
        };
    }, []);

    // Handle "Install App" click
    const handleInstallClick = async () => {
        if (deferredPrompt) {
            deferredPrompt.prompt();
            const choiceResult = await deferredPrompt.userChoice;
            if (choiceResult.outcome === 'accepted') {
                setIsInstalled(true);
                setShowBanner(false);
                setShowGuideModal(false);
            }
            setDeferredPrompt(null);
            window.__deferredPwaPrompt = null;
        } else {
            // Open guide modal if deferredPrompt is not directly supported (iOS / custom browser)
            setShowBanner(false);
            setShowGuideModal(true);
        }
    };

    // Handle "Add to Home Screen Shortcut" click
    const handleAddShortcutClick = () => {
        setShowBanner(false);
        setShowGuideModal(true);
    };

    const handleDismissBanner = () => {
        setShowBanner(false);
        sessionStorage.setItem('noteground_pwa_dismissed', 'true');
    };

    const handleCopyLink = () => {
        navigator.clipboard.writeText('https://noteground.in');
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
    };

    // If already installed or on desktop device, do not render the automatic pop-up
    if (isInstalled) return null;

    return (
        <>
            {/* ── 1. Mobile Half-Screen Pop-up (Sliding from bottom to top like filter sheet) ── */}
            <AnimatePresence>
                {showBanner && isMobile && (
                    <>
                        {/* Darkened Backdrop Overlay */}
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.25 }}
                            onClick={handleDismissBanner}
                            style={{
                                position: 'fixed',
                                top: 0,
                                left: 0,
                                right: 0,
                                bottom: 0,
                                background: 'rgba(15, 23, 42, 0.45)',
                                backdropFilter: 'blur(3px)',
                                WebkitBackdropFilter: 'blur(3px)',
                                zIndex: 9999
                            }}
                        />

                        {/* Bottom-to-Top Half-Screen Sheet */}
                        <motion.div
                            initial={{ y: '100%' }}
                            animate={{ y: 0 }}
                            exit={{ y: '100%' }}
                            transition={{ type: 'spring', damping: 26, stiffness: 220 }}
                            style={{
                                position: 'fixed',
                                bottom: 0,
                                left: 0,
                                right: 0,
                                width: '100%',
                                maxHeight: '80vh',
                                background: '#ffffff',
                                zIndex: 10000,
                                borderTopLeftRadius: '24px',
                                borderTopRightRadius: '24px',
                                padding: '1.25rem 1.4rem calc(2rem + env(safe-area-inset-bottom, 0px)) 1.4rem',
                                boxShadow: '0 -10px 40px rgba(0, 0, 0, 0.2)',
                                display: 'flex',
                                flexDirection: 'column',
                                boxSizing: 'border-box'
                            }}
                        >
                            {/* Drag / Pull indicator bar */}
                            <div style={{
                                width: '38px',
                                height: '4px',
                                borderRadius: '10px',
                                background: '#cbd5e1',
                                margin: '0 auto 1.25rem',
                                flexShrink: 0
                            }} />

                            {/* Header row */}
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                                    {/* App Logo */}
                                    <div style={{
                                        width: '46px',
                                        height: '46px',
                                        borderRadius: '13px',
                                        overflow: 'hidden',
                                        flexShrink: 0,
                                        background: '#f8fafc',
                                        border: '1px solid rgba(0,0,0,0.06)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        boxShadow: '0 3px 10px rgba(0,0,0,0.08)'
                                    }}>
                                        <img 
                                            src="/pwa-192x192.png" 
                                            alt="Noteground Logo" 
                                            style={{ width: '84%', height: '84%', objectFit: 'contain' }} 
                                        />
                                    </div>

                                    <div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                            <h3 style={{ 
                                                margin: 0, 
                                                fontSize: '1.05rem', 
                                                fontWeight: '800', 
                                                color: '#0f172a',
                                                letterSpacing: '-0.2px'
                                            }}>
                                                Get Noteground
                                            </h3>
                                            <span style={{
                                                background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                                                color: 'white',
                                                fontSize: '0.62rem',
                                                fontWeight: '750',
                                                padding: '1px 7px',
                                                borderRadius: '50px',
                                                letterSpacing: '0.3px',
                                                textTransform: 'uppercase'
                                            }}>
                                                Fast & Free
                                            </span>
                                        </div>
                                        <p style={{ margin: '2px 0 0', fontSize: '0.76rem', color: '#64748b', fontWeight: '500' }}>
                                            Choose how you'd like to use Noteground on your phone:
                                        </p>
                                    </div>
                                </div>

                                <button
                                    onClick={handleDismissBanner}
                                    style={{
                                        background: '#f1f5f9',
                                        border: 'none',
                                        color: '#64748b',
                                        width: '32px',
                                        height: '32px',
                                        borderRadius: '50%',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        cursor: 'pointer',
                                        flexShrink: 0
                                    }}
                                    title="Close"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            {/* Options Stack (Like filter items) */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.25rem' }}>
                                {/* Option 1: Install App */}
                                <div
                                    onClick={handleInstallClick}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        padding: '1rem 1.15rem',
                                        background: '#f8fafc',
                                        borderRadius: '16px',
                                        border: '1.5px solid #e2e8f0',
                                        cursor: 'pointer',
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                                        <div style={{
                                            width: '42px',
                                            height: '42px',
                                            borderRadius: '12px',
                                            background: '#0f172a',
                                            color: '#38bdf8',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0
                                        }}>
                                            <Download size={20} strokeWidth={2.4} />
                                        </div>
                                        <div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <span style={{ fontSize: '0.92rem', fontWeight: '750', color: '#0f172a' }}>
                                                    Install App
                                                </span>
                                                <span style={{ fontSize: '0.62rem', background: '#e0e7ff', color: '#4f46e5', padding: '1px 6px', borderRadius: '50px', fontWeight: '700' }}>
                                                    PWA
                                                </span>
                                            </div>
                                            <p style={{ margin: '2px 0 0', fontSize: '0.74rem', color: '#64748b' }}>
                                                Full standalone app with offline notes & full screen
                                            </p>
                                        </div>
                                    </div>
                                    <ChevronRight size={18} color="#94a3b8" />
                                </div>

                                {/* Option 2: Add to Home Screen Shortcut */}
                                <div
                                    onClick={handleAddShortcutClick}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        padding: '1rem 1.15rem',
                                        background: '#f8fafc',
                                        borderRadius: '16px',
                                        border: '1.5px solid #e2e8f0',
                                        cursor: 'pointer',
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                                        <div style={{
                                            width: '42px',
                                            height: '42px',
                                            borderRadius: '12px',
                                            background: '#e0e7ff',
                                            color: '#4f46e5',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0
                                        }}>
                                            <PlusSquare size={20} strokeWidth={2.4} />
                                        </div>
                                        <div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <span style={{ fontSize: '0.92rem', fontWeight: '750', color: '#0f172a' }}>
                                                    Add to Home Screen Shortcut
                                                </span>
                                                <span style={{ fontSize: '0.62rem', background: '#dcfce7', color: '#16a34a', padding: '1px 6px', borderRadius: '50px', fontWeight: '700' }}>
                                                    SHORTCUT
                                                </span>
                                            </div>
                                            <p style={{ margin: '2px 0 0', fontSize: '0.74rem', color: '#64748b' }}>
                                                Quick 1-tap launcher icon with official high-res logo
                                            </p>
                                        </div>
                                    </div>
                                    <ChevronRight size={18} color="#94a3b8" />
                                </div>
                            </div>

                            {/* Dismiss button */}
                            <button
                                onClick={handleDismissBanner}
                                style={{
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#94a3b8',
                                    fontSize: '0.82rem',
                                    fontWeight: '600',
                                    cursor: 'pointer',
                                    padding: '0.4rem',
                                    textAlign: 'center'
                                }}
                            >
                                Maybe Later
                            </button>
                        </motion.div>
                    </>
                )}
            </AnimatePresence>

            {/* ── 2. Platform-Specific Shortcut Guide Modal ── */}
            <AnimatePresence>
                {showGuideModal && (
                    <div style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(15, 23, 42, 0.65)',
                        backdropFilter: 'blur(8px)',
                        WebkitBackdropFilter: 'blur(8px)',
                        zIndex: 99999,
                        display: 'flex',
                        alignItems: 'flex-end',
                        justifyContent: 'center',
                        padding: '1rem',
                        boxSizing: 'border-box'
                    }}>
                        <motion.div
                            initial={{ opacity: 0, y: 70, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 60, scale: 0.96 }}
                            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
                            style={{
                                background: '#ffffff',
                                width: '100%',
                                maxWidth: '440px',
                                borderRadius: '26px',
                                padding: '1.5rem 1.35rem',
                                boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.3)',
                                position: 'relative',
                                maxHeight: '90vh',
                                overflowY: 'auto',
                                boxSizing: 'border-box'
                            }}
                        >
                            {/* Close button */}
                            <button
                                onClick={() => setShowGuideModal(false)}
                                style={{
                                    position: 'absolute',
                                    top: '1.2rem',
                                    right: '1.2rem',
                                    background: '#f1f5f9',
                                    border: 'none',
                                    width: '32px',
                                    height: '32px',
                                    borderRadius: '50%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                    color: '#64748b',
                                    transition: 'background 0.2s'
                                }}
                            >
                                <X size={16} />
                            </button>

                            {/* Header */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '1.2rem' }}>
                                <div style={{
                                    width: '48px',
                                    height: '48px',
                                    borderRadius: '13px',
                                    overflow: 'hidden',
                                    background: '#f8fafc',
                                    border: '1px solid rgba(0,0,0,0.06)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    boxShadow: '0 3px 10px rgba(0,0,0,0.08)',
                                    flexShrink: 0
                                }}>
                                    <img 
                                        src="/pwa-192x192.png" 
                                        alt="Noteground" 
                                        style={{ width: '84%', height: '84%', objectFit: 'contain' }}
                                    />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '800', color: '#0f172a' }}>
                                        Add to Home Screen
                                    </h3>
                                    <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#64748b' }}>
                                        Quick shortcut with official high-resolution icon
                                    </p>
                                </div>
                            </div>

                            {/* Platform Selector Tabs */}
                            <div style={{
                                display: 'flex',
                                background: '#f1f5f9',
                                padding: '3px',
                                borderRadius: '12px',
                                marginBottom: '1.25rem',
                                gap: '3px'
                            }}>
                                <button
                                    onClick={() => setGuideTab('android')}
                                    style={{
                                        flex: 1,
                                        padding: '0.45rem 0.2rem',
                                        fontSize: '0.74rem',
                                        fontWeight: guideTab === 'android' ? '700' : '500',
                                        color: guideTab === 'android' ? '#0f172a' : '#64748b',
                                        background: guideTab === 'android' ? '#ffffff' : 'transparent',
                                        borderRadius: '9px',
                                        border: 'none',
                                        cursor: 'pointer',
                                        boxShadow: guideTab === 'android' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    Android (Chrome)
                                </button>
                                <button
                                    onClick={() => setGuideTab('ios')}
                                    style={{
                                        flex: 1,
                                        padding: '0.45rem 0.2rem',
                                        fontSize: '0.74rem',
                                        fontWeight: guideTab === 'ios' ? '700' : '500',
                                        color: guideTab === 'ios' ? '#0f172a' : '#64748b',
                                        background: guideTab === 'ios' ? '#ffffff' : 'transparent',
                                        borderRadius: '9px',
                                        border: 'none',
                                        cursor: 'pointer',
                                        boxShadow: guideTab === 'ios' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    iPhone (Safari)
                                </button>
                                <button
                                    onClick={() => setGuideTab('samsung')}
                                    style={{
                                        flex: 1,
                                        padding: '0.45rem 0.2rem',
                                        fontSize: '0.74rem',
                                        fontWeight: guideTab === 'samsung' ? '700' : '500',
                                        color: guideTab === 'samsung' ? '#0f172a' : '#64748b',
                                        background: guideTab === 'samsung' ? '#ffffff' : 'transparent',
                                        borderRadius: '9px',
                                        border: 'none',
                                        cursor: 'pointer',
                                        boxShadow: guideTab === 'samsung' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                                        transition: 'all 0.15s ease'
                                    }}
                                >
                                    Samsung
                                </button>
                            </div>

                            {/* ── Tab Content ── */}
                            {guideTab === 'android' && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.25rem' }}>
                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '12px',
                                        background: '#f8fafc',
                                        padding: '0.75rem 0.95rem',
                                        borderRadius: '14px',
                                        border: '1px solid #e2e8f0'
                                    }}>
                                        <div style={{
                                            width: '34px',
                                            height: '34px',
                                            borderRadius: '10px',
                                            background: '#e0e7ff',
                                            color: '#4f46e5',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0
                                        }}>
                                            <MoreVertical size={18} strokeWidth={2.4} />
                                        </div>
                                        <div style={{ fontSize: '0.82rem', color: '#1e293b', lineHeight: 1.4 }}>
                                            <strong style={{ fontWeight: '700' }}>Step 1:</strong> Tap the <strong>three dots menu (⋮)</strong> at the top right of Chrome.
                                        </div>
                                    </div>

                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '12px',
                                        background: '#f8fafc',
                                        padding: '0.75rem 0.95rem',
                                        borderRadius: '14px',
                                        border: '1px solid #e2e8f0'
                                    }}>
                                        <div style={{
                                            width: '34px',
                                            height: '34px',
                                            borderRadius: '10px',
                                            background: '#e0e7ff',
                                            color: '#4f46e5',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0
                                        }}>
                                            <PlusSquare size={18} strokeWidth={2.4} />
                                        </div>
                                        <div style={{ fontSize: '0.82rem', color: '#1e293b', lineHeight: 1.4 }}>
                                            <strong style={{ fontWeight: '700' }}>Step 2:</strong> Tap <strong>"Add to Home screen"</strong> or <strong>"Install app"</strong>.
                                        </div>
                                    </div>

                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '12px',
                                        background: '#f8fafc',
                                        padding: '0.75rem 0.95rem',
                                        borderRadius: '14px',
                                        border: '1px solid #e2e8f0'
                                    }}>
                                        <div style={{
                                            width: '34px',
                                            height: '34px',
                                            borderRadius: '10px',
                                            background: '#dcfce7',
                                            color: '#16a34a',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0
                                        }}>
                                            <CheckCircle size={18} strokeWidth={2.4} />
                                        </div>
                                        <div style={{ fontSize: '0.82rem', color: '#1e293b', lineHeight: 1.4 }}>
                                            <strong style={{ fontWeight: '700' }}>Step 3:</strong> Tap <strong>"Add"</strong>. The Noteground logo icon will appear on your home screen!
                                        </div>
                                    </div>

                                    {/* Direct trigger if deferredPrompt is ready */}
                                    {deferredPrompt && (
                                        <button
                                            onClick={handleInstallClick}
                                            style={{
                                                background: 'linear-gradient(135deg, #4f46e5, #6366f1)',
                                                color: '#ffffff',
                                                border: 'none',
                                                padding: '0.75rem 1rem',
                                                borderRadius: '14px',
                                                fontSize: '0.84rem',
                                                fontWeight: '700',
                                                cursor: 'pointer',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                gap: '7px',
                                                marginTop: '0.25rem',
                                                boxShadow: '0 4px 14px rgba(79, 70, 229, 0.3)'
                                            }}
                                        >
                                            <Sparkles size={16} />
                                            <span>Add Shortcut Automatically Now</span>
                                        </button>
                                    )}
                                </div>
                            )}

                            {guideTab === 'ios' && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.25rem' }}>
                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '12px',
                                        background: '#f8fafc',
                                        padding: '0.75rem 0.95rem',
                                        borderRadius: '14px',
                                        border: '1px solid #e2e8f0'
                                    }}>
                                        <div style={{
                                            width: '34px',
                                            height: '34px',
                                            borderRadius: '10px',
                                            background: '#e0e7ff',
                                            color: '#4f46e5',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0
                                        }}>
                                            <Share size={18} strokeWidth={2.4} />
                                        </div>
                                        <div style={{ fontSize: '0.82rem', color: '#1e293b', lineHeight: 1.4 }}>
                                            <strong style={{ fontWeight: '700' }}>Step 1:</strong> Tap the <strong>Share button</strong> in Safari's bottom toolbar.
                                        </div>
                                    </div>

                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '12px',
                                        background: '#f8fafc',
                                        padding: '0.75rem 0.95rem',
                                        borderRadius: '14px',
                                        border: '1px solid #e2e8f0'
                                    }}>
                                        <div style={{
                                            width: '34px',
                                            height: '34px',
                                            borderRadius: '10px',
                                            background: '#e0e7ff',
                                            color: '#4f46e5',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0
                                        }}>
                                            <PlusSquare size={18} strokeWidth={2.4} />
                                        </div>
                                        <div style={{ fontSize: '0.82rem', color: '#1e293b', lineHeight: 1.4 }}>
                                            <strong style={{ fontWeight: '700' }}>Step 2:</strong> Scroll down and select <strong>"Add to Home Screen"</strong>.
                                        </div>
                                    </div>

                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '12px',
                                        background: '#f8fafc',
                                        padding: '0.75rem 0.95rem',
                                        borderRadius: '14px',
                                        border: '1px solid #e2e8f0'
                                    }}>
                                        <div style={{
                                            width: '34px',
                                            height: '34px',
                                            borderRadius: '10px',
                                            background: '#dcfce7',
                                            color: '#16a34a',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0
                                        }}>
                                            <CheckCircle size={18} strokeWidth={2.4} />
                                        </div>
                                        <div style={{ fontSize: '0.82rem', color: '#1e293b', lineHeight: 1.4 }}>
                                            <strong style={{ fontWeight: '700' }}>Step 3:</strong> Tap <strong>"Add"</strong> in the top right corner.
                                        </div>
                                    </div>
                                </div>
                            )}

                            {guideTab === 'samsung' && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.25rem' }}>
                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '12px',
                                        background: '#f8fafc',
                                        padding: '0.75rem 0.95rem',
                                        borderRadius: '14px',
                                        border: '1px solid #e2e8f0'
                                    }}>
                                        <div style={{
                                            width: '34px',
                                            height: '34px',
                                            borderRadius: '10px',
                                            background: '#e0e7ff',
                                            color: '#4f46e5',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0
                                        }}>
                                            <Menu size={18} strokeWidth={2.4} />
                                        </div>
                                        <div style={{ fontSize: '0.82rem', color: '#1e293b', lineHeight: 1.4 }}>
                                            <strong style={{ fontWeight: '700' }}>Step 1:</strong> Tap the <strong>Menu icon (☰)</strong> at the bottom right.
                                        </div>
                                    </div>

                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '12px',
                                        background: '#f8fafc',
                                        padding: '0.75rem 0.95rem',
                                        borderRadius: '14px',
                                        border: '1px solid #e2e8f0'
                                    }}>
                                        <div style={{
                                            width: '34px',
                                            height: '34px',
                                            borderRadius: '10px',
                                            background: '#e0e7ff',
                                            color: '#4f46e5',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0
                                        }}>
                                            <PlusSquare size={18} strokeWidth={2.4} />
                                        </div>
                                        <div style={{ fontSize: '0.82rem', color: '#1e293b', lineHeight: 1.4 }}>
                                            <strong style={{ fontWeight: '700' }}>Step 2:</strong> Tap <strong>"+ Add page to"</strong> and select <strong>"Home screen"</strong>.
                                        </div>
                                    </div>

                                    <div style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '12px',
                                        background: '#f8fafc',
                                        padding: '0.75rem 0.95rem',
                                        borderRadius: '14px',
                                        border: '1px solid #e2e8f0'
                                    }}>
                                        <div style={{
                                            width: '34px',
                                            height: '34px',
                                            borderRadius: '10px',
                                            background: '#dcfce7',
                                            color: '#16a34a',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            flexShrink: 0
                                        }}>
                                            <CheckCircle size={18} strokeWidth={2.4} />
                                        </div>
                                        <div style={{ fontSize: '0.82rem', color: '#1e293b', lineHeight: 1.4 }}>
                                            <strong style={{ fontWeight: '700' }}>Step 3:</strong> Confirm by tapping <strong>"Add"</strong>.
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Action Buttons: Copy Link & Got it */}
                            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                                <button
                                    onClick={handleCopyLink}
                                    style={{
                                        flex: 1,
                                        padding: '0.7rem',
                                        borderRadius: '50px',
                                        background: '#f1f5f9',
                                        color: '#334155',
                                        border: '1px solid #cbd5e1',
                                        fontSize: '0.82rem',
                                        fontWeight: '600',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '6px'
                                    }}
                                >
                                    {copiedLink ? (
                                        <>
                                            <Check size={15} color="#16a34a" />
                                            <span style={{ color: '#16a34a' }}>Copied!</span>
                                        </>
                                    ) : (
                                        <>
                                            <Copy size={15} />
                                            <span>Copy Link</span>
                                        </>
                                    )}
                                </button>

                                <button
                                    onClick={() => setShowGuideModal(false)}
                                    style={{
                                        flex: 1.3,
                                        padding: '0.7rem',
                                        borderRadius: '50px',
                                        background: '#0f172a',
                                        color: '#ffffff',
                                        border: 'none',
                                        fontSize: '0.84rem',
                                        fontWeight: '700',
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center'
                                    }}
                                >
                                    Got It
                                </button>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </>
    );
};

export default InstallPwaPrompt;
