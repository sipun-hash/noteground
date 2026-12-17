import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Download,
    X,
    Share,
    PlusSquare,
    CheckCircle,
    Sparkles,
    MoreVertical,
    Menu,
    Copy,
    Check,
    ChevronRight
} from 'lucide-react';

const MotionDiv = motion.div;

const detectStandaloneMode = () => {
    if (typeof window === 'undefined') return false;
    return (
        window.matchMedia?.('(display-mode: standalone)')?.matches ||
        window.navigator?.standalone === true ||
        document.referrer?.includes('android-app://')
    );
};

const detectInitialGuideTab = () => {
    if (typeof window === 'undefined') return 'android';
    const userAgent = (window.navigator?.userAgent || '').toLowerCase();
    if (/iphone|ipad|ipod/.test(userAgent)) return 'ios';
    if (/samsungbrowser/.test(userAgent)) return 'samsung';
    return 'android';
};

const GUIDE_TABS = [
    { id: 'android', label: 'Chrome' },
    { id: 'ios', label: 'Safari' },
    { id: 'samsung', label: 'Samsung' }
];

const GUIDE_STEPS = {
    android: [
        {
            icon: MoreVertical,
            tone: 'indigo',
            prefix: 'Tap the menu icon',
            highlight: '(⋮) at top right'
        },
        {
            icon: PlusSquare,
            tone: 'indigo',
            prefix: 'Choose',
            highlight: 'Add to Home screen'
        },
        {
            icon: CheckCircle,
            tone: 'emerald',
            prefix: 'Confirm',
            highlight: 'Install or Add'
        }
    ],
    ios: [
        {
            icon: Share,
            tone: 'indigo',
            prefix: 'Tap',
            highlight: 'Share in Safari bar'
        },
        {
            icon: PlusSquare,
            tone: 'indigo',
            prefix: 'Select',
            highlight: 'Add to Home Screen'
        },
        {
            icon: CheckCircle,
            tone: 'emerald',
            prefix: 'Tap',
            highlight: 'Add at top right'
        }
    ],
    samsung: [
        {
            icon: Menu,
            tone: 'indigo',
            prefix: 'Open browser menu',
            highlight: '(☰) at bottom'
        },
        {
            icon: PlusSquare,
            tone: 'indigo',
            prefix: 'Tap',
            highlight: 'Add page to → Home screen'
        },
        {
            icon: CheckCircle,
            tone: 'emerald',
            prefix: 'Tap',
            highlight: 'Add to save shortcut'
        }
    ]
};

const InstallPwaPrompt = () => {
    const [deferredPrompt, setDeferredPrompt] = useState(null);
    const [showBanner, setShowBanner] = useState(false);
    const [showGuideModal, setShowGuideModal] = useState(false);
    const [guideTab, setGuideTab] = useState(detectInitialGuideTab);
    const [isInstalled, setIsInstalled] = useState(detectStandaloneMode);
    const [copiedLink, setCopiedLink] = useState(false);
    const [isMobile, setIsMobile] = useState(() => typeof window !== 'undefined' && window.innerWidth <= 768);

    useEffect(() => {
        const handleResize = () => {
            setIsMobile(window.innerWidth <= 768);
        };
        window.addEventListener('resize', handleResize);

        if (detectStandaloneMode()) {
            return () => window.removeEventListener('resize', handleResize);
        }

        const handleBeforeInstallPrompt = (e) => {
            e.preventDefault();
            setDeferredPrompt(e);
            window.__deferredPwaPrompt = e;
        };

        const handleAppInstalled = () => {
            setIsInstalled(true);
            setShowBanner(false);
            setShowGuideModal(false);
            setDeferredPrompt(null);
            window.__deferredPwaPrompt = null;
        };

        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
        window.addEventListener('appinstalled', handleAppInstalled);

        // Register global trigger for Settings & manual actions regardless of mobile banner timer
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

        const dismissed = sessionStorage.getItem('noteground_pwa_dismissed');
        const isMobileScreen = window.innerWidth <= 768;
        let timer = null;

        if (!dismissed && isMobileScreen) {
            timer = setTimeout(() => {
                setShowBanner(true);
            }, 3200);
        }

        return () => {
            if (timer) clearTimeout(timer);
            window.removeEventListener('resize', handleResize);
            window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
            window.removeEventListener('appinstalled', handleAppInstalled);
        };
    }, []);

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
            setShowBanner(false);
            setShowGuideModal(true);
        }
    };

    const handleAddShortcutClick = () => {
        setShowBanner(false);
        setShowGuideModal(true);
    };

    const handleDismissBanner = () => {
        setShowBanner(false);
        sessionStorage.setItem('noteground_pwa_dismissed', 'true');
    };

    const handleCopyLink = () => {
        navigator.clipboard?.writeText('https://noteground.in').catch(() => {});
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2000);
    };

    if (isInstalled) return null;

    const activeSteps = GUIDE_STEPS[guideTab] || GUIDE_STEPS.android;

    return (
        <>
            {/* ── Mobile Install Bottom Sheet ── */}
            <AnimatePresence>
                {showBanner && isMobile && (
                    <>
                        <MotionDiv
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.22 }}
                            onClick={handleDismissBanner}
                            style={{
                                position: 'fixed',
                                inset: 0,
                                background: 'rgba(15, 23, 42, 0.36)',
                                backdropFilter: 'blur(4px)',
                                WebkitBackdropFilter: 'blur(4px)',
                                zIndex: 9999
                            }}
                        />

                        <MotionDiv
                            initial={{ y: '100%' }}
                            animate={{ y: 0 }}
                            exit={{ y: '100%' }}
                            drag="y"
                            dragConstraints={{ top: 0, bottom: 180 }}
                            dragElastic={0.16}
                            onDragEnd={(_, info) => {
                                if (info.offset.y > 70 || info.velocity.y > 420) {
                                    handleDismissBanner();
                                }
                            }}
                            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
                            style={{
                                position: 'fixed',
                                bottom: 0,
                                left: 0,
                                right: 0,
                                width: '100%',
                                maxHeight: '78vh',
                                background: '#ffffff',
                                zIndex: 10000,
                                borderTopLeftRadius: '26px',
                                borderTopRightRadius: '26px',
                                borderTop: '1px solid rgba(15, 23, 42, 0.06)',
                                padding: '0.75rem 1.25rem calc(1.35rem + env(safe-area-inset-bottom, 0px))',
                                boxShadow: '0 -14px 40px -12px rgba(15, 23, 42, 0.22)',
                                display: 'flex',
                                flexDirection: 'column',
                                boxSizing: 'border-box'
                            }}
                        >
                            {/* Grab bar */}
                            <div
                                aria-hidden="true"
                                style={{
                                    width: '36px',
                                    height: '4px',
                                    borderRadius: '999px',
                                    background: '#cbd5e1',
                                    margin: '0 auto 1rem',
                                    flexShrink: 0
                                }}
                            />

                            {/* Compact Header */}
                            <div
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '0.75rem',
                                    marginBottom: '1.1rem'
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
                                    <div
                                        style={{
                                            width: '42px',
                                            height: '42px',
                                            borderRadius: '13px',
                                            overflow: 'hidden',
                                            flexShrink: 0,
                                            background: 'linear-gradient(145deg, #f5f3ff, #eef2ff)',
                                            border: '1px solid rgba(99, 102, 241, 0.16)',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center'
                                        }}
                                    >
                                        <img
                                            src="/pwa-192x192.png"
                                            alt="Noteground"
                                            style={{ width: '78%', height: '78%', objectFit: 'contain' }}
                                        />
                                    </div>

                                    <div style={{ minWidth: 0 }}>
                                        <h3
                                            style={{
                                                margin: 0,
                                                fontSize: '1rem',
                                                fontWeight: 650,
                                                color: '#0f172a',
                                                letterSpacing: '-0.02em',
                                                lineHeight: 1.25
                                            }}
                                        >
                                            Get Noteground
                                        </h3>
                                        <p
                                            style={{
                                                margin: '2px 0 0',
                                                fontSize: '0.76rem',
                                                color: '#64748b',
                                                fontWeight: 450,
                                                lineHeight: 1.35,
                                                whiteSpace: 'nowrap',
                                                overflow: 'hidden',
                                                textOverflow: 'ellipsis'
                                            }}
                                        >
                                            Offline notes & instant PDF access
                                        </p>
                                    </div>
                                </div>

                                <button
                                    type="button"
                                    onClick={handleDismissBanner}
                                    aria-label="Dismiss install prompt"
                                    style={{
                                        background: '#f8fafc',
                                        border: '1px solid #e2e8f0',
                                        color: '#64748b',
                                        width: '30px',
                                        height: '30px',
                                        borderRadius: '50%',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        cursor: 'pointer',
                                        flexShrink: 0
                                    }}
                                >
                                    <X size={16} />
                                </button>
                            </div>

                            {/* Options Stack */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem', marginBottom: '0.75rem' }}>
                                <button
                                    type="button"
                                    onClick={handleInstallClick}
                                    style={{
                                        width: '100%',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '0.75rem',
                                        padding: '0.88rem 1rem',
                                        background: 'linear-gradient(135deg, #4f46e5 0%, #6366f1 100%)',
                                        color: '#ffffff',
                                        borderRadius: '16px',
                                        border: 'none',
                                        cursor: 'pointer',
                                        textAlign: 'left',
                                        boxShadow: '0 10px 24px -8px rgba(79, 70, 229, 0.45)'
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', minWidth: 0 }}>
                                        <div
                                            style={{
                                                width: '38px',
                                                height: '38px',
                                                borderRadius: '11px',
                                                background: 'rgba(255, 255, 255, 0.16)',
                                                color: '#ffffff',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                flexShrink: 0
                                            }}
                                        >
                                            <Download size={18} strokeWidth={2.2} />
                                        </div>
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ fontSize: '0.92rem', fontWeight: 600, lineHeight: 1.25 }}>
                                                Install App
                                            </div>
                                            <div
                                                style={{
                                                    marginTop: '2px',
                                                    fontSize: '0.73rem',
                                                    color: 'rgba(255, 255, 255, 0.85)',
                                                    fontWeight: 400
                                                }}
                                            >
                                                Full-screen view with offline library
                                            </div>
                                        </div>
                                    </div>
                                    <ChevronRight size={18} color="rgba(255,255,255,0.8)" style={{ flexShrink: 0 }} />
                                </button>

                                <button
                                    type="button"
                                    onClick={handleAddShortcutClick}
                                    style={{
                                        width: '100%',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '0.75rem',
                                        padding: '0.84rem 1rem',
                                        background: '#f8fafc',
                                        borderRadius: '16px',
                                        border: '1px solid #e2e8f0',
                                        cursor: 'pointer',
                                        textAlign: 'left'
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.8rem', minWidth: 0 }}>
                                        <div
                                            style={{
                                                width: '38px',
                                                height: '38px',
                                                borderRadius: '11px',
                                                background: '#ffffff',
                                                border: '1px solid #e2e8f0',
                                                color: '#4f46e5',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                flexShrink: 0
                                            }}
                                        >
                                            <PlusSquare size={18} strokeWidth={2} />
                                        </div>
                                        <div style={{ minWidth: 0 }}>
                                            <div style={{ fontSize: '0.89rem', fontWeight: 600, color: '#0f172a', lineHeight: 1.25 }}>
                                                Home Screen Shortcut
                                            </div>
                                            <div style={{ marginTop: '2px', fontSize: '0.73rem', color: '#64748b', fontWeight: 400 }}>
                                                Browser steps for Chrome & Safari
                                            </div>
                                        </div>
                                    </div>
                                    <ChevronRight size={18} color="#94a3b8" style={{ flexShrink: 0 }} />
                                </button>
                            </div>

                            {/* Dismiss Action */}
                            <button
                                type="button"
                                onClick={handleDismissBanner}
                                style={{
                                    alignSelf: 'center',
                                    background: 'transparent',
                                    border: 'none',
                                    color: '#64748b',
                                    fontSize: '0.79rem',
                                    fontWeight: 500,
                                    cursor: 'pointer',
                                    padding: '0.45rem 1.1rem',
                                    borderRadius: '999px'
                                }}
                            >
                                Not now
                            </button>
                        </MotionDiv>
                    </>
                )}
            </AnimatePresence>

            {/* ── Platform Shortcut Guide Modal ── */}
            <AnimatePresence>
                {showGuideModal && (
                    <div
                        style={{
                            position: 'fixed',
                            inset: 0,
                            backgroundColor: 'rgba(15, 23, 42, 0.5)',
                            backdropFilter: 'blur(6px)',
                            WebkitBackdropFilter: 'blur(6px)',
                            zIndex: 99999,
                            display: 'flex',
                            alignItems: isMobile ? 'flex-end' : 'center',
                            justifyContent: 'center',
                            padding: isMobile ? '0.65rem' : '1.25rem',
                            boxSizing: 'border-box'
                        }}
                        onClick={() => setShowGuideModal(false)}
                    >
                        <MotionDiv
                            initial={{ opacity: 0, y: 40, scale: 0.97 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 36, scale: 0.97 }}
                            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                            onClick={(e) => e.stopPropagation()}
                            style={{
                                background: '#ffffff',
                                width: '100%',
                                maxWidth: '420px',
                                borderRadius: '24px',
                                border: '1px solid rgba(15, 23, 42, 0.08)',
                                padding: '1.25rem 1.25rem calc(1.25rem + env(safe-area-inset-bottom, 0px))',
                                boxShadow: '0 24px 56px -16px rgba(15, 23, 42, 0.28)',
                                position: 'relative',
                                maxHeight: '88vh',
                                overflowY: 'auto',
                                boxSizing: 'border-box'
                            }}
                        >
                            {/* Close */}
                            <button
                                type="button"
                                onClick={() => setShowGuideModal(false)}
                                aria-label="Close guide"
                                style={{
                                    position: 'absolute',
                                    top: '1rem',
                                    right: '1rem',
                                    background: '#f8fafc',
                                    border: '1px solid #e2e8f0',
                                    width: '30px',
                                    height: '30px',
                                    borderRadius: '50%',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    cursor: 'pointer',
                                    color: '#64748b'
                                }}
                            >
                                <X size={15} />
                            </button>

                            {/* Header */}
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', paddingRight: '2rem' }}>
                                <div
                                    style={{
                                        width: '40px',
                                        height: '40px',
                                        borderRadius: '12px',
                                        overflow: 'hidden',
                                        background: 'linear-gradient(145deg, #f5f3ff, #eef2ff)',
                                        border: '1px solid rgba(99, 102, 241, 0.16)',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        flexShrink: 0
                                    }}
                                >
                                    <img
                                        src="/pwa-192x192.png"
                                        alt="Noteground"
                                        style={{ width: '78%', height: '78%', objectFit: 'contain' }}
                                    />
                                </div>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 650, color: '#0f172a', letterSpacing: '-0.02em' }}>
                                        Add to Home Screen
                                    </h3>
                                    <p style={{ margin: '2px 0 0', fontSize: '0.74rem', color: '#64748b', fontWeight: 450 }}>
                                        Follow 3 quick steps for your browser
                                    </p>
                                </div>
                            </div>

                            {/* Platform Switcher */}
                            <div
                                style={{
                                    display: 'flex',
                                    background: '#f1f5f9',
                                    padding: '3px',
                                    borderRadius: '11px',
                                    marginBottom: '1rem',
                                    gap: '3px'
                                }}
                            >
                                {GUIDE_TABS.map((tab) => {
                                    const active = guideTab === tab.id;
                                    return (
                                        <button
                                            key={tab.id}
                                            type="button"
                                            onClick={() => setGuideTab(tab.id)}
                                            style={{
                                                flex: 1,
                                                padding: '0.42rem 0.25rem',
                                                fontSize: '0.75rem',
                                                fontWeight: active ? 600 : 500,
                                                color: active ? '#0f172a' : '#64748b',
                                                background: active ? '#ffffff' : 'transparent',
                                                borderRadius: '8px',
                                                border: 'none',
                                                cursor: 'pointer',
                                                boxShadow: active ? '0 1px 4px rgba(15, 23, 42, 0.08)' : 'none',
                                                transition: 'all 0.15s ease'
                                            }}
                                        >
                                            {tab.label}
                                        </button>
                                    );
                                })}
                            </div>

                            {/* Steps */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', marginBottom: '1rem' }}>
                                {activeSteps.map((step, idx) => {
                                    const StepIcon = step.icon;
                                    const isEmerald = step.tone === 'emerald';
                                    return (
                                        <div
                                            key={`${guideTab}-${idx}`}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '0.7rem',
                                                background: '#f8fafc',
                                                padding: '0.68rem 0.85rem',
                                                borderRadius: '13px',
                                                border: '1px solid #e2e8f0'
                                            }}
                                        >
                                            <div
                                                style={{
                                                    width: '32px',
                                                    height: '32px',
                                                    borderRadius: '9px',
                                                    background: isEmerald ? '#dcfce7' : '#eef2ff',
                                                    color: isEmerald ? '#15803d' : '#4f46e5',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    flexShrink: 0
                                                }}
                                            >
                                                <StepIcon size={16} strokeWidth={2.1} />
                                            </div>
                                            <div style={{ fontSize: '0.8rem', color: '#334155', lineHeight: 1.38 }}>
                                                <span style={{ color: '#64748b', fontWeight: 500, marginRight: '5px' }}>
                                                    {idx + 1}.
                                                </span>
                                                {step.prefix}{' '}
                                                <strong style={{ color: '#0f172a', fontWeight: 600 }}>
                                                    {step.highlight}
                                                </strong>
                                            </div>
                                        </div>
                                    );
                                })}

                                {guideTab === 'android' && deferredPrompt && (
                                    <button
                                        type="button"
                                        onClick={handleInstallClick}
                                        style={{
                                            background: 'linear-gradient(135deg, #4f46e5, #6366f1)',
                                            color: '#ffffff',
                                            border: 'none',
                                            padding: '0.72rem 1rem',
                                            borderRadius: '13px',
                                            fontSize: '0.82rem',
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '6px',
                                            marginTop: '0.15rem',
                                            boxShadow: '0 6px 16px -6px rgba(79, 70, 229, 0.45)'
                                        }}
                                    >
                                        <Sparkles size={15} />
                                        <span>Install Automatically Now</span>
                                    </button>
                                )}
                            </div>

                            {/* Footer Buttons */}
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                                <button
                                    type="button"
                                    onClick={handleCopyLink}
                                    style={{
                                        flex: 1,
                                        padding: '0.66rem',
                                        borderRadius: '12px',
                                        background: '#f8fafc',
                                        color: '#334155',
                                        border: '1px solid #e2e8f0',
                                        fontSize: '0.8rem',
                                        fontWeight: 500,
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '6px'
                                    }}
                                >
                                    {copiedLink ? (
                                        <>
                                            <Check size={14} color="#16a34a" />
                                            <span style={{ color: '#16a34a' }}>Copied</span>
                                        </>
                                    ) : (
                                        <>
                                            <Copy size={14} />
                                            <span>Copy Link</span>
                                        </>
                                    )}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setShowGuideModal(false)}
                                    style={{
                                        flex: 1.25,
                                        padding: '0.66rem',
                                        borderRadius: '12px',
                                        background: '#0f172a',
                                        color: '#ffffff',
                                        border: 'none',
                                        fontSize: '0.81rem',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center'
                                    }}
                                >
                                    Done
                                </button>
                            </div>
                        </MotionDiv>
                    </div>
                )}
            </AnimatePresence>
        </>
    );
};

export default InstallPwaPrompt;
