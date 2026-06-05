import React, { useState } from 'react';
import { collection, getDocs, updateDoc, doc, query, where } from 'firebase/firestore';
import { db } from '../services/firebase';
import { generateSlug } from '../utils/slugify';

const MigrateSlugs = () => {
    const [status, setStatus] = useState('Idle');
    const [progress, setProgress] = useState(0);
    const [total, setTotal] = useState(0);

    const runMigration = async () => {
        try {
            setStatus('Fetching notes without slugs...');
            const notesRef = collection(db, 'notes');
            const snap = await getDocs(notesRef);
            
            const notesToUpdate = snap.docs.filter(doc => !doc.data().slug);
            setTotal(notesToUpdate.length);
            
            if (notesToUpdate.length === 0) {
                setStatus('All notes already have slugs! Migration complete.');
                return;
            }

            setStatus('Migrating...');
            let count = 0;

            for (const document of notesToUpdate) {
                const data = document.data();
                let baseSlug = generateSlug(data.title || 'untitled');
                let finalSlug = baseSlug;
                let slugExists = true;
                let counter = 1;

                while (slugExists) {
                    const slugQuery = query(collection(db, 'notes'), where('slug', '==', finalSlug));
                    const slugSnap = await getDocs(slugQuery);
                    
                    // Note: This is an inefficient query inside a loop, but it's a one-time migration.
                    // For safety, we check if the slug is already taken.
                    if (slugSnap.empty) {
                        slugExists = false;
                    } else {
                        finalSlug = `${baseSlug}-${counter}`;
                        counter++;
                    }
                }

                await updateDoc(doc(db, 'notes', document.id), { slug: finalSlug });
                count++;
                setProgress(count);
            }

            setStatus('Migration successfully completed!');
        } catch (error) {
            console.error('Migration failed:', error);
            setStatus(`Error: ${error.message}`);
        }
    };

    return (
        <div style={{ padding: '4rem', textAlign: 'center', fontFamily: 'sans-serif' }}>
            <h1 style={{ marginBottom: '1rem' }}>Database Slug Migration</h1>
            <p style={{ marginBottom: '2rem' }}>This script will generate and save a unique `slug` field for all existing notes in the database.</p>
            
            <button 
                onClick={runMigration}
                style={{ padding: '1rem 2rem', fontSize: '1rem', background: '#4359E9', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 'bold' }}
            >
                Start Migration
            </button>

            <div style={{ marginTop: '2rem' }}>
                <p>Status: <strong>{status}</strong></p>
                {total > 0 && <p>Progress: {progress} / {total}</p>}
            </div>
        </div>
    );
};

export default MigrateSlugs;
