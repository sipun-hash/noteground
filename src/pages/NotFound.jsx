import React from 'react';
import { motion } from 'framer-motion';
import { HelpCircle, ArrowLeft, Home } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import SEO from '../components/SEO';

const NotFound = () => {
  const navigate = useNavigate();

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--bg-main)',
      padding: '2rem',
      textAlign: 'center',
      fontFamily: "'Outfit', sans-serif"
    }}>
      <SEO 
        title="404 - Page Not Found" 
        description="The page you are looking for does not exist on Noteground. Return to home to explore and share academic notes." 
        noindex={true}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        style={{
          maxWidth: '500px',
          width: '100%',
          padding: '3rem 2rem',
          borderRadius: '32px',
          background: '#fff',
          boxShadow: 'var(--shadow-dark), var(--shadow-light)',
          position: 'relative',
          overflow: 'hidden'
        }}
      >
        <div style={{
          width: '80px',
          height: '80px',
          borderRadius: '24px',
          background: 'var(--primary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 2rem',
          color: '#fff',
          boxShadow: '0 12px 24px rgba(0,0,0,0.1)'
        }}>
          <HelpCircle size={40} />
        </div>

        <h1 style={{
          fontSize: '3rem',
          fontWeight: '950',
          color: 'var(--primary)',
          marginBottom: '0.5rem',
          letterSpacing: '-1.5px',
          lineHeight: '1'
        }}>
          404
        </h1>

        <h2 style={{
          fontSize: '1.25rem',
          fontWeight: '800',
          color: 'var(--text-main)',
          marginBottom: '1rem',
          letterSpacing: '-0.5px'
        }}>
          Page Not Found
        </h2>

        <p style={{
          fontSize: '0.95rem',
          color: 'var(--text-muted)',
          fontWeight: '600',
          lineHeight: 1.6,
          marginBottom: '2.5rem'
        }}>
          We couldn't find the page you're looking for. It might have been moved, deleted, or the URL might be typed incorrectly.
        </p>

        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem'
        }}>
          <button
            onClick={() => navigate('/')}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              background: 'var(--primary)',
              color: 'white',
              padding: '0.85rem 1.5rem',
              borderRadius: '16px',
              fontWeight: '800',
              fontSize: '0.9rem',
              border: 'none',
              cursor: 'pointer',
              boxShadow: '0 8px 16px rgba(0,0,0,0.05)',
              transition: 'all 0.2s ease'
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.transform = 'translateY(-1px)';
              e.currentTarget.style.boxShadow = '0 10px 20px rgba(0,0,0,0.1)';
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = '0 8px 16px rgba(0,0,0,0.05)';
            }}
          >
            <Home size={18} />
            Back to Home
          </button>

          <button
            onClick={() => navigate(-1)}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              background: 'transparent',
              color: 'var(--text-muted)',
              padding: '0.85rem 1.5rem',
              borderRadius: '16px',
              fontWeight: '800',
              fontSize: '0.9rem',
              border: '1px solid rgba(0,0,0,0.08)',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
            onMouseOver={(e) => {
              e.currentTarget.style.background = '#f8fafc';
            }}
            onMouseOut={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            <ArrowLeft size={18} />
            Go Back
          </button>
        </div>
      </motion.div>
    </div>
  );
};

export default NotFound;
