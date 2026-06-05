import React, { memo, useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, Trophy, Shield, Upload, User, Search, LayoutGrid } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useConfig } from '../context/ConfigContext';

const ADMIN_EMAIL = 'mrsipun476@gmail.com';

const BottomBar = ({ hidden }) => {
    const { currentUser } = useAuth();
    const { showLeaderboard } = useConfig();
    const location = useLocation();

    const isActive = (path) => location.pathname === path;

    const [hasVisitedWorkspace, setHasVisitedWorkspace] = useState(
        () => localStorage.getItem('noteground_has_visited_workspace') === 'true'
    );

    useEffect(() => {
        const checkVisited = () => {
            setHasVisitedWorkspace(localStorage.getItem('noteground_has_visited_workspace') === 'true');
        };
        window.addEventListener('workspace_visited_change', checkVisited);
        window.addEventListener('storage', checkVisited);
        return () => {
            window.removeEventListener('workspace_visited_change', checkVisited);
            window.removeEventListener('storage', checkVisited);
        };
    }, []);

    if (location.pathname === '/admin' || location.pathname === '/support' || 
        location.pathname === '/credits' || location.pathname.startsWith('/note/') || 
        location.pathname === '/privacy' || location.pathname === '/guidelines' ||
        location.pathname === '/messages' || location.pathname.startsWith('/chat/') ||
        location.pathname === '/notifications') {
        return null;
    }

    return (
        <motion.nav 
            variants={{
                visible: { y: 0 },
                hidden: { y: "120%" }
            }}
            initial="visible"
            animate={hidden ? "hidden" : "visible"}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="bottom-nav hide-desktop" 
            style={{ 
                height: '65px', 
                flexShrink: 0, 
                background: 'var(--white)',
                display: 'flex', 
                justifyContent: 'space-around',
                alignItems: 'center', 
                paddingBottom: 'calc(6px + env(safe-area-inset-bottom))',
                boxShadow: '0 -10px 40px rgba(0,0,0,0.04)', 
                zIndex: 1001,
                borderTop: '1px solid rgba(0,0,0,0.02)',
                position: 'absolute',
                bottom: 0,
                left: 0,
                right: 0,
                width: '100%'
            }}
        >
            <Link to="/" className={`bottom-nav-item ${isActive('/') ? 'active' : ''}`}>
                <Home size={18} fill="none" strokeWidth={2} />
                <span>Home</span>
            </Link>
            
            <Link to="/search" className={`bottom-nav-item ${isActive('/search') ? 'active' : ''}`}>
                <Search size={18} fill="none" strokeWidth={2} />
                <span>Search</span>
            </Link>

            <Link to="/workspace" className={`bottom-nav-item ${isActive('/workspace') ? 'active' : ''}`} style={{ position: 'relative' }}>
                <div style={{ position: 'relative', display: 'inline-flex' }}>
                    <LayoutGrid size={18} fill="none" strokeWidth={2} />
                    {!hasVisitedWorkspace && (
                        <span style={{
                            position: 'absolute',
                            top: '-2px',
                            right: '-2px',
                            width: '8px',
                            height: '8px',
                            borderRadius: '50%',
                            background: 'linear-gradient(135deg, #a855f7 0%, #6366f1 100%)',
                            boxShadow: '0 0 6px #6366f1',
                            border: '1.5px solid var(--white)'
                        }} />
                    )}
                </div>
                <span>Space</span>
            </Link>

            {showLeaderboard && (
                <Link to="/rank" className={`bottom-nav-item ${isActive('/rank') ? 'active' : ''}`}>
                    <Trophy size={18} fill="none" strokeWidth={2} />
                    <span>Rank</span>
                </Link>
            )}

            {currentUser && currentUser.email === ADMIN_EMAIL && (
                <Link to="/admin" className={`bottom-nav-item ${isActive('/admin') ? 'active' : ''}`}>
                    <Shield size={18} fill="none" strokeWidth={2} />
                    <span>Console</span>
                </Link>
            )}

            <Link to={currentUser ? "/upload" : "/login"} className={`bottom-nav-item ${isActive('/upload') ? 'active' : ''}`}>
                <Upload size={18} fill="none" strokeWidth={2} />
                <span>Upload</span>
            </Link>

            <Link to={currentUser ? "/profile" : "/login"} className={`bottom-nav-item ${isActive('/profile') || (!currentUser && isActive('/login')) ? 'active' : ''}`}>
                <User size={18} fill="none" strokeWidth={2} />
                <span>{currentUser ? 'Profile' : 'Join'}</span>
            </Link>
        </motion.nav>
    );
};

export default memo(BottomBar);
