import React, { createContext, useContext, useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../services/firebase';
import {
    readCachedSitePolicy,
    writeCachedSitePolicy,
    resolveSitePolicyFallback
} from '../utils/sitePolicy';

const ConfigContext = createContext();

export const ConfigProvider = ({ children }) => {
    const [config, setConfig] = useState(() => {
        const cached = readCachedSitePolicy();
        return {
            siteName: 'Noteground',
            logoURL: '/Untitled design.png',
            brandingTagline: 'FIND, UPLOAD & EDIT STUDY PDFS.',
            heroTitle: 'Find & Share Academic Notes.',
            heroSubtitle: 'Search student-shared PDFs for lectures and exams, upload your notes to earn credits, or use client-side PDF tools.',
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
            maintenanceMode: cached?.maintenanceMode ?? false,
            // Defer guest redirect only during brief initial bootstrap; signups always fail closed until live config confirms.
            allowGuest: cached?.allowGuest ?? true,
            allowSignups: false,
            showLeaderboard: true,
            showHomeSlider: true,
            supportEmail: 'support@noteground.in',
            githubRepo: 'https://github.com/mrsipun',
            platformVersion: '2.5.0-PRO',
            configLoaded: false,
            configError: false,
            configTimedOut: false,
            broadcast: {
                id: '',
                title: '',
                message: '',
                image: '',
                buttonText: 'Got it',
                buttonLink: '',
                active: false
            }
        };
    });

    useEffect(() => {
        // Fail-safe timeout: if Firestore doesn't respond in 3s, keep signups closed
        // and fall back to verified cached guest/maintenance policy rather than failing open.
        const fallbackTimer = setTimeout(() => {
            setConfig(p => {
                if (!p.configLoaded && !p.configTimedOut) {
                    console.warn('[Config] Firestore timeout — applying fail-closed fallback policy.');
                    return resolveSitePolicyFallback(p, {
                        reason: 'timeout',
                        cachedPolicy: readCachedSitePolicy()
                    });
                }
                return p;
            });
        }, 3000);

        const unsub = onSnapshot(doc(db, 'config', 'site'), (snap) => {
            clearTimeout(fallbackTimer);
            if (snap.exists()) {
                const data = snap.data();
                writeCachedSitePolicy(data);
                setConfig(p => ({
                    ...p,
                    ...data,
                    broadcast: data.broadcast || p.broadcast,
                    configLoaded: true,
                    configError: false,
                    configTimedOut: false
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
                    allowSignups: false,
                    allowGuest: false,
                    configLoaded: true,
                    configError: false,
                    configTimedOut: false
                }));
            }
        }, (error) => {
            clearTimeout(fallbackTimer);
            console.warn("Config fetch failed — enforcing fail-closed fallback policy:", error);
            setConfig(p => resolveSitePolicyFallback(p, {
                reason: 'error',
                cachedPolicy: readCachedSitePolicy()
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
