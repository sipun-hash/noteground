import SEO from '../components/SEO';
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
    Send, CheckCircle2, X,
    ChevronDown, Wrench, BookOpen, AlertCircle, Sparkles,
    MessageCircle, Lightbulb, UserPlus, ArrowLeft, Mail,
    Globe, ShieldCheck, LifeBuoy, ArrowRight,
    Cpu, Zap
} from 'lucide-react';
import { ButtonLoader, AlertModal } from '../components/Feedback';
import { db } from '../services/firebase';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { useAuth } from '../context/AuthContext';
import { usePersistentState } from '../hooks/usePersistentState';

/* ─── Premium Compact Dropdown ─── */
const SupportSelect = ({ value, onChange, options, icon: Icon }) => {
    const [isOpen, setIsOpen] = useState(false);
    const selected = options.find(o => o.id === value) || options[0];

    return (
        <div style={{ position: 'relative', width: '100%' }}>
            <SEO title="Support Center – Contact Noteground" description="Need help with Noteground? Contact our support team for account issues, note requests, copyright concerns, or feature suggestions. Average reply time under 2 hours." />
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                style={{
                    width: '100%',
                    padding: '0.85rem 1.1rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    background: '#fff',
                    borderRadius: '0',
                    boxShadow: isOpen ? 'var(--shadow-inset)' : 'var(--shadow-dark), var(--shadow-light)',
                    border: '1px solid rgba(0,0,0,0.01)',
                    cursor: 'pointer',
                    transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                    <div style={{
                        width: '28px', height: '28px', borderRadius: '0',
                        background: 'var(--bg-main)', display: 'flex',
                        alignItems: 'center', justifyContent: 'center', color: 'var(--primary)',
                        boxShadow: 'var(--shadow-inset)',
                        border: '1px solid rgba(0,0,0,0.04)'
                    }}>
                        {selected.icon ? <selected.icon size={14} /> : <Icon size={14} />}
                    </div>
                    <span style={{ fontSize: '0.82rem', fontWeight: '800', color: 'var(--text-main)' }}>
                        {selected.label}
                    </span>
                </div>
                <motion.div animate={{ rotate: isOpen ? 180 : 0 }}>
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
                            initial={{ opacity: 0, scale: 0.98, y: 5 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.98, y: 5 }}
                            style={{
                                position: 'absolute', top: '110%', left: 0, right: 0,
                                background: '#fff',
                                borderRadius: '0',
                                padding: '0.5rem',
                                boxShadow: '0 8px 16px rgba(0,0,0,0.08)',
                                zIndex: 101,
                                overflow: 'hidden',
                                border: '1px solid rgba(0, 0, 0, 0.08)'
                            }}
                        >
                            {options.map((opt) => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => { onChange(opt.id); setIsOpen(false); }}
                                    style={{
                                        width: '100%',
                                        padding: '0.7rem 0.85rem',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '0.85rem',
                                        background: value === opt.id ? 'var(--bg-main)' : 'transparent',
                                        borderRadius: '0',
                                        boxShadow: value === opt.id ? 'var(--shadow-inset)' : 'none',
                                        border: 'none',
                                        cursor: 'pointer',
                                        transition: 'all 0.2s',
                                        textAlign: 'left',
                                        marginBottom: '2px'
                                    }}
                                >
                                    <div style={{
                                        width: '24px', height: '24px', borderRadius: '0',
                                        background: value === opt.id ? 'var(--primary)' : 'transparent',
                                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        color: value === opt.id ? '#fff' : 'var(--text-muted)',
                                        boxShadow: value === opt.id ? 'none' : 'var(--shadow-inset)',
                                        border: value === opt.id ? 'none' : '1px solid rgba(0,0,0,0.04)'
                                    }}>
                                        <opt.icon size={12} />
                                    </div>
                                    <span style={{
                                        fontSize: '0.78rem',
                                        fontWeight: value === opt.id ? '900' : '750',
                                        color: value === opt.id ? 'var(--text-main)' : 'var(--text-muted)'
                                    }}>
                                        {opt.label}
                                    </span>
                                </button>
                            ))}
                        </motion.div>
                    </>
                )}
            </AnimatePresence>
        </div>
    );
};

const FAQS = [
    {
        q: "How fast will I get a response?",
        a: "Our average response time is under 2 hours. For technical issues, our engineering team typically responds within the same business day."
    },
    {
        q: "Can I request a note on a specific topic?",
        a: "Absolutely! Select 'Note Request' as the category, and specify the subject, topic, and level. Our community or team will look into it."
    },
    {
        q: "How do I report copyright issues?",
        a: "Choose 'Copyright Report' in the category dropdown. Please provide the link to the note and any details. We take intellectual property rights very seriously."
    },
    {
        q: "What file formats are supported for uploads?",
        a: "Currently, we support PDF documents. Make sure your upload is under 50MB and does not contain password protection."
    }
];

const FAQItem = ({ q, a }) => {
    const [isOpen, setIsOpen] = useState(false);
    return (
        <div style={{
            background: '#fff',
            borderRadius: '0',
            padding: '1.2rem',
            boxShadow: 'var(--shadow-dark), var(--shadow-light)',
            cursor: 'pointer',
            transition: 'all 0.3s ease',
            border: isOpen ? '1px solid var(--primary-accent)' : '1px solid rgba(0,0,0,0.01)'
        }} onClick={() => setIsOpen(!isOpen)}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: '900', color: 'var(--text-main)' }}>{q}</span>
                <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ type: 'spring', stiffness: 300, damping: 20 }}>
                    <ChevronDown size={16} color="var(--text-muted)" />
                </motion.div>
            </div>
            <AnimatePresence initial={false}>
                {isOpen && (
                    <motion.div
                        initial={{ height: 0, opacity: 0, marginTop: 0 }}
                        animate={{ height: 'auto', opacity: 1, marginTop: 12 }}
                        exit={{ height: 0, opacity: 0, marginTop: 0 }}
                        transition={{ duration: 0.25, ease: 'easeInOut' }}
                        style={{ overflow: 'hidden' }}
                    >
                        <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.6, margin: 0, fontWeight: '600' }}>
                            {a}
                        </p>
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
        subject: 'General Inquiry',
        message: ''
    });

    const SUBJECTS = [
        { id: 'General Inquiry', label: 'General Inquiry', icon: MessageCircle },
        { id: 'Technical Issue', label: 'Technical Issue', icon: Wrench },
        { id: 'Note Request', label: 'Note Request', icon: BookOpen },
        { id: 'Account Issue', label: 'Account Issue', icon: UserPlus },
        { id: 'Copyright Report', label: 'Copyright Report', icon: AlertCircle },
        { id: 'Feature Suggestion', label: 'Feature Suggestion', icon: Lightbulb }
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
        if (!formData.message.trim()) return;

        setLoading(true);
        try {
            await addDoc(collection(db, 'queries'), {
                ...formData,
                uid: currentUser?.uid || 'anonymous',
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
                message: 'Failed to send message. Please try again.'
            });
        }
        setLoading(false);
    };

    return (
        <div style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            background: '#fff',
            position: 'relative'
        }}>
            {/* Background Decorative Elements */}
            <div style={{
                position: 'absolute', top: '10%', right: '-5%', width: '40vw', height: '40vw',
                background: 'radial-gradient(circle, rgba(var(--primary-rgb), 0.04) 0%, transparent 70%)',
                borderRadius: '50%', zIndex: 0, pointerEvents: 'none'
            }} />
            <div style={{
                position: 'absolute', bottom: '-10%', left: '-10%', width: '30vw', height: '30vw',
                background: 'radial-gradient(circle, rgba(99, 102, 241, 0.03) 0%, transparent 70%)',
                borderRadius: '50%', zIndex: 0, pointerEvents: 'none'
            }} />

            {/* Navigation Header */}
            <nav style={{
                padding: '1rem 2.5rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                zIndex: 100,
                background: '#fff',
                borderBottom: '1px solid rgba(0,0,0,0.08)',
                position: 'sticky',
                top: 0
            }} className="support-nav">
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <button
                        onClick={() => navigate(-1)}
                        className="support-back-btn"
                        style={{
                            width: '38px',
                            height: '38px',
                            borderRadius: '50%',
                            background: '#fff',
                            border: 'none',
                            cursor: 'pointer',
                            color: 'var(--text-main)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                            transition: 'all 0.2s ease'
                        }}
                    >
                        <ArrowLeft size={16} />
                    </button>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div style={{
                            width: '32px', height: '32px', borderRadius: '0',
                            background: 'rgba(var(--primary-rgb), 0.05)', display: 'flex',
                            alignItems: 'center', justifyContent: 'center', color: 'var(--primary)',
                            border: '1px solid rgba(0,0,0,0.04)'
                        }}>
                            <LifeBuoy size={18} />
                        </div>
                        <h1 style={{ fontSize: '1.25rem', fontWeight: '1000', color: 'var(--text-main)', letterSpacing: '-0.3px', margin: 0 }}>Support Center</h1>
                    </div>
                </div>
                
                <div 
                    className="support-header-badge" 
                    onClick={() => {
                        navigator.clipboard.writeText('support@noteground.in');
                        setShowCopyToast(true);
                    }}
                    style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: '0.75rem', 
                        background: '#fff', 
                        padding: '0.4rem 0.85rem', 
                        borderRadius: '0', 
                        boxShadow: 'var(--shadow-dark), var(--shadow-light)', 
                        border: '1px solid rgba(0,0,0,0.01)',
                        cursor: 'pointer'
                    }}
                >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981', boxShadow: '0 0 6px #10b981', display: 'inline-block' }} />
                        <span style={{ fontSize: '0.58rem', color: 'var(--text-muted)', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Active 24/7</span>
                    </span>
                    <span style={{ width: '1px', height: '10px', background: 'rgba(0,0,0,0.1)' }} />
                    <span style={{ fontSize: '0.65rem', color: 'var(--primary)', fontWeight: '900' }}>support@noteground.in</span>
                </div>
            </nav>

            <div className="support-grid-container" style={{ zIndex: 1 }}>
                {/* Left Side: Info & Context */}
                <div className="support-left-col" style={{ display: 'flex', flexDirection: 'column', gap: '2.5rem' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <span style={{
                            alignSelf: 'flex-start',
                            padding: '4px 12px',
                            background: 'rgba(99, 102, 241, 0.1)',
                            color: 'var(--primary-accent)',
                            borderRadius: '0',
                            fontSize: '0.62rem',
                            fontWeight: '900',
                            letterSpacing: '1px',
                            textTransform: 'uppercase'
                        }}>
                            Support Hub
                        </span>
                        <h2 style={{ fontSize: '2.4rem', fontWeight: '950', color: 'var(--text-main)', lineHeight: 1.1, letterSpacing: '-1px', margin: 0 }}>
                            How can we <br/>assist you?
                        </h2>
                        <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', fontWeight: '600', lineHeight: 1.6, margin: '0.25rem 0 0 0' }}>
                            Have questions or encountered an issue? Drop us a line below or browse our quick solutions.
                        </p>
                        
                        <div className="support-mobile-badge" style={{ display: 'none' }}>
                            <div 
                                onClick={() => {
                                    navigator.clipboard.writeText('support@noteground.in');
                                    setShowCopyToast(true);
                                }}
                                style={{ 
                                    display: 'flex', 
                                    alignItems: 'center', 
                                    gap: '0.75rem', 
                                    background: '#fff', 
                                    padding: '0.5rem 1rem', 
                                    borderRadius: '0', 
                                    boxShadow: 'var(--shadow-dark), var(--shadow-light)', 
                                    border: '1px solid rgba(0,0,0,0.01)', 
                                    width: 'fit-content', 
                                    margin: '0.5rem 0',
                                    cursor: 'pointer'
                                }}
                            >
                                <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981', boxShadow: '0 0 6px #10b981', display: 'inline-block' }} />
                                    <span style={{ fontSize: '0.58rem', color: 'var(--text-muted)', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Active 24/7</span>
                                </span>
                                <span style={{ width: '1px', height: '10px', background: 'rgba(0,0,0,0.1)' }} />
                                <span style={{ fontSize: '0.65rem', color: 'var(--primary)', fontWeight: '900' }}>support@noteground.in</span>
                            </div>
                        </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }} className="support-stats-grid">
                        <div style={{
                            background: '#fff',
                            padding: '1.25rem',
                            borderRadius: '0',
                            boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                            border: '1px solid rgba(0,0,0,0.01)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.5rem'
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary-accent)' }}>
                                <Zap size={16} />
                                <span style={{ fontSize: '0.65rem', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-muted)' }}>Response Time</span>
                            </div>
                            <div style={{ fontSize: '1.1rem', fontWeight: '950', color: 'var(--text-main)' }}>&lt; 2 Hours</div>
                            <span style={{ fontSize: '0.6rem', color: 'var(--text-muted)', fontWeight: '700' }}>Average reply time</span>
                        </div>
                        
                        <div style={{
                            background: '#fff',
                            padding: '1.25rem',
                            borderRadius: '0',
                            boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                            border: '1px solid rgba(0,0,0,0.01)',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '0.5rem',
                            cursor: 'pointer'
                        }} onClick={() => {
                            navigator.clipboard.writeText('support@noteground.in');
                            setShowCopyToast(true);
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary)' }}>
                                <Mail size={16} />
                                <span style={{ fontSize: '0.65rem', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.5px', color: 'var(--text-muted)' }}>Email Us</span>
                            </div>
                            <div style={{ fontSize: '0.85rem', fontWeight: '950', color: 'var(--primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>support@noteground.in</div>
                            <span style={{ fontSize: '0.6rem', color: 'var(--text-muted)', fontWeight: '700' }}>Click to copy address</span>
                        </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        <h3 style={{ fontSize: '1rem', fontWeight: '950', color: 'var(--text-main)', margin: 0, letterSpacing: '-0.3px' }}>Common Questions</h3>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                            {FAQS.map((faq, i) => (
                                <FAQItem key={i} q={faq.q} a={faq.a} />
                            ))}
                        </div>
                    </div>
                </div>

                {/* Right Side: Form Card */}
                <div className="support-right-col">
                    <motion.div
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        style={{
                            background: '#fff',
                            borderRadius: '0',
                            padding: '2.5rem',
                            boxShadow: '0 25px 50px rgba(0,0,0,0.04), var(--shadow-dark), var(--shadow-light)',
                            border: '1px solid rgba(0,0,0,0.01)',
                            position: 'relative'
                        }}
                        className="support-form-card"
                    >
                        {submitted ? (
                            <div style={{ textAlign: 'center', padding: '3rem 0' }}>
                                <motion.div
                                    initial={{ scale: 0 }}
                                    animate={{ scale: 1 }}
                                    transition={{ type: 'spring', damping: 10 }}
                                    style={{
                                        width: '80px', height: '80px', borderRadius: '0',
                                        background: 'linear-gradient(135deg, #10b981, #059669)',
                                        color: '#fff', display: 'flex', alignItems: 'center',
                                        justifyContent: 'center', margin: '0 auto 2rem',
                                        boxShadow: 'none',
                                        border: '1px solid rgba(0,0,0,0.04)'
                                    }}
                                >
                                    <CheckCircle2 size={40} />
                                </motion.div>
                                <h2 style={{ fontSize: '1.75rem', fontWeight: '950', color: 'var(--text-main)', marginBottom: '0.75rem' }}>Message Sent</h2>
                                <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', fontWeight: '750', lineHeight: 1.5, maxWidth: '320px', margin: '0 auto' }}>
                                    Thank you. We have received your inquiry and will contact you shortly.
                                </p>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
                                <div>
                                    <h3 style={{ fontSize: '1.4rem', fontWeight: '950', color: 'var(--text-main)', margin: 0, letterSpacing: '-0.5px' }}>Drop us a line</h3>
                                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: '750', marginTop: '0.4rem' }}>Expect a reply within a few business hours.</p>
                                </div>

                                {!currentUser && (
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }} className="support-inputs-row">
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                            <label style={{ fontSize: '0.62rem', fontWeight: '900', color: 'var(--text-muted)', textTransform: 'uppercase', paddingLeft: '4px', letterSpacing: '0.5px' }}>Name</label>
                                            <input
                                                type="text" required
                                                className="soft-input"
                                                placeholder="e.g. John Doe"
                                                style={{ padding: '0.9rem 1.25rem', borderRadius: '0', fontSize: '0.85rem', boxShadow: 'none', border: '1px solid rgba(0,0,0,0.08)' }}
                                                value={formData.name}
                                                onChange={e => setFormData({ ...formData, name: e.target.value })}
                                            />
                                        </div>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                            <label style={{ fontSize: '0.62rem', fontWeight: '900', color: 'var(--text-muted)', textTransform: 'uppercase', paddingLeft: '4px', letterSpacing: '0.5px' }}>Email</label>
                                            <input
                                                type="email" required
                                                className="soft-input"
                                                placeholder="e.g. john@example.com"
                                                style={{ padding: '0.9rem 1.25rem', borderRadius: '0', fontSize: '0.85rem', boxShadow: 'none', border: '1px solid rgba(0,0,0,0.08)' }}
                                                value={formData.email}
                                                onChange={e => setFormData({ ...formData, email: e.target.value })}
                                            />
                                        </div>
                                    </div>
                                )}

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                    <label style={{ fontSize: '0.62rem', fontWeight: '900', color: 'var(--text-muted)', textTransform: 'uppercase', paddingLeft: '4px', letterSpacing: '0.5px' }}>Category</label>
                                    <SupportSelect
                                        value={formData.subject}
                                        onChange={val => setFormData({ ...formData, subject: val })}
                                        options={SUBJECTS}
                                        icon={MessageCircle}
                                    />
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                                    <label style={{ fontSize: '0.62rem', fontWeight: '900', color: 'var(--text-muted)', textTransform: 'uppercase', paddingLeft: '4px', letterSpacing: '0.5px' }}>Your Message</label>
                                    <textarea
                                        required
                                        className="soft-input"
                                        placeholder="How can we assist you today?"
                                        rows={5}
                                        style={{
                                            padding: '1.1rem 1.25rem',
                                            fontSize: '0.88rem',
                                            resize: 'none',
                                            borderRadius: '0',
                                            lineHeight: 1.6,
                                            boxShadow: 'var(--shadow-inset)',
                                            border: '1px solid rgba(0,0,0,0.04)'
                                        }}
                                        value={formData.message}
                                        onChange={e => setFormData({ ...formData, message: e.target.value })}
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="support-submit-btn"
                                    style={{
                                        padding: '1rem',
                                        marginTop: '0.5rem',
                                        fontSize: '0.9rem',
                                        fontWeight: '950',
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        gap: '0.75rem',
                                        background: 'var(--primary)',
                                        color: '#fff',
                                        borderRadius: '0',
                                        boxShadow: 'var(--shadow-dark), var(--shadow-light)',
                                        border: 'none',
                                        cursor: 'pointer',
                                        transition: 'all 0.3s ease'
                                    }}
                                >
                                    {loading ? (
                                        <ButtonLoader />
                                    ) : (
                                        <>
                                            SEND MESSAGE <ArrowRight size={18} className="btn-arrow" />
                                        </>
                                    )}
                                </button>
                            </form>
                        )}
                    </motion.div>
                </div>
            </div>

            {/* Copy Email Toast */}
            <AnimatePresence>
                {showCopyToast && (
                    <motion.div
                        initial={{ opacity: 0, y: 50, scale: 0.9, x: '-50%' }}
                        animate={{ opacity: 1, y: 0, scale: 1, x: '-50%' }}
                        exit={{ opacity: 0, y: 20, scale: 0.9, x: '-50%' }}
                        style={{
                            position: 'fixed',
                            bottom: '30px',
                            left: '50%',
                            zIndex: 99999,
                            width: '90%',
                            maxWidth: '350px',
                            background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.95) 0%, rgba(124, 58, 237, 0.95) 100%)',
                            backdropFilter: 'blur(10px)',
                            WebkitBackdropFilter: 'blur(10px)',
                            borderRadius: '16px',
                            padding: '0.85rem 1.25rem',
                            boxShadow: '0 12px 30px rgba(99, 102, 241, 0.35), 0 0 0 1px rgba(255, 255, 255, 0.1)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.75rem',
                            color: '#ffffff'
                        }}
                    >
                        <div style={{
                            width: '28px',
                            height: '28px',
                            borderRadius: '50%',
                            background: 'rgba(255, 255, 255, 0.2)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                        }}>
                            <CheckCircle2 size={16} color="#ffffff" />
                        </div>
                        <div style={{ flex: 1 }}>
                            <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: '800', letterSpacing: '-0.1px' }}>
                                Copied to Clipboard
                            </p>
                            <p style={{ margin: '0.1rem 0 0', fontSize: '0.7rem', opacity: 0.9, fontWeight: '600' }}>
                                support@noteground.in
                            </p>
                        </div>
                        <button
                            onClick={() => setShowCopyToast(false)}
                            style={{
                                background: 'transparent',
                                border: 'none',
                                color: 'rgba(255, 255, 255, 0.7)',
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
                title="Error"
                message={errorAlert.message}
                type="error"
                onConfirm={() => setErrorAlert({ isOpen: false, message: '' })}
            />
            
            <style>{`
                .support-grid-container {
                    display: grid;
                    grid-template-columns: 1fr 1.15fr;
                    gap: 3.5rem;
                    max-width: 1150px;
                    width: 100%;
                    margin: 0 auto;
                    padding: 3rem 2rem 1.5rem;
                    box-sizing: border-box;
                    align-items: start;
                }
                .support-back-btn:hover {
                    transform: translateX(-3px);
                    color: var(--primary-accent);
                    box-shadow: 0 4px 12px rgba(0,0,0,0.08) !important;
                }
                .support-submit-btn:hover {
                    background: var(--primary-accent) !important;
                    box-shadow: 0 15px 30px rgba(var(--primary-rgb), 0.35) !important;
                    transform: translateY(-2px);
                }
                .support-submit-btn:hover .btn-arrow {
                    transform: translateX(4px);
                }
                .btn-arrow {
                    transition: transform 0.3s ease;
                }
                @media (max-width: 900px) {
                    .support-grid-container {
                        grid-template-columns: 1fr;
                        gap: 2.5rem;
                        padding: 2rem 1.25rem 1.5rem;
                    }
                    .support-nav {
                        padding: 0.85rem 1.25rem !important;
                    }
                    .support-header-badge {
                        display: none !important;
                    }
                    .support-mobile-badge {
                        display: block !important;
                    }
                    .support-left-col {
                        order: 2;
                        gap: 2rem !important;
                    }
                    .support-right-col {
                        order: 1;
                    }
                    .support-stats-grid {
                        grid-template-columns: 1fr 1fr !important;
                        gap: 0.75rem !important;
                    }
                    .support-inputs-row {
                        grid-template-columns: 1fr !important;
                        gap: 1rem !important;
                    }
                    .support-form-card {
                        padding: 1.75rem 1.5rem !important;
                    }
                }
            `}</style>
        </div>
    );
};

export default Support;
