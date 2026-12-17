import React from 'react';
import { motion } from 'framer-motion';
import { Shield, Cog, Clock } from 'lucide-react';
import { useConfig } from '../context/ConfigContext';
import SEO from '../components/SEO';

const Maintenance = () => {
  const { siteName } = useConfig();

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
      <SEO title="Maintenance Underway" description="Noteground is currently undergoing scheduled maintenance. We will be back online shortly." noindex={true} />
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
        {/* Animated Background Element */}
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
          style={{
            position: 'absolute',
            top: '-50px',
            right: '-50px',
            opacity: 0.05,
            color: 'var(--primary)'
          }}
        >
          <Cog size={200} />
        </motion.div>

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
          <Shield size={40} />
        </div>

        <h1 style={{
          fontSize: '2rem',
          fontWeight: '950',
          color: 'var(--primary)',
          marginBottom: '1rem',
          letterSpacing: '-1px'
        }}>
          Enhancing Your Experience
        </h1>

        <p style={{
          fontSize: '1rem',
          color: 'var(--text-muted)',
          fontWeight: '600',
          lineHeight: 1.6,
          marginBottom: '2.5rem'
        }}>
          {siteName} is currently undergoing a scheduled upgrade. We'll be back online with a smarter platform shortly. Thanks for your patience!
        </p>

        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1rem',
          background: 'var(--bg-main)',
          padding: '1rem',
          borderRadius: '16px',
          boxShadow: 'var(--shadow-inset)'
        }}>
          <Clock size={18} className="text-primary" />
          <span style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--primary)' }}>
            Estimated completion: ~15 mins
          </span>
        </div>

        <p style={{
          marginTop: '3rem',
          fontSize: '0.75rem',
          fontWeight: '700',
          color: 'var(--text-muted)',
          textTransform: 'uppercase',
          letterSpacing: '1px'
        }}>
          Official Management Protocol
        </p>
      </motion.div>
    </div>
  );
};

export default Maintenance;
