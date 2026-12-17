import { degrees } from 'pdf-lib';

export function canEncodeWinAnsi(font, text) {
    if (!font || typeof text !== 'string') return false;
    try {
        font.encodeText(text);
        return true;
    } catch {
        return false;
    }
}

export function sanitizeWinAnsiFallback(font, text) {
    const chars = Array.from(String(text || ''));
    return chars
        .map((ch) => {
            if (canEncodeWinAnsi(font, ch)) return ch;
            if (ch === '✓' || ch === '✔') return '[ok]';
            if (ch === '✗' || ch === '✘') return '[x]';
            if (ch === '→') return '->';
            if (ch === '←') return '<-';
            return '?';
        })
        .join('');
}

function resolveCanvasFontFamily(fontFamily = 'Helvetica') {
    const raw = String(fontFamily || '').toLowerCase();
    if (raw.includes('courier')) return '"Courier New", Courier, monospace';
    if (raw.includes('times')) return '"Times New Roman", Times, Georgia, serif';
    return 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif';
}

function rgbObjToCss(colorRgb, alpha = 1) {
    const to255 = (v) => Math.max(0, Math.min(255, Math.round((Number(v) || 0) * 255)));
    const r = to255(colorRgb?.red ?? colorRgb?.r ?? 0);
    const g = to255(colorRgb?.green ?? colorRgb?.g ?? 0);
    const b = to255(colorRgb?.blue ?? colorRgb?.b ?? 0);
    return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha))})`;
}

async function renderUnicodeTextPng(text, { size = 14, color, fontFamily = 'Helvetica', bold = false }) {
    if (typeof document === 'undefined') return null;
    const scale = 3;
    const cssFont = `${bold ? '700' : '500'} ${size * scale}px ${resolveCanvasFontFamily(fontFamily)}`;

    const measureCanvas = document.createElement('canvas');
    const measureCtx = measureCanvas.getContext('2d');
    if (!measureCtx) return null;
    measureCtx.font = cssFont;
    const metrics = measureCtx.measureText(text);
    const padX = Math.ceil(size * 0.25);
    const padY = Math.ceil(size * 0.3);
    const ptW = Math.max(size * 0.6, metrics.width / scale + padX * 2);
    const ptH = Math.max(size * 1.35, size + padY * 2);

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(4, Math.ceil(ptW * scale));
    canvas.height = Math.max(4, Math.ceil(ptH * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.font = cssFont;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = rgbObjToCss(color, 1);
    ctx.fillText(text, padX * scale, (size + padY * 0.65) * scale);

    const blob = await new Promise((resolve) => {
        if (typeof canvas.toBlob === 'function') {
            canvas.toBlob((b) => resolve(b), 'image/png');
        } else {
            resolve(null);
        }
    });

    canvas.width = 0;
    canvas.height = 0;
    if (!blob) return null;
    return {
        pngBytes: new Uint8Array(await blob.arrayBuffer()),
        width: ptW,
        height: ptH,
        padX,
        padY
    };
}

export function measurePdfTextSafe({ text, size = 12, font, fontFamily = 'Helvetica' }) {
    const str = String(text || '');
    if (!str) return { width: 0, height: size };
    if (font && canEncodeWinAnsi(font, str)) {
        return {
            width: font.widthOfTextAtSize(str, size),
            height: font.heightAtSize(size, { descender: false })
        };
    }
    if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.font = `500 ${size}px ${resolveCanvasFontFamily(fontFamily)}`;
            return {
                width: ctx.measureText(str).width,
                height: size * 0.8
            };
        }
    }
    const safe = font ? sanitizeWinAnsiFallback(font, str) : str;
    return {
        width: font ? font.widthOfTextAtSize(safe, size) : safe.length * size * 0.52,
        height: size * 0.8
    };
}

/**
 * Draws text onto a pdf-lib page cleanly:
 * uses native vector PDF text for WinAnsi strings and seamlessly rasterizes
 * emojis, math symbols, or non-Latin scripts via transparent 3x PNG in browsers.
 */
export async function drawPdfTextSafe({
    pdfDoc,
    page,
    text,
    x,
    y,
    size = 12,
    font,
    color,
    opacity = 1,
    rotateDeg = 0,
    fontFamily = 'Helvetica',
    bold = false
}) {
    const str = String(text || '');
    if (!str || !page) return;

    if (font && canEncodeWinAnsi(font, str)) {
        page.drawText(str, {
            x,
            y,
            size,
            font,
            color,
            opacity,
            ...(rotateDeg ? { rotate: degrees(rotateDeg) } : {})
        });
        return;
    }

    if (pdfDoc && typeof document !== 'undefined') {
        const rendered = await renderUnicodeTextPng(str, { size, color, fontFamily, bold });
        if (rendered?.pngBytes) {
            const embedded = await pdfDoc.embedPng(rendered.pngBytes);
            const rad = (rotateDeg * Math.PI) / 180;
            const offsetY = rendered.padY * 0.65;
            const offsetX = rendered.padX;
            const adjX = x - (offsetX * Math.cos(rad) - offsetY * Math.sin(rad));
            const adjY = y - (offsetX * Math.sin(rad) + offsetY * Math.cos(rad));
            page.drawImage(embedded, {
                x: adjX,
                y: adjY,
                width: rendered.width,
                height: rendered.height,
                opacity,
                ...(rotateDeg ? { rotate: degrees(rotateDeg) } : {})
            });
            return;
        }
    }

    if (font) {
        const safeText = sanitizeWinAnsiFallback(font, str);
        page.drawText(safeText, {
            x,
            y,
            size,
            font,
            color,
            opacity,
            ...(rotateDeg ? { rotate: degrees(rotateDeg) } : {})
        });
    }
}
