import SEO from '../components/SEO';
import { SITE_SCHEMAS } from '../utils/seoSchemas';
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
    CheckCircle2, X,
    ChevronDown, Wrench, BookOpen, AlertCircle,
    MessageCircle, Lightbulb, UserPlus, ArrowLeft, Mail,
    ArrowRight, Zap, Copy, ArrowUpRight
} from 'lucide-react';
import { ButtonLoader, AlertModal } from '../components/Feedback';
import { db } from '../services/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { usePersistentState } from '../hooks/usePersistentState';

/* ─── 3D Modern Category Dropdown ─── */
const SupportSelect = ({ value, onChange, options }) => {
    const [isOpen, setIsOpen] = useState(false);
    const selected = options.find(o => o.id === value) || options[0];
    const SelectedIcon = selected.icon || MessageCircle;

    return (
        <div style={{ position: 'relative', width: '100%' }}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                style={{
                    width: '100%',
                    padding: '0.85rem 1.15rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: '#fff',
                    borderRadius: '14px',
                    boxShadow: isOpen ? 'var(--shadow-inset)' : 'var(--shadow-dark), var(--shadow-light)',
                    border: '1px solid rgba(0,0,0,0.03)',
                    cursor: 'pointer',
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                    fontFamily: 'var(--font-main, "Outfit", sans-serif)'
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', color: 'var(--text-main)' }}>
                    <SelectedIcon size={16} color="var(--primary-accent)" />
                    <span style={{ fontSize: '0.8rem', fontWeight: '600', color: 'var(--text-main)' }}>
                        {selected.label}
                    </span>
                </div>
                <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.2 }}>
                    <ChevronDown size={16} color="var(--text-muted)" />
                </motion.div>
            </button>

            <AnimatePresence>
                {isOpen && (
                    <>
                        <div
                            style={{ position: 'fixed', inset: 0, zIndex: 100 }}
                            onClick={() => setIsOpen(false)}
                        />
                        <motion.div
                            initial={{ opacity: 0, scale: 0.98, y: 4 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.98, y: 4 }}
                            transition={{ duration: 0.15 }}
                            style={{
                                position: 'absolute',
                                top: 'calc(100% + 6px)',
                                left: 0,
                                right: 0,
                                background: '#fff',
                                borderRadius: '16px',
                                padding: '0.45rem',
                                boxShadow: '0 16px 36px rgba(0,0,0,0.1), var(--shadow-dark)',
                                zIndex: 101,
                                border: '1px solid rgba(0, 0, 0, 0.06)'
                            }}
                        >
                            {options.map((opt) => {
                                const isSelected = value === opt.id;
                                const OptIcon = opt.icon;
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => { onChange(opt.id); setIsOpen(false); }}
                                        style={{
                                            width: '100%',
                                            padding: '0.7rem 0.95rem',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.75rem',
                                            background: isSelected ? 'rgba(99, 102, 241, 0.08)' : 'transparent',
                                            borderRadius: '10px',
                                            boxShadow: isSelected ? 'var(--shadow-inset)' : 'none',
                                            border: 'none',
                                            cursor: 'pointer',
                                            transition: 'all 0.15s ease',
                                            textAlign: 'left',
                                            marginBottom: '2px',
                                            fontFamily: 'var(--font-main, "Outfit", sans-serif)'
                                        }}
                                    >
                                        <OptIcon size={15} color={isSelected ? 'var(--primary-accent)' : 'var(--text-muted)'} />
                                        <span style={{
                                            fontSize: '0.78rem',
                                            fontWeight: isSelected ? '650' : '500',
                                            color: isSelected ? 'var(--primary-accent)' : 'var(--text-main)'
                                        }}>
                                            {opt.label}
                                        </span>
                                    </button>
                                );
                            })}
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </div>
    );
};

const FAQS = [
    {
        q: "How do credits work — how do I earn and spend them?",
        a: "Every new account starts with +5 credits. You earn credits immediately when you upload a note (+5 by default, deducted back if you delete it) or fulfill someone's Note Bounty (+5 to +50, plus upload credits if you share a new PDF). Downloading another student's note costs 1 credit once per unique note; re-downloads and your own uploads are free."
    },
    {
        q: "When are bounty rewards paid, and what if my request isn't fulfilled?",
        a: "Staked bounty credits are reserved when you post a request and paid to the classmate immediately as soon as they fulfill it. Open requests do not auto-expire — if nobody fulfills your request, go to Note Bounties -> My Requests and click 'Cancel Request (Refund)' at any time for an instant 100% refund."
    },
    {
        q: "How quickly will you reply?",
        a: "We usually reply in under 2 hours. If it's a bigger issue, we work hard to fix it on the same day."
    },
    {
        q: "Can I ask for specific study notes?",
        a: "Yes! Visit Note Bounties or choose 'Ask for notes' here to let our community know what subject and exam material you need."
    },
    {
        q: "How do I report notes that shouldn't be here?",
        a: "Pick 'Report content' and send us the link. We check all reports quickly and remove anything that violates our rules."
    },
    {
        q: "What files can I upload?",
        a: "You can upload clear PDF files up to 5MB per document."
    }
];

/* ─── Unified 3D Accordion Item (Grouped into Single Card) ─── */
const FAQAccordionItem = ({ q, a, isLast }) => {
    const [isOpen, setIsOpen] = useState(false);
    return (
        <div style={{
            borderBottom: isLast ? 'none' : '1px solid rgba(0, 0, 0, 0.05)',
            transition: 'background 0.2s ease',
            background: isOpen ? 'rgba(99, 102, 241, 0.02)' : 'transparent'
        }}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                style={{
                    width: '100%',
                    padding: '1.05rem 1.25rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.85rem',
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    textAlign: 'left',
                    fontFamily: 'var(--font-main, "Outfit", sans-serif)'
                }}
            >
                <span style={{
                    fontSize: '0.8rem',
                    fontWeight: isOpen ? '650' : '550',
                    color: isOpen ? 'var(--primary-accent)' : 'var(--text-main)',
                    lineHeight: 1.4,
                    transition: 'color 0.2s ease'
                }}>
                    {q}
                </span>
                <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ type: 'spring', stiffness: 350, damping: 25 }}>
                    <ChevronDown size={16} color={isOpen ? 'var(--primary-accent)' : 'var(--text-muted)'} />
                </motion.div>
            </button>
            <AnimatePresence initial={false}>
                {isOpen && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22, ease: 'easeInOut' }}
                        style={{ overflow: 'hidden' }}
                    >
                        <div style={{
                            padding: '0 1.25rem 1.05rem 1.25rem',
                            fontSize: '0.76rem',
                            color: 'var(--text-muted)',
                            lineHeight: 1.55,
                            fontWeight: '450'
                        }}>
                            {a}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};

const Support = () => {
    const navigate = useNavigate();
    const { currentUser, userProfile } = useAuth();
    const [loading, setLoading] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [showCopyToast, setShowCopyToast] = useState(false);
    const [errorAlert, setErrorAlert] = useState({ isOpen: false, message: '' });

    useEffect(() => {
        if (showCopyToast) {
            const timer = setTimeout(() => setShowCopyToast(false), 3000);
            return () => clearTimeout(timer);
        }
    }, [showCopyToast]);

    const [formData, setFormData, clearSupportDraft] = usePersistentState('support_draft', {
        name: '',
        email: '',
        subject: 'General Help',
        message: ''
    });

    const SUBJECTS = [
        { id: 'General Help', label: 'General help', icon: MessageCircle },
        { id: 'Problem or Bug', label: 'Something is broken', icon: Wrench },
        { id: 'Note Request', label: 'Ask for notes', icon: BookOpen },
        { id: 'Account Help', label: 'Login or account', icon: UserPlus },
        { id: 'Report Content', label: 'Report content', icon: AlertCircle },
        { id: 'Idea Suggestion', label: 'Share an idea', icon: Lightbulb }
    ];

    useEffect(() => {
        if (currentUser) {
            setFormData(prev => ({
                ...prev,
                name: userProfile?.name || currentUser.displayName || '',
                email: currentUser.email || ''
            }));
        }
    }, [currentUser, userProfile]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        const trimmedMessage = formData.message.trim();
        if (!trimmedMessage) return;

        if (!currentUser?.uid) {
            setErrorAlert({
                isOpen: true,
                message: 'Please sign in to submit a support query.'
            });
            return;
        }

        if (trimmedMessage.length < 3 || trimmedMessage.length > 2000) {
            setErrorAlert({
                isOpen: true,
                message: 'Message must be between 3 and 2000 characters.'
            });
            return;
        }

        setLoading(true);
        try {
            await addDoc(collection(db, 'queries'), {
                ...formData,
                message: trimmedMessage,
                userId: currentUser.uid,
                uid: currentUser.uid,
                createdAt: serverTimestamp(),
                status: 'pending',
                replied: false
            });
            clearSupportDraft();
            setSubmitted(true);
            setTimeout(() => {
                navigate(-1);
            }, 4000);
        } catch (error) {
            console.error('Error submitting query:', error);
            setErrorAlert({
                isOpen: true,
                message: 'Could not send message. Please try again.'
            });
        }
        setLoading(false);
    };

    return (
        <div className="support-page-wrapper">
            <SEO
                title="Support Center – Contact Noteground"
                description="Need help with Noteground? Contact our support team for help, note requests, or questions. Average reply time under 2 hours."
                canonicalPath="/support"
                structuredData={[
                    ...SITE_SCHEMAS,
                    {
                        '@type': 'WebPage',
                        name: 'Support Center – Contact Noteground | Noteground',
                        url: 'https://noteground.in/support'
                    }
                ]}
            />
            
            {/* Ambient Background Gradients */}
            <div style={{
                position: 'absolute', top: '2%', right: '-5%', width: '35vw', height: '35vw',
                background: 'radial-gradient(circle, rgba(99, 102, 241, 0.05) 0%, transparent 70%)',
                borderRadius: '50%', zIndex: 0, pointerEvents: 'none'
            }} />
            <div style={{
                position: 'absolute', bottom: '5%', left: '-5%', width: '30vw', height: '30vw',
                background: 'radial-gradient(circle, rgba(45, 52, 54, 0.03) 0%, transparent 70%)',
                borderRadius: '50%', zIndex: 0, pointerEvents: 'none'
            }} />

            {/* Sticky Modern 3D Top Navigation */}
            <nav
                className="support-nav"
                style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 1000,
                    background: 'rgba(255, 255, 255, 0.95)',
                    backdropFilter: 'blur(16px)',
                    WebkitBackdropFilter: 'blur(16px)'
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <button
                        type="button"
                        onClick={() => navigate(-1)}
                        className="support-back-btn"
                        title="Go back"
                        aria-label="Go back"
                        style={{
                            background: 'transparent',
                            border: 'none',
                            padding: '4px',
                            cursor: 'pointer',
                            color: 'var(--text-main)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            transition: 'transform 0.2s ease',
                            flexShrink: 0
                        }}
                    >
                        <ArrowLeft size={18} strokeWidth={2} />
                    </button>
                    <span style={{ fontSize: '0.96rem', fontWeight: '650', color: 'var(--text-main)', letterSpacing: '-0.2px', whiteSpace: 'nowrap' }}>
                        Support Center
                    </span>
                </div>
                
                {/* Desktop Email Pill */}
                <button
                    type="button"
                    onClick={() => {
                        navigator.clipboard.writeText('support@noteground.in');
                        setShowCopyToast(true);
                    }}
                    className="support-email-pill support-header-email-desktop"
                    title="Click to copy email"
                    style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '7px', 
                        background: '#fff', 
                        padding: '0.38rem 0.85rem', 
                        borderRadius: '999px', 
                        boxShadow: 'var(--shadow-dark), var(--shadow-light)', 
                        border: '1px solid rgba(0,0,0,0.03)',
                        cursor: 'pointer',
                        transition: 'all 0.2s ease',
                        fontFamily: 'var(--font-main, "Outfit", sans-serif)',
                        flexShrink: 0
                    }}
                >
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981', boxShadow: '0 0 6px rgba(16, 185, 129, 0.6)', display: 'inline-block', flexShrink: 0 }} />
                    <span style={{ fontSize: '0.68rem', color: 'var(--text-main)', fontWeight: '550' }}>
                        support@noteground.in
                    </span>
                </button>

                {/* Mobile Clean Icon Email Button */}
                <a
                    href="mailto:support@noteground.in"
                    className="support-header-email-mobile"
                    title="Email Support directly"
                    aria-label="Email Support directly"
                    style={{
                        background: 'transparent',
                        border: 'none',
                        padding: '4px',
                        cursor: 'pointer',
                        color: 'var(--text-main)',
                        display: 'none',
                        alignItems: 'center',
                        justifyContent: 'center',
                        transition: 'color 0.2s ease, transform 0.2s ease',
                        textDecoration: 'none',
                        flexShrink: 0
                    }}
                >
                    <Mail size={18} strokeWidth={2} />
                </a>
            </nav>

            {/* Responsive Main Layout */}
            <main className="support-main-content" style={{ position: 'relative', zIndex: 10 }}>
                
                {/* Mobile-Only Header */}
                <div className="support-mobile-hero">
                    <p style={{ fontSize: '1.35rem', fontWeight: '650', color: 'var(--text-main)', letterSpacing: '-0.4px', margin: 0, lineHeight: 1.2 }}>
                        How can we help?
                    </p>
                </div>

                <div className="support-desktop-grid">
                    
                    {/* Left Section (Desktop): Hero Title + Grouped FAQ Card + Email Card */}
                    <div className="support-left-section">
                        <div className="support-desktop-hero">
                            <h1 style={{ fontSize: '1.6rem', fontWeight: '650', color: 'var(--text-main)', letterSpacing: '-0.5px', margin: 0, lineHeight: 1.2 }}>
                                How can we help?
                            </h1>
                        </div>

                        {/* Common Questions - Grouped in Single Sleek 3D Card */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                            <div style={{ fontSize: '0.66rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', paddingLeft: '4px' }}>
                                Common Questions
                            </div>
                            
                            <div className="support-faq-card-group" style={{
                                background: '#fff',
                                borderRadius: '20px',
                                boxShadow: '0 16px 36px -12px rgba(0,0,0,0.05), var(--shadow-dark), var(--shadow-light)',
                                border: '1px solid rgba(0,0,0,0.03)',
                                overflow: 'hidden'
                            }}>
                                {FAQS.map((faq, i) => (
                                    <FAQAccordionItem
                                        key={i}
                                        q={faq.q}
                                        a={faq.a}
                                        isLast={i === FAQS.length - 1}
                                    />
                                ))}
                            </div>
                        </div>

                        {/* Direct Email 3D Touchpoint Card with Space and Redirect Button */}
                        <div
                            className="support-direct-email-card"
                            style={{
                                background: '#fff',
                                borderRadius: '16px',
                                padding: '0.9rem 1.25rem',
                                boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                                border: '1px solid rgba(0,0,0,0.02)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                flexWrap: 'wrap',
                                gap: '0.75rem',
                                transition: 'all 0.2s ease'
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <div style={{
                                    width: '34px',
                                    height: '34px',
                                    borderRadius: '10px',
                                    background: 'rgba(99, 102, 241, 0.08)',
                                    color: 'var(--primary-accent)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0
                                }}>
                                    <Mail size={16} />
                                </div>
                                <div>
                                    <div style={{ fontSize: '0.74rem', fontWeight: '600', color: 'var(--text-main)' }}>
                                        Prefer direct email?
                                    </div>
                                    <div style={{ fontSize: '0.68rem', fontWeight: '450', color: 'var(--text-muted)' }}>
                                        support@noteground.in
                                    </div>
                                </div>
                            </div>
                            
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <button
                                    type="button"
                                    onClick={() => {
                                        navigator.clipboard.writeText('support@noteground.in');
                                        setShowCopyToast(true);
                                    }}
                                    className="support-action-copy-btn"
                                    title="Copy email address"
                                    style={{
                                        padding: '0.42rem 0.75rem',
                                        borderRadius: '9px',
                                        background: '#fff',
                                        border: '1px solid rgba(0,0,0,0.06)',
                                        boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                                        color: 'var(--text-main)',
                                        fontSize: '0.7rem',
                                        fontWeight: '600',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        transition: 'all 0.2s ease',
                                        fontFamily: 'var(--font-main, "Outfit", sans-serif)'
                                    }}
                                >
                                    <Copy size={12} color="var(--primary-accent)" />
                                    <span>Copy</span>
                                </button>
                                
                                <a
                                    href="mailto:support@noteground.in"
                                    className="support-action-redirect-btn"
                                    title="Open email app"
                                    style={{
                                        padding: '0.42rem 0.85rem',
                                        borderRadius: '9px',
                                        background: 'var(--primary)',
                                        color: '#fff',
                                        border: 'none',
                                        boxShadow: '0 4px 12px rgba(45, 52, 54, 0.2)',
                                        fontSize: '0.7rem',
                                        fontWeight: '600',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        textDecoration: 'none',
                                        transition: 'all 0.2s ease',
                                        fontFamily: 'var(--font-main, "Outfit", sans-serif)'
                                    }}
                                >
                                    <span>Email</span>
                                    <ArrowUpRight size={13} />
                                </a>
                            </div>
                        </div>
                    </div>

                    {/* Right Section: 3D Modern Inquiry Card with Rounded Corners */}
                    <div className="support-right-section">
                        <motion.div
                            initial={{ opacity: 0, y: 15 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: 0.3 }}
                            className="support-card-3d"
                            style={{
                                background: '#fff',
                                borderRadius: '24px',
                                padding: '2rem 2.25rem',
                                boxShadow: '0 20px 40px -15px rgba(0,0,0,0.05), var(--shadow-dark), var(--shadow-light)',
                                border: '1px solid rgba(0,0,0,0.03)',
                                position: 'relative'
                            }}
                        >
                            {submitted ? (
                                <div style={{ textAlign: 'center', padding: '2.5rem 1rem' }}>
                                    <motion.div
                                        initial={{ scale: 0 }}
                                        animate={{ scale: 1 }}
                                        transition={{ type: 'spring', damping: 12 }}
                                        style={{
                                            width: '64px', height: '64px',
                                            borderRadius: '20px',
                                            background: '#10b981',
                                            color: '#fff', display: 'flex', alignItems: 'center',
                                            justifyContent: 'center', margin: '0 auto 1.25rem',
                                            boxShadow: '0 12px 24px rgba(16, 185, 129, 0.3)'
                                        }}
                                    >
                                        <CheckCircle2 size={32} />
                                    </motion.div>
                                    <h2 style={{ fontSize: '1.25rem', fontWeight: '650', color: 'var(--text-main)', marginBottom: '0.4rem' }}>
                                        Message Sent
                                    </h2>
                                    <p style={{ color: 'var(--text-muted)', fontSize: '0.8rem', fontWeight: '500', lineHeight: 1.5, maxWidth: '320px', margin: '0 auto' }}>
                                        Thank you for reaching out. We have received your message and will reply shortly.
                                    </p>
                                </div>
                            ) : (
                                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
                                    
                                    {/* Topic Selector */}
                                    <div>
                                        <label style={{ display: 'block', fontSize: '0.64rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: '0.4rem', paddingLeft: '2px' }}>
                                            Topic
                                        </label>
                                        <SupportSelect
                                            value={formData.subject}
                                            onChange={val => setFormData({ ...formData, subject: val })}
                                            options={SUBJECTS}
                                        />
                                    </div>

                                    {/* Guest Name & Email Inputs (if not authenticated) */}
                                    {!currentUser && (
                                        <div className="support-inputs-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.85rem' }}>
                                            <div>
                                                <label style={{ display: 'block', fontSize: '0.64rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: '0.4rem', paddingLeft: '2px' }}>
                                                    Your Name
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    placeholder="e.g. Alex Smith"
                                                    value={formData.name}
                                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                                    className="support-input"
                                                    style={{
                                                        width: '100%',
                                                        padding: '0.75rem 0.95rem',
                                                        fontSize: '0.8rem',
                                                        fontWeight: '500',
                                                        color: 'var(--text-main)',
                                                        background: '#fff',
                                                        borderRadius: '14px',
                                                        boxShadow: 'var(--shadow-inset)',
                                                        border: '1px solid rgba(0,0,0,0.03)',
                                                        outline: 'none',
                                                        transition: 'border-color 0.2s, box-shadow 0.2s',
                                                        fontFamily: 'var(--font-main, "Outfit", sans-serif)'
                                                    }}
                                                />
                                            </div>
                                            <div>
                                                <label style={{ display: 'block', fontSize: '0.64rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: '0.4rem', paddingLeft: '2px' }}>
                                                    Your Email
                                                </label>
                                                <input
                                                    type="email"
                                                    required
                                                    placeholder="e.g. alex@example.com"
                                                    value={formData.email}
                                                    onChange={e => setFormData({ ...formData, email: e.target.value })}
                                                    className="support-input"
                                                    style={{
                                                        width: '100%',
                                                        padding: '0.75rem 0.95rem',
                                                        fontSize: '0.8rem',
                                                        fontWeight: '500',
                                                        color: 'var(--text-main)',
                                                        background: '#fff',
                                                        borderRadius: '14px',
                                                        boxShadow: 'var(--shadow-inset)',
                                                        border: '1px solid rgba(0,0,0,0.03)',
                                                        outline: 'none',
                                                        transition: 'border-color 0.2s, box-shadow 0.2s',
                                                        fontFamily: 'var(--font-main, "Outfit", sans-serif)'
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* Message Textarea */}
                                    <div>
                                        <label style={{ display: 'block', fontSize: '0.64rem', fontWeight: '650', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: '0.4rem', paddingLeft: '2px' }}>
                                            Your Message
                                        </label>
                                        <textarea
                                            required
                                            rows={4}
                                            placeholder="Tell us what you need help with..."
                                            value={formData.message}
                                            onChange={e => setFormData({ ...formData, message: e.target.value })}
                                            className="support-textarea"
                                            style={{
                                                width: '100%',
                                                padding: '0.85rem 1rem',
                                                fontSize: '0.82rem',
                                                fontWeight: '450',
                                                color: 'var(--text-main)',
                                                background: '#fcfcfd',
                                                borderRadius: '16px',
                                                resize: 'none',
                                                lineHeight: 1.55,
                                                boxShadow: 'inset 2px 2px 5px rgba(163, 177, 198, 0.28), inset -2px -2px 5px rgba(255, 255, 255, 0.95)',
                                                border: '1px solid rgba(0,0,0,0.03)',
                                                outline: 'none',
                                                transition: 'border-color 0.2s, box-shadow 0.2s',
                                                fontFamily: 'var(--font-main, "Outfit", sans-serif)'
                                            }}
                                        />
                                    </div>

                                    {/* Action Row */}
                                    <div className="support-action-row" style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.2rem' }}>
                                        <button
                                            type="submit"
                                            disabled={loading}
                                            className="support-submit-btn"
                                            style={{
                                                width: '100%',
                                                padding: '0.82rem 1.4rem',
                                                fontSize: '0.82rem',
                                                fontWeight: '650',
                                                letterSpacing: '0.2px',
                                                borderRadius: '14px',
                                                display: 'inline-flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                gap: '0.65rem',
                                                background: 'var(--primary)',
                                                color: '#fff',
                                                border: 'none',
                                                boxShadow: '0 8px 20px rgba(45, 52, 54, 0.18), var(--shadow-dark), var(--shadow-light)',
                                                cursor: 'pointer',
                                                transition: 'all 0.2s ease',
                                                fontFamily: 'var(--font-main, "Outfit", sans-serif)'
                                            }}
                                        >
                                            {loading ? (
                                                <ButtonLoader />
                                            ) : (
                                                <>
                                                    Send Message <ArrowRight size={16} className="btn-arrow" />
                                                </>
                                            )}
                                        </button>

                                        <div style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'center',
                                            gap: '6px',
                                            color: 'var(--text-muted)',
                                            fontSize: '0.7rem',
                                            fontWeight: '500'
                                        }}>
                                            <Zap size={13} color="var(--primary-accent)" />
                                            <span>Usually replies in &lt; 2 hours</span>
                                        </div>
                                    </div>
                                </form>
                            )}
                        </motion.div>
                    </div>
                </div>
            </main>

            {/* Copy Email Toast */}
            <AnimatePresence>
                {showCopyToast && (
                    <motion.div
                        initial={{ opacity: 0, y: 30, scale: 0.95, x: '-50%' }}
                        animate={{ opacity: 1, y: 0, scale: 1, x: '-50%' }}
                        exit={{ opacity: 0, y: 15, scale: 0.95, x: '-50%' }}
                        transition={{ duration: 0.2 }}
                        style={{
                            position: 'fixed',
                            bottom: '25px',
                            left: '50%',
                            zIndex: 99999,
                            width: '90%',
                            maxWidth: '320px',
                            background: 'var(--primary)',
                            borderRadius: '16px',
                            padding: '0.75rem 1.15rem',
                            boxShadow: '0 12px 30px rgba(0,0,0,0.18), var(--shadow-dark)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.75rem',
                            color: '#ffffff',
                            fontFamily: 'var(--font-main, "Outfit", sans-serif)'
                        }}
                    >
                        <CheckCircle2 size={16} color="#10b981" />
                        <div style={{ flex: 1 }}>
                            <p style={{ margin: 0, fontSize: '0.74rem', fontWeight: '650' }}>
                                Copied to Clipboard
                            </p>
                            <p style={{ margin: '0.1rem 0 0', fontSize: '0.66rem', opacity: 0.8, fontWeight: '450' }}>
                                support@noteground.in
                            </p>
                        </div>
                        <button
                            onClick={() => setShowCopyToast(false)}
                            style={{
                                background: 'transparent',
                                border: 'none',
                                color: 'rgba(255, 255, 255, 0.6)',
                                padding: '4px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center'
                            }}
                        >
                            <X size={14} />
                        </button>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Error Alert Modal */}
            <AlertModal
                isOpen={errorAlert.isOpen}
                title="Notice"
                message={errorAlert.message}
                type="error"
                onConfirm={() => setErrorAlert({ isOpen: false, message: '' })}
            />
            
            <style>{`
                .support-page-wrapper {
                    min-height: 100%;
                    width: 100%;
                    display: flex;
                    flex-direction: column;
                    background: #fff;
                    position: relative;
                }
                .support-nav {
                    position: sticky !important;
                    top: 0 !important;
                    z-index: 1000 !important;
                    padding: 0.9rem 2rem;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    background: rgba(255, 255, 255, 0.95) !important;
                    backdrop-filter: blur(16px) !important;
                    -webkit-backdrop-filter: blur(16px) !important;
                    border-bottom: none !important;
                }
                .support-main-content {
                    width: 100%;
                    flex: 1;
                    display: flex;
                    flex-direction: column;
                }
                .support-textarea {
                    font-family: var(--font-main, 'Outfit', -apple-system, BlinkMacSystemFont, sans-serif) !important;
                    font-size: 0.82rem !important;
                    font-weight: 450 !important;
                    color: var(--text-main) !important;
                    line-height: 1.55 !important;
                }
                .support-textarea:focus, .support-input:focus {
                    border-color: rgba(99, 102, 241, 0.4) !important;
                    box-shadow: inset 2px 2px 5px rgba(163, 177, 198, 0.25), 0 0 0 3px rgba(99, 102, 241, 0.08) !important;
                }
                .support-textarea::placeholder, .support-input::placeholder {
                    font-family: var(--font-main, 'Outfit', -apple-system, BlinkMacSystemFont, sans-serif) !important;
                    color: #9ca3af !important;
                    font-size: 0.8rem !important;
                    font-weight: 400 !important;
                }
                .support-back-btn:hover {
                    transform: translateX(-2px);
                }
                .support-back-btn:active {
                    transform: translateX(-1px) scale(0.96);
                }
                .support-email-pill:hover {
                    transform: translateY(-1px);
                    box-shadow: 0 6px 14px rgba(0,0,0,0.06), var(--shadow-dark) !important;
                }
                .support-email-pill:active {
                    transform: translateY(0.5px);
                }
                .support-header-email-mobile:hover {
                    transform: translateY(-1px);
                    color: var(--primary-accent) !important;
                }
                .support-header-email-mobile:active {
                    transform: scale(0.96);
                }
                .support-action-copy-btn:hover {
                    transform: translateY(-1.5px);
                    box-shadow: 0 4px 12px rgba(0,0,0,0.08) !important;
                }
                .support-action-copy-btn:active {
                    transform: translateY(0.5px);
                }
                .support-action-redirect-btn:hover {
                    background: var(--primary-accent) !important;
                    box-shadow: 0 6px 16px rgba(99, 102, 241, 0.35) !important;
                    transform: translateY(-1.5px);
                }
                .support-action-redirect-btn:active {
                    transform: translateY(0.5px);
                }
                .support-direct-email-card:hover {
                    border-color: rgba(99, 102, 241, 0.15) !important;
                }

                /* Desktop Full-Screen Viewport Fit */
                @media (min-width: 961px) {
                    .support-page-wrapper {
                        height: 100%;
                        min-height: calc(100vh - 65px);
                    }
                    .support-mobile-hero {
                        display: none;
                    }
                    .support-desktop-hero {
                        display: block;
                    }
                    .support-desktop-grid {
                        flex: 1;
                        display: grid;
                        grid-template-columns: 1fr 1.06fr;
                        gap: 3.5rem;
                        max-width: 1140px;
                        width: 100%;
                        margin: auto;
                        padding: 1.5rem 2.5rem;
                        box-sizing: border-box;
                        align-items: center;
                    }
                    .support-left-section {
                        display: flex;
                        flex-direction: column;
                        gap: 1.5rem;
                    }
                    .support-right-section {
                        width: 100%;
                    }
                }

                /* Mobile & Tablet Responsive Polish */
                @media (max-width: 960px) {
                    .support-page-wrapper {
                        min-height: 100%;
                    }
                    .support-header-email-desktop {
                        display: none !important;
                    }
                    .support-header-email-mobile {
                        display: flex !important;
                    }
                    .support-direct-email-card {
                        margin-top: 2rem !important;
                    }
                    .support-mobile-hero {
                        display: block;
                        text-align: center;
                        padding: 1.5rem 1.25rem 0.5rem;
                        max-width: 500px;
                        margin: 0 auto;
                    }
                    .support-desktop-hero {
                        display: none;
                    }
                    .support-desktop-grid {
                        display: flex;
                        flex-direction: column;
                        gap: 1.75rem;
                        padding: 0.75rem 1.15rem 4.5rem;
                        max-width: 500px;
                        width: 100%;
                        margin: 0 auto;
                        box-sizing: border-box;
                    }
                    .support-nav {
                        padding: 0.75rem 1.15rem !important;
                    }
                    .support-left-section {
                        order: 2;
                        gap: 1.25rem;
                    }
                    .support-right-section {
                        order: 1;
                        width: 100%;
                    }
                    .support-card-3d {
                        padding: 1.5rem 1.25rem !important;
                        border-radius: 20px !important;
                    }
                    .support-inputs-grid {
                        grid-template-columns: 1fr !important;
                        gap: 0.85rem !important;
                    }
                }

                /* Extra Small Mobile (< 480px) */
                @media (max-width: 480px) {
                    .support-direct-email-card {
                        margin-top: 2.25rem !important;
                    }
                    .support-card-3d {
                        padding: 1.35rem 1.15rem !important;
                        border-radius: 18px !important;
                    }
                }
            `}</style>
        </div>
    );
};

export default Support;
