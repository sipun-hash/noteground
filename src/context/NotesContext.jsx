import React, { createContext, useContext, useRef, useMemo } from 'react';
import { cacheService } from '../services/cacheService';

/**
 * NotesContext — in-memory cache for the home feed and individual note records.
 *
 * Combines stable ref-based state with TTL caching in cacheService:
 * - When Home loads notes, they are automatically indexed by ID and Slug.
 * - Navigating to NoteDetails (/notes/:slug or /notes/:id) retrieves the note instantly.
 * - Supports TTL invalidation and manual flush upon new uploads or note deletions.
 */

const NotesContext = createContext(null);
const HOME_FEED_TTL = 3 * 60 * 1000; // 3 minutes
const NOTE_DETAIL_TTL = 5 * 60 * 1000; // 5 minutes

export const NotesProvider = ({ children }) => {
    const cache = useRef({
        // Home feed
        notes: [],
        recommendedNotes: [],
        lastDoc: null,
        hasMore: true,
        filterOption: 'newest',
        visibleCount: 12,
        hydrated: false,
        lastUpdated: 0,

        // Single-note index maps
        noteById: {},
        noteBySlug: {},
    });

    const api = useMemo(() => ({
        // ── Home feed ──────────────────────────────────────────────────────
        getHomeFeed: () => {
            const current = cache.current;
            // If cache expired (older than 3 minutes), mark as unhydrated
            if (current.hydrated && Date.now() - current.lastUpdated > HOME_FEED_TTL) {
                current.hydrated = false;
            }
            return current;
        },

        setHomeFeed: (patch) => {
            Object.assign(cache.current, patch, { 
                hydrated: true, 
                lastUpdated: Date.now() 
            });

            // Index all notes into single-note lookup maps
            const allNotes = [...(patch.notes || []), ...(patch.recommendedNotes || [])];
            allNotes.forEach(note => {
                if (!note) return;
                if (note.id) {
                    cache.current.noteById[note.id] = note;
                    cacheService.set(`note:id:${note.id}`, note, NOTE_DETAIL_TTL);
                }
                if (note.slug) {
                    cache.current.noteBySlug[note.slug] = note;
                    cacheService.set(`note:slug:${note.slug}`, note, NOTE_DETAIL_TTL);
                }
            });
        },

        isHydrated: () => {
            const current = cache.current;
            if (!current.hydrated) return false;
            if (Date.now() - current.lastUpdated > HOME_FEED_TTL) {
                current.hydrated = false;
                return false;
            }
            return true;
        },

        invalidateHomeFeed: () => {
            cache.current.hydrated = false;
            cache.current.notes = [];
            cache.current.lastDoc = null;
            cache.current.hasMore = true;
            cache.current.lastUpdated = 0;
            cacheService.invalidatePrefix('notes:feed');
        },

        // ── Single note cache ──────────────────────────────────────────────
        getCachedNote: (id) => {
            if (!id) return null;
            return cache.current.noteById[id] || cacheService.get(`note:id:${id}`) || null;
        },

        getCachedNoteBySlug: (slug) => {
            if (!slug) return null;
            return cache.current.noteBySlug[slug] || cacheService.get(`note:slug:${slug}`) || null;
        },

        setCachedNote: (id, note) => {
            if (!note) return;
            if (id) {
                cache.current.noteById[id] = note;
                cacheService.set(`note:id:${id}`, note, NOTE_DETAIL_TTL);
            }
            if (note.slug) {
                cache.current.noteBySlug[note.slug] = note;
                cacheService.set(`note:slug:${note.slug}`, note, NOTE_DETAIL_TTL);
            }
        },

        // Invalidate everything on note add/delete
        invalidateAll: () => {
            cache.current.hydrated = false;
            cache.current.notes = [];
            cache.current.recommendedNotes = [];
            cache.current.lastDoc = null;
            cache.current.noteById = {};
            cache.current.noteBySlug = {};
            cache.current.lastUpdated = 0;
            cacheService.invalidatePrefix('note:');
            cacheService.invalidatePrefix('search:');
        }
    }), []);

    return (
        <NotesContext.Provider value={api}>
            {children}
        </NotesContext.Provider>
    );
};

export const useNotesCache = () => {
    const ctx = useContext(NotesContext);
    if (!ctx) throw new Error('useNotesCache must be used inside <NotesProvider>');
    return ctx;
};

export default NotesContext;
