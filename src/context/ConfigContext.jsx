import React, { createContext, useContext, useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../services/firebase';

const ConfigContext = createContext();

export const ConfigProvider = ({ children }) => {
    const [config, setConfig] = useState({
        siteName: 'Noteground',
        logoURL: '/Untitled design.png',
        brandingTagline: 'THE SMART WAY TO LEARN.',
        heroTitle: 'The Smart Way to Share Notes.',
        heroSubtitle: 'Free academic notes by students, for students.',
        primaryColor: '#2d3436',
        accentColor: '#6366f1',
        bgColor: '#ebf0f3',
        borderRadius: '28',
        fontFamily: "'Outfit', sans-serif",
        maxUploadMB: 5,
        allowedTypes: 'PDF',
        metaDescription: 'Share and download academic notes for free.',
        subjects: ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'Computer Science', 'History', 'Geography'],
        creditsPerUpload: 5,
        downloadCost: 1,
        autoVerifyNotes: false,
        maintenanceMode: false,
        allowGuest: true,
        allowSignups: true,
        showLeaderboard: true,
        showHomeSlider: true,
        supportEmail: 'support@noteground.in',
        githubRepo: 'https://github.com/mrsipun',
        platformVersion: '2.5.0-PRO',
        configLoaded: false,
        broadcast: {
            id: '',
            title: '',
            message: '',
            image: '',
            buttonText: 'Got it',
            buttonLink: '',
            active: false
        }
    });

    useEffect(() => {
        // Safety timeout: if Firebase hasn't responded in 2s, unblock the UI
        // using the safe built-in defaults (allowGuest: true, maintenanceMode: false).
        // This prevents Googlebot and slow connections from being stuck on a spinner.
        const fallbackTimer = setTimeout(() => {
            setConfig(p => {
                if (!p.configLoaded) {
                    console.warn('[Config] Firebase timeout — rendering with defaults.');
                    return { ...p, configLoaded: true };
                }
                return p;
            });
        }, 2000);

        const unsub = onSnapshot(doc(db, 'config', 'site'), (snap) => {
            clearTimeout(fallbackTimer);
            if (snap.exists()) {
                const data = snap.data();
                setConfig(p => ({
                    ...p,
                    ...data,
                    broadcast: data.broadcast || p.broadcast,
                    configLoaded: true
                }));

                // Apply CSS variables globally when config changes
                if (data.primaryColor) document.documentElement.style.setProperty('--primary', data.primaryColor);
                if (data.accentColor) document.documentElement.style.setProperty('--primary-accent', data.accentColor);
                if (data.bgColor) {
                    document.documentElement.style.setProperty('--bg-main', data.bgColor);
                    document.documentElement.style.setProperty('--surface', data.bgColor);
                }
            } else {
                setConfig(p => ({
                    ...p,
                    configLoaded: true
                }));
            }
        }, (error) => {
            clearTimeout(fallbackTimer);
            console.warn("Config fetch failed (likely permissions):", error);
            setConfig(p => ({
                ...p,
                configLoaded: true
            }));
        });

        return () => {
            clearTimeout(fallbackTimer);
            unsub();
        };
    }, []);

    return (
        <ConfigContext.Provider value={config}>
            {children}
        </ConfigContext.Provider>
    );
};

export const useConfig = () => useContext(ConfigContext);
