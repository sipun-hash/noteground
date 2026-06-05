import React, { createContext, useContext, useRef, useState } from 'react';

/**
 * NotesContext — in-memory cache for the home feed.
 *
 * Why a ref-based cache instead of plain state?
 * - Updating context state re-renders every consumer.
 * - We only need consumers (Home) to re-render when they explicitly pull
 *   data out of the cache, not on every cache write.
 * - So we store the raw data in a ref (no re-render on write) and expose
 *   a tiny stable API for Home.jsx to read / write it.
 */

const NotesContext = createContext(null);

export const NotesProvider = ({ children }) => {
    // We use a single mutable ref object so writes never trigger re-renders
    // in unrelated parts of the tree.
    const cache = useRef({
        // Home feed
        notes: [],
        recommendedNotes: [],
        lastDoc: null,
        hasMore: true,
        filterOption: 'newest',
        visibleCount: 12,
        hydrated: false,      // true once the first fetch has completed

        // NoteDetails single-note cache  { [id]: noteObject }
        noteById: {},
    });

    // Expose stable read / write helpers (never changes reference → no re-renders)
    const api = useRef({
        // ── Home feed ──────────────────────────────────────────────────────
        getHomeFeed: () => cache.current,

        setHomeFeed: (patch) => {
            Object.assign(cache.current, patch, { hydrated: true });
        },

        isHydrated: () => cache.current.hydrated,

        invalidateHomeFeed: () => {
            cache.current.hydrated = false;
            cache.current.notes = [];
            cache.current.lastDoc = null;
            cache.current.hasMore = true;
        },

        // ── Single note cache ──────────────────────────────────────────────
        getCachedNote: (id) => cache.current.noteById[id] || null,

        setCachedNote: (id, note) => {
            cache.current.noteById[id] = note;
        },
    });

    return (
        <NotesContext.Provider value={api.current}>
            {children}
        </NotesContext.Provider>
    );
};

export const useNotesCache = () => {
    const ctx = useContext(NotesContext);
    if (!ctx) throw new Error('useNotesCache must be used inside <NotesProvider>');
    return ctx;
};
