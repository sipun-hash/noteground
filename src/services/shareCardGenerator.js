import { encodeQrMatrix } from '../utils/qrMatrix.js';

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1350;

/**
 * Builds a clean, safe JPEG filename for the generated share card.
 */
export const sanitizeShareFilename = (title, page = 1) => {
    const cleanBase = String(title || 'noteground_note')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 48) || 'noteground_note';
    const pageNum = Math.max(1, Number(page) || 1);
    return `${cleanBase}_p${pageNum}_noteground.jpg`;
};

/**
 * Word-wraps text to fit within maxWidth, capping at maxLines with an ellipsis if overflowed.
 */
export const wrapCanvasLines = (ctx, text, maxWidth, maxLines = 2) => {
    const normalized = String(text || '').trim().replace(/\s+/g, ' ');
    if (!normalized) return [''];

    const measure = (str) => (ctx && typeof ctx.measureText === 'function' ? ctx.measureText(str).width : str.length * 18);
    const words = normalized.split(' ');
    const lines = [];
    let current = '';

    for (let i = 0; i < words.length; i++) {
        const word = words[i];
        const candidate = current ? `${current} ${word}` : word;
        if (measure(candidate) <= maxWidth) {
            current = candidate;
            continue;
        }

        if (lines.length + 1 >= maxLines) {
            let truncated = current || word;
            while (truncated.length > 1 && measure(`${truncated}…`) > maxWidth) {
                truncated = truncated.slice(0, -1).trimEnd();
            }
            lines.push(`${truncated}…`);
            return lines;
        }

        if (current) {
            lines.push(current);
            current = word;
        } else {
            // Single extra-long token
            let token = word;
            while (token.length > 1 && measure(`${token}…`) > maxWidth) {
                token = token.slice(0, -1);
            }
            lines.push(`${token}…`);
            current = '';
        }
    }

    if (current && lines.length < maxLines) {
        lines.push(current);
    }

    return lines;
};

/**
 * Computes aspect-ratio-preserving contained rectangle inside a target bounding box.
 */
export const computeContainedRect = (srcW, srcH, boxX, boxY, boxW, boxH) => {
    if (!srcW || !srcH || srcW <= 0 || srcH <= 0) {
        return { x: boxX, y: boxY, width: boxW, height: boxH };
    }
    const scale = Math.min(boxW / srcW, boxH / srcH);
    const width = Math.round(srcW * scale);
    const height = Math.round(srcH * scale);
    const x = Math.round(boxX + (boxW - width) / 2);
    const y = Math.round(boxY + (boxH - height) / 2);
    return { x, y, width, height };
};

/**
 * Normalizes note display fields for consistent share card rendering.
 */
export const buildShareCardMetadata = (note = {}, page = 1, shareUrl = 'https://noteground.in') => {
    const ratings = note?.ratings || {};
    const ratingValues = Object.values(ratings);
    const avgRating = ratingValues.length
        ? (ratingValues.reduce((sum, v) => sum + Number(v || 0), 0) / ratingValues.length).toFixed(1)
        : null;

    const totalPages = Number(note?.pages) || Number(page) || 1;
    const downloads = Number(note?.downloadCount ?? note?.downloads ?? 0);
    const safeUrl = String(shareUrl || 'https://noteground.in').trim() || 'https://noteground.in';

    let shortUrl = 'noteground.in';
    try {
        const parsed = new URL(safeUrl);
        const path = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : '';
        shortUrl = `${parsed.host}${path}`;
    } catch {
        shortUrl = safeUrl;
    }

    return {
        title: String(note?.title || 'Academic Study Note').trim(),
        subject: String(note?.subject || 'Study Notes').trim().toUpperCase(),
        uploader: String(note?.userName || 'Student').trim(),
        pagesLabel: `${totalPages} ${totalPages === 1 ? 'Page' : 'Pages'}`,
        ratingLabel: avgRating ? `★ ${avgRating} (${ratingValues.length})` : '★ Community PDF',
        downloadsLabel: downloads > 0 ? `${downloads} ${downloads === 1 ? 'Download' : 'Downloads'}` : 'Free Download',
        brandHost: 'noteground.in',
        shortUrl: shortUrl.length > 44 ? `${shortUrl.slice(0, 41)}…` : shortUrl,
        qrPayload: safeUrl.length <= 180 ? safeUrl : 'https://noteground.in'
    };
};

const drawRoundedRectPath = (ctx, x, y, w, h, r) => {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
};

const drawPill = (ctx, x, y, label, bgColor, textColor, borderColor = null) => {
    ctx.save();
    ctx.font = '700 22px "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = Math.round(textW + 34);
    const pillH = 44;

    drawRoundedRectPath(ctx, x, y, pillW, pillH, 22);
    ctx.fillStyle = bgColor;
    ctx.fill();
    if (borderColor) {
        ctx.strokeStyle = borderColor;
        ctx.lineWidth = 1.5;
        ctx.stroke();
    }

    ctx.fillStyle = textColor;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 17, y + pillH / 2 + 1);
    ctx.restore();
    return pillW;
};

const drawQrOnCanvas = (ctx, payload, boxX, boxY, boxSize) => {
    const qr = encodeQrMatrix(payload);
    const quiet = 2;
    const totalModules = qr.size + quiet * 2;
    const cellSize = boxSize / totalModules;

    // White QR badge backing
    drawRoundedRectPath(ctx, boxX, boxY, boxSize, boxSize, 16);
    ctx.fillStyle = '#ffffff';
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    for (let r = 0; r < qr.size; r++) {
        for (let c = 0; c < qr.size; c++) {
            if (qr.modules[r][c]) {
                const mx = boxX + (c + quiet) * cellSize;
                const my = boxY + (r + quiet) * cellSize;
                ctx.fillRect(Math.floor(mx), Math.floor(my), Math.ceil(cellSize), Math.ceil(cellSize));
            }
        }
    }
};

/**
 * Draws the complete 1080x1350 branded Noteground share card onto the provided canvas.
 */
export const drawBrandedShareCard = ({ canvas, note, page = 1, shareUrl, previewImage = null }) => {
    if (!canvas) throw new Error('Canvas element is required.');
    canvas.width = SHARE_CARD_WIDTH;
    canvas.height = SHARE_CARD_HEIGHT;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Unable to acquire 2D context.');

    const meta = buildShareCardMetadata(note, page, shareUrl);

    // 1. Soft light studio canvas backdrop
    const bgGrad = ctx.createLinearGradient(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
    bgGrad.addColorStop(0, '#f8fafc');
    bgGrad.addColorStop(0.55, '#eef2ff');
    bgGrad.addColorStop(1, '#e0e7ff');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);

    // Inner elevated white card frame
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 14;
    drawRoundedRectPath(ctx, 40, 36, SHARE_CARD_WIDTH - 80, SHARE_CARD_HEIGHT - 72, 34);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();

    ctx.save();
    drawRoundedRectPath(ctx, 40, 36, SHARE_CARD_WIDTH - 80, SHARE_CARD_HEIGHT - 72, 34);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // 2. Top Brand Bar + Subject Pill
    drawRoundedRectPath(ctx, 76, 68, 44, 44, 12);
    ctx.fillStyle = '#4f46e5';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 24px "Segoe UI", -apple-system, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.fillText('N', 98, 91);

    ctx.fillStyle = '#0f172a';
    ctx.font = '800 28px "Segoe UI", -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Noteground', 134, 91);

    // Subject pill on right
    ctx.save();
    ctx.font = '800 20px "Segoe UI", -apple-system, sans-serif';
    const subjLabel = meta.subject.length > 26 ? `${meta.subject.slice(0, 24)}…` : meta.subject;
    const subjW = Math.round(ctx.measureText(subjLabel).width + 34);
    const subjX = SHARE_CARD_WIDTH - 76 - subjW;
    drawRoundedRectPath(ctx, subjX, 68, subjW, 44, 22);
    ctx.fillStyle = '#eef2ff';
    ctx.fill();
    ctx.fillStyle = '#4338ca';
    ctx.textAlign = 'center';
    ctx.fillText(subjLabel, subjX + subjW / 2, 91);
    ctx.restore();

    // 3. Page-1 Preview Showcase Box
    const stageX = 76;
    const stageY = 136;
    const stageW = SHARE_CARD_WIDTH - 152; // 928px
    const stageH = 716;

    drawRoundedRectPath(ctx, stageX, stageY, stageW, stageH, 24);
    ctx.fillStyle = '#f1f5f9';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.stroke();

    const innerPad = 24;
    if (previewImage && previewImage.width > 0 && previewImage.height > 0) {
        const rect = computeContainedRect(
            previewImage.width,
            previewImage.height,
            stageX + innerPad,
            stageY + innerPad,
            stageW - innerPad * 2,
            stageH - innerPad * 2
        );

        ctx.save();
        ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
        ctx.shadowBlur = 28;
        ctx.shadowOffsetY = 10;
        drawRoundedRectPath(ctx, rect.x, rect.y, rect.width, rect.height, 14);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.restore();

        ctx.save();
        drawRoundedRectPath(ctx, rect.x, rect.y, rect.width, rect.height, 14);
        ctx.clip();
        ctx.drawImage(previewImage, rect.x, rect.y, rect.width, rect.height);
        ctx.restore();
    } else {
        // Fallback document cover frame when image could not be fetched
        const docW = 420;
        const docH = 560;
        const docX = stageX + (stageW - docW) / 2;
        const docY = stageY + (stageH - docH) / 2;
        drawRoundedRectPath(ctx, docX, docY, docW, docH, 18);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#cbd5e1';
        for (let lineIdx = 0; lineIdx < 6; lineIdx++) {
            const lineW = lineIdx % 2 === 0 ? 310 : 240;
            drawRoundedRectPath(ctx, docX + 55, docY + 110 + lineIdx * 56, lineW, 18, 9);
            ctx.fill();
        }
    }

    // Corner Page Badge on showcase
    ctx.save();
    ctx.font = '700 20px "Segoe UI", -apple-system, sans-serif';
    const pgTag = `Page ${page} · ${meta.pagesLabel}`;
    const pgW = Math.round(ctx.measureText(pgTag).width + 30);
    drawRoundedRectPath(ctx, stageX + stageW - pgW - 18, stageY + 18, pgW, 38, 19);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pgTag, stageX + stageW - pgW / 2 - 18, stageY + 38);
    ctx.restore();

    // 4. Note Title & Metric Pills
    ctx.save();
    ctx.font = '800 42px "Segoe UI", -apple-system, sans-serif';
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    const titleLines = wrapCanvasLines(ctx, meta.title, stageW, 2);
    titleLines.forEach((line, idx) => {
        ctx.fillText(line, 76, 884 + idx * 52);
    });
    ctx.restore();

    const pillsY = titleLines.length > 1 ? 1004 : 964;
    let cursorX = 76;
    cursorX += drawPill(ctx, cursorX, pillsY, meta.ratingLabel, '#fef3c7', '#92400e', '#fde68a') + 12;
    cursorX += drawPill(ctx, cursorX, pillsY, meta.pagesLabel, '#f1f5f9', '#334155', '#e2e8f0') + 12;
    cursorX += drawPill(ctx, cursorX, pillsY, meta.downloadsLabel, '#ecfdf5', '#065f46', '#a7f3d0') + 12;

    if (cursorX + 180 < SHARE_CARD_WIDTH - 76) {
        drawPill(ctx, cursorX, pillsY, `By ${meta.uploader}`, '#f8fafc', '#475569', '#e2e8f0');
    }

    // 5. Footer Banner ("noteground.in" + Scannable QR Code)
    const footX = 76;
    const footY = 1106;
    const footW = SHARE_CARD_WIDTH - 152;
    const footH = 172;

    const footGrad = ctx.createLinearGradient(footX, footY, footX + footW, footY + footH);
    footGrad.addColorStop(0, '#0f172a');
    footGrad.addColorStop(1, '#1e1b4b');
    drawRoundedRectPath(ctx, footX, footY, footW, footH, 24);
    ctx.fillStyle = footGrad;
    ctx.fill();

    ctx.save();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 34px "Segoe UI", -apple-system, sans-serif';
    ctx.fillText(meta.brandHost, footX + 32, footY + 28);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 22px "Segoe UI", -apple-system, sans-serif';
    ctx.fillText('Scan QR code to read & download PDF free', footX + 32, footY + 76);

    ctx.fillStyle = '#a5b4fc';
    ctx.font = '600 18px "Segoe UI", -apple-system, sans-serif';
    ctx.fillText(meta.shortUrl, footX + 32, footY + 114);
    ctx.restore();

    const qrBoxSize = 136;
    drawQrOnCanvas(
        ctx,
        meta.qrPayload,
        footX + footW - qrBoxSize - 18,
        footY + (footH - qrBoxSize) / 2,
        qrBoxSize
    );

    return {
        width: SHARE_CARD_WIDTH,
        height: SHARE_CARD_HEIGHT,
        meta
    };
};

const loadCorsImage = (url, timeoutMs = 4500) => {
    if (!url || typeof Image === 'undefined') return Promise.resolve(null);
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        const timer = setTimeout(() => resolve(null), timeoutMs);
        img.onload = () => {
            clearTimeout(timer);
            resolve(img);
        };
        img.onerror = () => {
            clearTimeout(timer);
            resolve(null);
        };
        img.src = url;
    });
};

/**
 * Loads the PDF preview page image, renders the 1080x1350 branded card on an offscreen canvas,
 * and exports a File + dataUrl ready for navigator.share({ files }) or modal preview.
 */
export const generateBrandedShareCardFile = async ({ note, page = 1, previewUrl, shareUrl }) => {
    const previewImage = await loadCorsImage(previewUrl);
    const canvas = document.createElement('canvas');

    drawBrandedShareCard({
        canvas,
        note,
        page,
        shareUrl,
        previewImage
    });

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
    if (!blob) {
        throw new Error('Failed to export branded share card image.');
    }

    const fileName = sanitizeShareFilename(note?.title, page);
    const file = new File([blob], fileName, { type: 'image/jpeg' });
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);

    return {
        file,
        dataUrl,
        width: SHARE_CARD_WIDTH,
        height: SHARE_CARD_HEIGHT
    };
};
