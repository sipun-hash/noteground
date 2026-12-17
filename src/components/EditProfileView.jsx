import React from 'react';
import {
    Camera,
    Check,
    ChevronLeft,
    GraduationCap,
    Loader2,
    ShieldCheck,
    Sparkles,
    Trash2,
    User
} from 'lucide-react';
import {
    isPresetAvatarSelected,
    PROFILE_AVATARS,
    resolveAvatarSrc
} from '../utils/profileAvatars';

const QUICK_MAJORS = [
    'Computer Science',
    'Engineering',
    'Mathematics',
    'Physics',
    'Medical',
    'Commerce'
];

const EditProfileView = ({
    editForm,
    setEditForm,
    savingProfile,
    uploadingPhoto,
    onAvatarUpload,
    onSave,
    onDiscard
}) => {
    const resolvedPreviewSrc = resolveAvatarSrc(editForm.photoURL);
    const displayNamePreview = (editForm.displayName || '').trim() || 'Your Name';
    const academicPreview = [editForm.major?.trim(), editForm.college?.trim()].filter(Boolean).join(' • ');
    const nameLen = (editForm.displayName || '').length;
    const bioLen = (editForm.bio || '').length;

    return (
        <div className="edit-profile-shell">
            <style>{`
                .edit-profile-shell {
                    position: fixed;
                    inset: 0;
                    z-index: 2000;
                    overflow-y: auto;
                    overflow-x: hidden;
                    background: radial-gradient(circle at 85% 0%, rgba(124, 58, 237, 0.07) 0%, transparent 45%), #f8fafc;
                    font-family: var(--font-main, 'Outfit', sans-serif);
                    padding-bottom: 2.25rem;
                    overscroll-behavior-y: contain;
                }

                .edit-topbar {
                    position: sticky;
                    top: 0;
                    z-index: 50;
                    background: rgba(248, 250, 252, 0.88);
                    backdrop-filter: blur(16px);
                    -webkit-backdrop-filter: blur(16px);
                }

                .edit-topbar-inner {
                    max-width: 1040px;
                    margin: 0 auto;
                    padding: 0.85rem 1.25rem;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.75rem;
                }

                .edit-back-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.45rem;
                    background: transparent;
                    border: none;
                    padding: 0.25rem 0.4rem 0.25rem 0;
                    color: #0f172a;
                    cursor: pointer;
                    touch-action: manipulation;
                    transition: color 0.15s ease;
                }

                .edit-back-btn:hover {
                    color: #6d28d9;
                }

                .edit-page-title {
                    font-size: 1.05rem;
                    font-weight: 650;
                    margin: 0;
                    letter-spacing: -0.02em;
                    color: #0f172a;
                }

                .edit-topbar-actions {
                    display: flex;
                    align-items: center;
                    gap: 0.55rem;
                }

                .edit-discard-btn {
                    padding: 0.46rem 0.95rem;
                    border-radius: 999px;
                    background: linear-gradient(180deg, #ffffff 0%, #faf8ff 100%);
                    border: 1px solid rgba(124, 58, 237, 0.14);
                    color: #475569;
                    font-size: 0.76rem;
                    font-weight: 550;
                    cursor: pointer;
                    box-shadow: 0 2px 6px rgba(124, 58, 237, 0.06), inset 0 1px 0 #ffffff;
                    touch-action: manipulation;
                    transition: all 0.15s ease;
                }

                .edit-discard-btn:hover {
                    color: #0f172a;
                    border-color: rgba(124, 58, 237, 0.28);
                }

                .edit-save-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.4rem;
                    padding: 0.48rem 1.05rem;
                    border-radius: 999px;
                    background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
                    border: 1px solid rgba(255, 255, 255, 0.22);
                    color: #ffffff;
                    font-size: 0.76rem;
                    font-weight: 600;
                    cursor: pointer;
                    box-shadow: 0 6px 16px -4px rgba(124, 58, 237, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.24);
                    touch-action: manipulation;
                    transition: transform 0.16s ease, box-shadow 0.16s ease, opacity 0.16s ease;
                }

                .edit-save-btn:hover:not(:disabled) {
                    transform: translateY(-1px);
                    background: linear-gradient(135deg, #8b5cf6 0%, #7c3aed 100%);
                    box-shadow: 0 8px 20px -4px rgba(124, 58, 237, 0.48), inset 0 1px 0 rgba(255, 255, 255, 0.3);
                }

                .edit-save-btn:disabled {
                    opacity: 0.72;
                    cursor: not-allowed;
                }

                .edit-container {
                    max-width: 1040px;
                    margin: 0.5rem auto 0;
                    padding: 0 1.25rem;
                }

                .edit-layout-grid {
                    display: grid;
                    grid-template-columns: 350px minmax(0, 1fr);
                    gap: 1.25rem;
                    align-items: start;
                }

                .edit-surface-card {
                    background: linear-gradient(180deg, #ffffff 0%, #faf8ff 100%);
                    border-radius: 20px;
                    border: 1.5px solid rgba(124, 58, 237, 0.13);
                    box-shadow: 0 12px 28px -14px rgba(124, 58, 237, 0.18), 0 2px 6px rgba(15, 23, 42, 0.03), inset 0 1px 0 #ffffff;
                    overflow: hidden;
                }

                /* Left Preview & Avatar Picker */
                .edit-preview-banner {
                    height: 78px;
                    background: linear-gradient(135deg, #ede9fe 0%, #ddd6fe 55%, #e9d5ff 100%);
                    border-bottom: 1px solid rgba(124, 58, 237, 0.12);
                    position: relative;
                }

                .edit-preview-body {
                    padding: 0 1.25rem 1.25rem;
                    text-align: center;
                }

                .edit-avatar-stage {
                    position: relative;
                    width: 88px;
                    height: 88px;
                    margin: -44px auto 0.75rem;
                }

                .edit-avatar-ring {
                    width: 88px;
                    height: 88px;
                    border-radius: 50%;
                    padding: 3px;
                    background: linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%);
                    box-shadow: 0 10px 22px -6px rgba(124, 58, 237, 0.38);
                }

                .edit-avatar-inner {
                    width: 100%;
                    height: 100%;
                    border-radius: 50%;
                    overflow: hidden;
                    background: #f5f3ff;
                    border: 2.5px solid #ffffff;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }

                .edit-camera-fab {
                    position: absolute;
                    bottom: 0;
                    right: 0;
                    width: 28px;
                    height: 28px;
                    border-radius: 50%;
                    background: #0f172a;
                    color: #ffffff;
                    border: 2px solid #ffffff;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    cursor: pointer;
                    box-shadow: 0 4px 10px rgba(15, 23, 42, 0.22);
                    transition: transform 0.15s ease, background 0.15s ease;
                }

                .edit-camera-fab:hover {
                    transform: scale(1.08);
                    background: #6d28d9;
                }

                .edit-preview-name {
                    font-size: 0.98rem;
                    font-weight: 650;
                    color: #0f172a;
                    margin: 0 0 0.2rem;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                .edit-preview-meta {
                    font-size: 0.73rem;
                    font-weight: 500;
                    color: #64748b;
                    margin: 0 0 0.95rem;
                    min-height: 1rem;
                }

                /* Avatar Picker Well */
                .edit-avatar-well {
                    background: linear-gradient(135deg, #f5f3ff 0%, #ede9fe 52%, #f3e8ff 100%);
                    border: 1.5px solid rgba(124, 58, 237, 0.15);
                    box-shadow: inset 0 5px 12px rgba(124, 58, 237, 0.09), inset 0 -5px 12px rgba(255, 255, 255, 0.85);
                    border-radius: 16px;
                    padding: 0.85rem;
                    text-align: left;
                }

                .edit-avatar-well-head {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.5rem;
                    margin-bottom: 0.65rem;
                }

                .edit-avatar-grid {
                    display: grid;
                    grid-template-columns: repeat(4, minmax(0, 1fr));
                    gap: 0.55rem;
                }

                .edit-avatar-option {
                    position: relative;
                    aspect-ratio: 1;
                    border-radius: 14px;
                    padding: 3px;
                    background: linear-gradient(180deg, #ffffff 0%, #faf8ff 100%);
                    border: 1.5px solid rgba(124, 58, 237, 0.12);
                    box-shadow: 0 3px 8px rgba(124, 58, 237, 0.08), inset 0 1px 0 #ffffff;
                    cursor: pointer;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    overflow: hidden;
                    touch-action: manipulation;
                    transition: transform 0.15s ease, border-color 0.15s ease, box-shadow 0.15s ease;
                }

                .edit-avatar-option:hover {
                    transform: translateY(-2px);
                    border-color: rgba(124, 58, 237, 0.38);
                }

                .edit-avatar-option.selected {
                    border-color: #7c3aed;
                    box-shadow: 0 0 0 2.5px rgba(124, 58, 237, 0.22), 0 6px 14px rgba(124, 58, 237, 0.22);
                }

                .edit-avatar-check {
                    position: absolute;
                    top: 3px;
                    right: 3px;
                    width: 16px;
                    height: 16px;
                    border-radius: 50%;
                    background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
                    color: #ffffff;
                    border: 1.5px solid #ffffff;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }

                .edit-avatar-footer-actions {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 0.5rem;
                    margin-top: 0.75rem;
                }

                .edit-upload-photo-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.35rem;
                    padding: 0.38rem 0.75rem;
                    border-radius: 999px;
                    background: #ffffff;
                    border: 1px solid rgba(124, 58, 237, 0.18);
                    color: #5b21b6;
                    font-size: 0.72rem;
                    font-weight: 600;
                    cursor: pointer;
                    box-shadow: 0 2px 6px rgba(124, 58, 237, 0.08);
                    transition: border-color 0.15s ease, background 0.15s ease;
                }

                .edit-upload-photo-btn:hover {
                    border-color: rgba(124, 58, 237, 0.36);
                    background: #faf5ff;
                }

                .edit-remove-photo-btn {
                    display: inline-flex;
                    align-items: center;
                    gap: 0.3rem;
                    padding: 0.3rem 0.5rem;
                    border-radius: 999px;
                    background: transparent;
                    border: none;
                    color: #ef4444;
                    font-size: 0.71rem;
                    font-weight: 550;
                    cursor: pointer;
                }

                /* Right Form Cards */
                .edit-form-stack {
                    display: flex;
                    flex-direction: column;
                    gap: 1rem;
                }

                .edit-section-inner {
                    padding: 1.15rem 1.25rem;
                }

                .edit-section-heading {
                    display: flex;
                    align-items: center;
                    gap: 0.45rem;
                    font-size: 0.84rem;
                    font-weight: 650;
                    color: #0f172a;
                    margin-bottom: 0.9rem;
                }

                .edit-field-row {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    margin-bottom: 0.35rem;
                }

                .edit-field-label {
                    font-size: 0.74rem;
                    font-weight: 550;
                    color: #334155;
                }

                .edit-field-counter {
                    font-size: 0.68rem;
                    color: #94a3b8;
                }

                .edit-depth-input {
                    width: 100%;
                    padding: 0.66rem 0.9rem;
                    border-radius: 12px;
                    font-size: 0.84rem;
                    font-weight: 450;
                    color: #0f172a;
                    background: #ffffff;
                    border: 1px solid rgba(124, 58, 237, 0.15);
                    box-shadow: inset 0 2px 5px rgba(124, 58, 237, 0.05), 0 1px 2px rgba(15, 23, 42, 0.02);
                    outline: none;
                    font-family: inherit;
                    transition: border-color 0.15s ease, box-shadow 0.15s ease;
                }

                .edit-depth-input::placeholder {
                    font-size: 0.74rem;
                    font-weight: 400;
                    color: rgba(148, 163, 184, 0.78);
                    opacity: 1;
                }

                .edit-depth-input:focus {
                    border-color: rgba(124, 58, 237, 0.48);
                    box-shadow: 0 0 0 3px rgba(124, 58, 237, 0.13);
                }

                .edit-academic-grid {
                    display: grid;
                    grid-template-columns: repeat(2, minmax(0, 1fr));
                    gap: 0.85rem;
                }

                .edit-major-chips {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 0.35rem;
                    margin-top: 0.7rem;
                }

                .edit-major-chip {
                    padding: 0.28rem 0.7rem;
                    border-radius: 999px;
                    font-size: 0.7rem;
                    font-weight: 550;
                    color: #475569;
                    background: linear-gradient(180deg, #ffffff 0%, #faf8ff 100%);
                    border: 1px solid rgba(124, 58, 237, 0.13);
                    cursor: pointer;
                    touch-action: manipulation;
                    transition: all 0.14s ease;
                }

                .edit-major-chip:hover {
                    border-color: rgba(124, 58, 237, 0.35);
                    color: #5b21b6;
                }

                .edit-major-chip.active {
                    background: linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%);
                    color: #ffffff;
                    border-color: transparent;
                }

                .edit-visibility-note {
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    gap: 0.45rem;
                    padding: 0.7rem 1rem;
                    border-radius: 14px;
                    background: rgba(16, 185, 129, 0.07);
                    border: 1px solid rgba(16, 185, 129, 0.15);
                    color: #047857;
                    font-size: 0.73rem;
                    font-weight: 500;
                }

                @media (max-width: 900px) {
                    .edit-layout-grid {
                        grid-template-columns: 1fr;
                    }
                    .edit-topbar-inner {
                        padding: 0.75rem 0.95rem;
                    }
                    .edit-container {
                        padding: 0 0.85rem;
                    }
                }

                @media (max-width: 560px) {
                    .edit-academic-grid {
                        grid-template-columns: 1fr;
                    }
                }
            `}</style>

            {/* Clean Sticky Header */}
            <header className="edit-topbar">
                <div className="edit-topbar-inner">
                    <button
                        type="button"
                        onClick={onDiscard}
                        className="edit-back-btn"
                        aria-label="Back to Profile"
                    >
                        <ChevronLeft size={20} strokeWidth={2.2} />
                        <h1 className="edit-page-title">Edit Profile</h1>
                    </button>

                    <div className="edit-topbar-actions">
                        <button
                            type="button"
                            onClick={onDiscard}
                            className="edit-discard-btn"
                        >
                            Discard
                        </button>
                        <button
                            type="submit"
                            form="edit-profile-form"
                            disabled={savingProfile}
                            className="edit-save-btn"
                        >
                            {savingProfile ? (
                                <>
                                    <Loader2 size={14} className="animate-spin" />
                                    <span>Saving...</span>
                                </>
                            ) : (
                                <>
                                    <Check size={14} strokeWidth={2.4} />
                                    <span>Save Changes</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </header>

            <form id="edit-profile-form" onSubmit={onSave} className="edit-container">
                <div className="edit-layout-grid">
                    {/* Left Column: Live Profile Preview + Avatar Gallery */}
                    <section className="edit-surface-card" aria-label="Profile Picture and Avatar Picker">
                        <div className="edit-preview-banner" />

                        <div className="edit-preview-body">
                            <div className="edit-avatar-stage">
                                <div className="edit-avatar-ring">
                                    <div className="edit-avatar-inner">
                                        {uploadingPhoto ? (
                                            <Loader2 size={24} className="animate-spin" color="#7c3aed" />
                                        ) : resolvedPreviewSrc ? (
                                            <img
                                                src={resolvedPreviewSrc}
                                                alt={`${displayNamePreview} avatar preview`}
                                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                            />
                                        ) : (
                                            <User size={32} color="#7c3aed" strokeWidth={1.6} />
                                        )}
                                    </div>
                                </div>

                                <label
                                    className="edit-camera-fab"
                                    title="Upload custom profile picture"
                                    style={{ opacity: uploadingPhoto ? 0.55 : 1, pointerEvents: uploadingPhoto ? 'none' : 'auto' }}
                                >
                                    {uploadingPhoto ? <Loader2 size={12} className="animate-spin" /> : <Camera size={13} />}
                                    <input
                                        type="file"
                                        accept="image/*"
                                        onChange={onAvatarUpload}
                                        style={{ display: 'none' }}
                                        disabled={uploadingPhoto}
                                    />
                                </label>
                            </div>

                            <h2 className="edit-preview-name">{displayNamePreview}</h2>
                            <p className="edit-preview-meta">
                                {academicPreview || 'Add your college or field of study'}
                            </p>

                            {/* Built-in Avatar Gallery */}
                            <div className="edit-avatar-well">
                                <div className="edit-avatar-well-head">
                                    <span style={{ fontSize: '0.74rem', fontWeight: '650', color: '#4c1d95' }}>
                                        Choose an Avatar
                                    </span>
                                    <span style={{ fontSize: '0.66rem', fontWeight: '500', color: '#6d28d9' }}>
                                        {PROFILE_AVATARS.length} Styles
                                    </span>
                                </div>

                                <div className="edit-avatar-grid" role="radiogroup" aria-label="Available Avatars">
                                    {PROFILE_AVATARS.map((preset) => {
                                        const selected = isPresetAvatarSelected(editForm.photoURL, preset);
                                        return (
                                            <button
                                                key={preset.id}
                                                type="button"
                                                role="radio"
                                                aria-checked={selected}
                                                aria-label={`Select ${preset.label} avatar`}
                                                title={preset.label}
                                                onClick={() => setEditForm((p) => ({ ...p, photoURL: preset.remoteUrl }))}
                                                className={`edit-avatar-option ${selected ? 'selected' : ''}`}
                                            >
                                                <img
                                                    src={preset.localSrc}
                                                    alt={preset.label}
                                                    style={{ width: '100%', height: '100%', borderRadius: '10px', objectFit: 'cover' }}
                                                />
                                                {selected && (
                                                    <span className="edit-avatar-check" aria-hidden="true">
                                                        <Check size={10} strokeWidth={3} />
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>

                                <div className="edit-avatar-footer-actions">
                                    <label
                                        className="edit-upload-photo-btn"
                                        style={{ opacity: uploadingPhoto ? 0.6 : 1, pointerEvents: uploadingPhoto ? 'none' : 'auto' }}
                                    >
                                        <Camera size={12} />
                                        <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
                                        <input
                                            type="file"
                                            accept="image/*"
                                            onChange={onAvatarUpload}
                                            style={{ display: 'none' }}
                                            disabled={uploadingPhoto}
                                        />
                                    </label>

                                    {editForm.photoURL && (
                                        <button
                                            type="button"
                                            onClick={() => setEditForm((p) => ({ ...p, photoURL: '' }))}
                                            className="edit-remove-photo-btn"
                                        >
                                            <Trash2 size={12} />
                                            <span>Remove</span>
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Right Column: Clean Form Cards */}
                    <div className="edit-form-stack">
                        {/* Identity & Bio Card */}
                        <section className="edit-surface-card edit-section-inner" aria-label="Identity and Bio">
                            <div className="edit-section-heading">
                                <Sparkles size={15} color="#7c3aed" strokeWidth={2} />
                                <span>Identity & Bio</span>
                            </div>

                            <div style={{ marginBottom: '0.95rem' }}>
                                <div className="edit-field-row">
                                    <label htmlFor="edit-display-name" className="edit-field-label">
                                        Display Name
                                    </label>
                                    <span className="edit-field-counter">{nameLen}/80</span>
                                </div>
                                <input
                                    id="edit-display-name"
                                    type="text"
                                    required
                                    maxLength={80}
                                    value={editForm.displayName}
                                    onChange={(e) => setEditForm((p) => ({ ...p, displayName: e.target.value }))}
                                    placeholder="e.g. Aarav Sharma"
                                    className="edit-depth-input"
                                />
                            </div>

                            <div>
                                <div className="edit-field-row">
                                    <label htmlFor="edit-personal-bio" className="edit-field-label">
                                        Personal Bio
                                    </label>
                                    <span className="edit-field-counter">{bioLen}/500</span>
                                </div>
                                <textarea
                                    id="edit-personal-bio"
                                    maxLength={500}
                                    value={editForm.bio}
                                    onChange={(e) => setEditForm((p) => ({ ...p, bio: e.target.value }))}
                                    placeholder="Share what subjects you study or what kind of notes you upload..."
                                    className="edit-depth-input"
                                    style={{ minHeight: '96px', resize: 'vertical', lineHeight: 1.5 }}
                                />
                            </div>
                        </section>

                        {/* Academic Info Card */}
                        <section className="edit-surface-card edit-section-inner" aria-label="Academic Details">
                            <div className="edit-section-heading">
                                <GraduationCap size={16} color="#7c3aed" strokeWidth={2} />
                                <span>Academic Details</span>
                            </div>

                            <div className="edit-academic-grid">
                                <div>
                                    <div className="edit-field-row">
                                        <label htmlFor="edit-institution" className="edit-field-label">
                                            Institution
                                        </label>
                                    </div>
                                    <input
                                        id="edit-institution"
                                        type="text"
                                        maxLength={120}
                                        value={editForm.college}
                                        onChange={(e) => setEditForm((p) => ({ ...p, college: e.target.value }))}
                                        placeholder="University / College name"
                                        className="edit-depth-input"
                                    />
                                </div>

                                <div>
                                    <div className="edit-field-row">
                                        <label htmlFor="edit-major" className="edit-field-label">
                                            Field of Study
                                        </label>
                                    </div>
                                    <input
                                        id="edit-major"
                                        type="text"
                                        maxLength={120}
                                        value={editForm.major}
                                        onChange={(e) => setEditForm((p) => ({ ...p, major: e.target.value }))}
                                        placeholder="Degree / Major"
                                        className="edit-depth-input"
                                    />
                                </div>
                            </div>

                            <div className="edit-major-chips" aria-label="Quick field suggestions">
                                {QUICK_MAJORS.map((field) => {
                                    const active = (editForm.major || '').trim().toLowerCase() === field.toLowerCase();
                                    return (
                                        <button
                                            key={field}
                                            type="button"
                                            onClick={() => setEditForm((p) => ({ ...p, major: field }))}
                                            className={`edit-major-chip ${active ? 'active' : ''}`}
                                        >
                                            {field}
                                        </button>
                                    );
                                })}
                            </div>
                        </section>

                        {/* Public Visibility Note */}
                        <div className="edit-visibility-note">
                            <ShieldCheck size={15} strokeWidth={2} style={{ flexShrink: 0 }} />
                            <span>Your display name, avatar, and academic info appear on your published notes.</span>
                        </div>
                    </div>
                </div>
            </form>
        </div>
    );
};

export default EditProfileView;
