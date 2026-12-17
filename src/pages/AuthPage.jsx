import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Mail, Lock, User, Chrome, AlertCircle, BookOpen, CheckCircle2, RefreshCw } from 'lucide-react';
import { motion } from 'framer-motion';
import { useConfig } from '../context/ConfigContext';
import { ButtonLoader } from '../components/Feedback';
import { usePersistentState } from '../hooks/usePersistentState';
import SEO from '../components/SEO';

const AuthPage = () => {
    const [isLogin, setIsLogin] = useState(true);
    const [email, setEmail, clearEmail] = usePersistentState('auth_email', '');
    const [password, setPassword] = useState('');
    const [name, setName, clearName] = usePersistentState('auth_name', '');
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');
    const [loading, setLoading] = useState(false);
    const {
        currentUser,
        emailVerified,
        login,
        signup,
        loginWithGoogle,
        logout,
        resendVerificationEmail,
        refreshEmailVerification
    } = useAuth();
    const { allowSignups } = useConfig();
    const navigate = useNavigate();
    const needsEmailVerification = Boolean(currentUser && !emailVerified);

    // Layer 2: Force back to login mode if signups get disabled while on signup form
    useEffect(() => {
        if (!allowSignups && !isLogin) {
            setIsLogin(true);
            setError('');
        }
    }, [allowSignups, isLogin]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setNotice('');
        setLoading(true);

        // Layer 2 UI guard: block form submission if signups are disabled
        if (!isLogin && !allowSignups) {
            setError('Registrations are currently closed.');
            setLoading(false);
            return;
        }

        try {
            const res = isLogin ? await login(email, password) : await signup(email, password, name);
            clearEmail();
            clearName();
            if (res?.user?.emailVerified) {
                navigate('/');
            } else {
                setNotice(
                    isLogin
                        ? 'Your email is not verified yet. Check your inbox or click Resend below.'
                        : 'Verification email sent. Open the link in your inbox, then continue.'
                );
            }
        } catch (err) {
            const map = {
                'auth/wrong-password': 'Incorrect password.',
                'auth/invalid-credential': 'Incorrect email or password.',
                'auth/user-not-found': 'No account found with this email.',
                'auth/email-already-in-use': 'Email already registered.',
                'auth/weak-password': 'Password must be 6+ characters.',
                'auth/signups-disabled': 'Registrations are currently closed.',
                'auth/too-many-requests': 'Too many attempts. Please wait a minute and try again.',
            };
            setError(map[err.code] || err.message?.replace('Firebase:', '').trim());
        } finally { setLoading(false); }
    };

    const handleCheckVerification = async () => {
        setError('');
        setNotice('');
        setLoading(true);
        try {
            const verified = await refreshEmailVerification();
            if (verified) {
                navigate('/');
            } else {
                setError('Email is still unverified. Click the verification link in your inbox (check Spam too), then try again.');
            }
        } catch (err) {
            setError(err?.message?.replace('Firebase:', '').trim() || 'Could not verify status right now.');
        } finally {
            setLoading(false);
        }
    };

    const handleResendVerification = async () => {
        setError('');
        setNotice('');
        setLoading(true);
        try {
            await resendVerificationEmail();
            setNotice('A fresh verification link was sent to your email.');
        } catch (err) {
            const msg = err?.code === 'auth/too-many-requests'
                ? 'Please wait a moment before requesting another verification email.'
                : err?.message?.replace('Firebase:', '').trim() || 'Failed to resend verification email.';
            setError(msg);
        } finally {
            setLoading(false);
        }
    };

    const handleGoogle = async () => {
        setError(''); setLoading(true);
        try {
            await loginWithGoogle();
            clearEmail();
            clearName();
            navigate('/');
        } catch (err) {
            const map = {
                'auth/popup-closed-by-user': 'Sign-in popup closed.',
                'auth/unauthorized-domain': 'Domain not authorized in Firebase Console.'
            };
            setError(map[err.code] || 'Google Sign-In failed.');
        } finally { setLoading(false); }
    };

    return (
        <div style={{
            minHeight: '90vh', display: 'flex',
            alignItems: 'center', justifyContent: 'center',
            padding: '1rem', paddingBottom: '5rem'
        }}>
            <SEO title={isLogin ? "Sign In" : "Register"} description="Log in or register your account to share notes, earn credits, and download study guides on Noteground." noindex={true} />
            <motion.div
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: 'spring', duration: 0.5 }}
                className="soft-card"
                style={{ width: '100%', maxWidth: '420px', padding: 'clamp(1.5rem, 5vw, 2.5rem)' }}
            >
                {/* Logo */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '1.5rem', justifyContent: 'center' }}>
                    <div style={{
                        background: 'var(--primary)', padding: '0.55rem',
                        borderRadius: '14px', display: 'flex',
                        boxShadow: '3px 3px 10px rgba(0,0,0,0.2)'
                    }}>
                        <BookOpen size={22} color="white" strokeWidth={2.5} />
                    </div>
                    <span style={{ fontSize: '1.4rem', fontWeight: '900', letterSpacing: '-0.5px' }}>Noteground</span>
                </div>

                <h1 style={{ fontSize: '1.5rem', fontWeight: '900', textAlign: 'center', marginBottom: '0.3rem' }}>
                    {needsEmailVerification ? 'Verify Your Email' : isLogin ? 'Welcome Back' : 'Create Account'}
                </h1>
                <p style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.5rem', fontWeight: '500' }}>
                    {needsEmailVerification
                        ? `We sent a confirmation link to ${currentUser?.email || 'your email'}`
                        : isLogin ? 'Sign in to your library' : 'Join Noteground today'}
                </p>

                {notice && (
                    <div style={{
                        background: 'rgba(16,185,129,0.1)', color: '#047857',
                        padding: '0.7rem 1rem', borderRadius: '14px',
                        marginBottom: '1rem', fontSize: '0.825rem', fontWeight: '600',
                        display: 'flex', alignItems: 'center', gap: '0.5rem'
                    }}>
                        <CheckCircle2 size={16} /> {notice}
                    </div>
                )}

                {error && (
                    <div style={{
                        background: 'rgba(220,38,38,0.08)', color: '#dc2626',
                        padding: '0.7rem 1rem', borderRadius: '14px',
                        marginBottom: '1rem', fontSize: '0.825rem', fontWeight: '600',
                        display: 'flex', alignItems: 'center', gap: '0.5rem'
                    }}>
                        <AlertCircle size={16} /> {error}
                    </div>
                )}

                {needsEmailVerification ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        <button
                            type="button"
                            onClick={handleCheckVerification}
                            disabled={loading}
                            className="btn-pill btn-dark"
                            style={{ width: '100%', padding: '0.875rem', fontSize: '0.92rem' }}
                        >
                            {loading ? <ButtonLoader /> : "I've Verified — Continue"}
                        </button>
                        <button
                            type="button"
                            onClick={handleResendVerification}
                            disabled={loading}
                            className="btn-pill"
                            style={{
                                width: '100%',
                                padding: '0.8rem',
                                background: 'var(--bg-main)',
                                color: 'var(--text-main)',
                                fontWeight: '700',
                                fontSize: '0.86rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '0.45rem'
                            }}
                        >
                            <RefreshCw size={15} /> Resend Verification Email
                        </button>
                        <button
                            type="button"
                            onClick={() => logout()}
                            disabled={loading}
                            style={{
                                marginTop: '0.25rem',
                                background: 'none',
                                border: 'none',
                                color: 'var(--text-muted)',
                                fontSize: '0.8rem',
                                fontWeight: '700',
                                cursor: 'pointer'
                            }}
                        >
                            Sign out / Use another account
                        </button>
                    </div>
                ) : (
                <>
                <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {!isLogin && allowSignups && (
                        <div style={{ position: 'relative' }}>
                            <User size={16} color="var(--text-muted)" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                            <input type="text" placeholder="Full Name" required value={name}
                                onChange={e => setName(e.target.value)}
                                className="soft-input" style={{ paddingLeft: '2.5rem' }} />
                        </div>
                    )}
                    <div style={{ position: 'relative' }}>
                        <Mail size={16} color="var(--text-muted)" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                        <input type="email" placeholder="Email address" required value={email}
                            onChange={e => setEmail(e.target.value)}
                            className="soft-input" style={{ paddingLeft: '2.5rem' }} />
                    </div>
                    <div style={{ position: 'relative' }}>
                        <Lock size={16} color="var(--text-muted)" style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                        <input type="password" placeholder="Password" required value={password}
                            onChange={e => setPassword(e.target.value)}
                            className="soft-input" style={{ paddingLeft: '2.5rem' }} />
                    </div>

                    <button type="submit" disabled={loading} className="btn-pill btn-dark"
                        style={{ width: '100%', padding: '0.875rem', fontSize: '0.95rem', marginTop: '0.25rem' }}>
                        {loading ? <ButtonLoader /> : isLogin ? 'Sign In' : 'Create Account'}
                    </button>
                </form>

                <div style={{ display: 'flex', alignItems: 'center', margin: '1.25rem 0', gap: '0.75rem' }}>
                    <div style={{ flex: 1, height: '1px', background: 'rgba(0,0,0,0.1)' }}></div>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: '800', letterSpacing: '1px' }}>OR</span>
                    <div style={{ flex: 1, height: '1px', background: 'rgba(0,0,0,0.1)' }}></div>
                </div>

                <button onClick={handleGoogle} disabled={loading} className="btn-pill"
                    style={{
                        width: '100%', padding: '0.8rem',
                        background: 'var(--bg-main)', color: 'var(--text-main)',
                        fontWeight: '700', fontSize: '0.9rem',
                        opacity: loading ? 0.7 : 1
                    }}>
                    <Chrome size={18} color="#6366f1" />
                    {loading ? <ButtonLoader /> : 'Continue with Google'}
                </button>

                {/* Toggle link — completely hidden when signups are disabled */}
                {allowSignups && (
                    <p style={{ textAlign: 'center', marginTop: '1.25rem', fontSize: '0.825rem', color: 'var(--text-muted)', fontWeight: '500' }}>
                        {isLogin ? 'No account?' : 'Have an account?'}
                        <button
                            onClick={() => { setIsLogin(!isLogin); setError(''); }}
                            style={{ marginLeft: '0.4rem', color: 'var(--primary)', fontWeight: '800', fontSize: '0.825rem', cursor: 'pointer' }}>
                            {isLogin ? 'Sign Up' : 'Log In'}
                        </button>
                    </p>
                )}

                {/* When signups are off, only show the "Log In" switch if user somehow got to signup */}
                {!allowSignups && !isLogin && (
                    <p style={{ textAlign: 'center', marginTop: '1.25rem', fontSize: '0.825rem', color: 'var(--text-muted)', fontWeight: '500' }}>
                        Have an account?
                        <button
                            onClick={() => { setIsLogin(true); setError(''); }}
                            style={{ marginLeft: '0.4rem', color: 'var(--primary)', fontWeight: '800', fontSize: '0.825rem', cursor: 'pointer' }}>
                            Log In
                        </button>
                    </p>
                )}
                </>
                )}
            </motion.div>
        </div>
    );
};

export default AuthPage;

