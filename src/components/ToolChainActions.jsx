import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, Minimize2, Droplets, Lock, Unlock, Loader2, ArrowRight } from 'lucide-react';
import { getChainTargets, setHandoffFiles } from '../services/toolHandoffStore';

const ICON_BY_TOOL = {
    'pdf-viewer': Eye,
    'pdf-compressor': Minimize2,
    'pdf-watermark': Droplets,
    'pdf-protect': Lock,
    'pdf-unlock': Unlock
};

/**
 * Reusable compact bar allowing users to pipe a finished/configured PDF output directly into another Workspace tool.
 */
const ToolChainActions = ({
    currentToolId,
    onPrepareFiles,
    fileCount = 1,
    disabled = false,
    title = 'Continue in'
}) => {
    const navigate = useNavigate();
    const [busyToolId, setBusyToolId] = useState(null);
    const targets = getChainTargets(currentToolId, fileCount);

    const handleTrigger = async (tool) => {
        if (disabled || busyToolId || typeof onPrepareFiles !== 'function') return;
        setBusyToolId(tool.id);
        try {
            const output = await onPrepareFiles();
            if (!output || (Array.isArray(output) && output.length === 0)) {
                return;
            }
            setHandoffFiles(output, currentToolId);
            navigate(`${tool.route}?handoff=1`);
        } catch (err) {
            console.warn('[ToolChain] Failed to handoff PDF to next tool:', err);
        } finally {
            setBusyToolId(null);
        }
    };

    if (!targets.length) return null;

    return (
        <div
            style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem',
                paddingTop: '0.55rem',
                marginTop: '0.35rem',
                borderTop: '1px solid rgba(148, 163, 184, 0.25)'
            }}
        >
            <span
                style={{
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    color: '#64748b',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem'
                }}
            >
                <ArrowRight size={11} /> {title}
            </span>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))', gap: '0.42rem', width: '100%' }}>
                {targets.map((tool) => {
                    const Icon = ICON_BY_TOOL[tool.id] || Eye;
                    const isBusy = busyToolId === tool.id;
                    return (
                        <button
                            key={tool.id}
                            type="button"
                            disabled={disabled || Boolean(busyToolId)}
                            onClick={() => handleTrigger(tool)}
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '0.32rem',
                                padding: '0.45rem 0.6rem',
                                borderRadius: '10px',
                                border: '1px solid #e2e8f0',
                                background: '#ffffff',
                                color: '#334155',
                                fontSize: '0.72rem',
                                fontWeight: 550,
                                minWidth: 0,
                                width: '100%',
                                cursor: disabled || busyToolId ? 'not-allowed' : 'pointer',
                                opacity: disabled ? 0.5 : 1,
                                boxShadow: '0 2px 6px rgba(15, 23, 42, 0.05)',
                                transition: 'all 0.15s ease'
                            }}
                        >
                            {isBusy ? <Loader2 size={12} className="spin" /> : <Icon size={12} style={{ flexShrink: 0 }} />}
                            <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{tool.label}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
};

export default ToolChainActions;
