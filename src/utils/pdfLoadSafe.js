import { PDFDocument } from 'pdf-lib';
import { decryptPDF } from '@pdfsmaller/pdf-decrypt';

/**
 * Loads a PDF into pdf-lib safely:
 * - Unencrypted PDFs load directly.
 * - Owner-locked (print/copy restricted) PDFs auto-unlock cleanly via @pdfsmaller/pdf-decrypt
 *   so internal content streams stay intact instead of saving corrupted objects via ignoreEncryption.
 * - User-password-protected or corrupt PDFs throw clear actionable errors.
 */
export async function loadEditablePdfDoc(rawBytes, label = 'this PDF', password = '') {
    const bytes = rawBytes instanceof Uint8Array ? rawBytes : new Uint8Array(rawBytes || 0);
    if (bytes.byteLength < 5) {
        throw new Error(`"${label}" is empty or corrupted.`);
    }

    try {
        return await PDFDocument.load(bytes);
    } catch (err) {
        const msg = String(err?.message || '').toLowerCase();
        if (!msg.includes('encrypt') && !msg.includes('password')) {
            throw new Error(`"${label}" appears corrupted or is not a valid PDF.`);
        }

        try {
            const decryptedBytes = await decryptPDF(bytes, password || '');
            return await PDFDocument.load(decryptedBytes);
        } catch {
            throw new Error(
                `"${label}" is password-protected. Unlock it first in the Unlock PDF tool.`
            );
        }
    }
}
