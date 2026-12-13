// ISO/IEC 18004 Byte-mode QR Code Matrix Encoder (Versions 1-9, Error Correction Level M)

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
        GF_EXP[i] = x;
        GF_LOG[x] = i;
        x <<= 1;
        if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) {
        GF_EXP[i] = GF_EXP[i - 255];
    }
})();

const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]);

const rsGeneratorPoly = (degree) => {
    let poly = new Uint8Array([1]);
    for (let i = 0; i < degree; i++) {
        const next = new Uint8Array(poly.length + 1);
        const factor = GF_EXP[i];
        for (let j = 0; j < poly.length; j++) {
            next[j] ^= poly[j];
            next[j + 1] ^= gfMul(poly[j], factor);
        }
        poly = next;
    }
    return poly;
};

const rsComputeEc = (dataBytes, ecLength) => {
    const gen = rsGeneratorPoly(ecLength);
    const buf = new Uint8Array(dataBytes.length + ecLength);
    buf.set(dataBytes, 0);

    for (let i = 0; i < dataBytes.length; i++) {
        const coef = buf[i];
        if (coef !== 0) {
            for (let j = 0; j < gen.length; j++) {
                buf[i + j] ^= gfMul(gen[j], coef);
            }
        }
    }
    return buf.slice(dataBytes.length);
};

// Exact ISO 18004 Error Correction Level M parameters for Versions 1..9
const QR_VERSION_M = [
    null,
    { version: 1, totalCodewords: 26, dataCodewords: 16, ecPerBlock: 10, g1Blocks: 1, g1Data: 16, g2Blocks: 0, g2Data: 0, alignment: [] },
    { version: 2, totalCodewords: 44, dataCodewords: 28, ecPerBlock: 16, g1Blocks: 1, g1Data: 28, g2Blocks: 0, g2Data: 0, alignment: [6, 18] },
    { version: 3, totalCodewords: 70, dataCodewords: 44, ecPerBlock: 26, g1Blocks: 1, g1Data: 44, g2Blocks: 0, g2Data: 0, alignment: [6, 22] },
    { version: 4, totalCodewords: 100, dataCodewords: 64, ecPerBlock: 18, g1Blocks: 2, g1Data: 32, g2Blocks: 0, g2Data: 0, alignment: [6, 26] },
    { version: 5, totalCodewords: 134, dataCodewords: 86, ecPerBlock: 24, g1Blocks: 2, g1Data: 43, g2Blocks: 0, g2Data: 0, alignment: [6, 30] },
    { version: 6, totalCodewords: 172, dataCodewords: 108, ecPerBlock: 16, g1Blocks: 4, g1Data: 27, g2Blocks: 0, g2Data: 0, alignment: [6, 34] },
    { version: 7, totalCodewords: 196, dataCodewords: 124, ecPerBlock: 18, g1Blocks: 4, g1Data: 31, g2Blocks: 0, g2Data: 0, alignment: [6, 22, 38] },
    { version: 8, totalCodewords: 242, dataCodewords: 154, ecPerBlock: 22, g1Blocks: 2, g1Data: 38, g2Blocks: 2, g2Data: 39, alignment: [6, 24, 42] },
    { version: 9, totalCodewords: 292, dataCodewords: 182, ecPerBlock: 22, g1Blocks: 3, g1Data: 36, g2Blocks: 2, g2Data: 37, alignment: [6, 26, 46] }
];

const selectVersionForBytes = (byteLength) => {
    for (let v = 1; v < QR_VERSION_M.length; v++) {
        const spec = QR_VERSION_M[v];
        // Byte mode overhead: 4-bit mode + 8-bit count + 4-bit terminator -> 2 bytes reserved
        if (byteLength + 2 <= spec.dataCodewords) {
            return spec;
        }
    }
    return null;
};

const encodeDataCodewords = (utf8Bytes, spec) => {
    const bits = [];
    const pushBits = (val, count) => {
        for (let i = count - 1; i >= 0; i--) {
            bits.push((val >> i) & 1);
        }
    };

    // Byte mode indicator (0100) + 8-bit byte length
    pushBits(0b0100, 4);
    pushBits(utf8Bytes.length, 8);
    for (const b of utf8Bytes) {
        pushBits(b, 8);
    }

    const totalDataBits = spec.dataCodewords * 8;
    const terminator = Math.min(4, totalDataBits - bits.length);
    pushBits(0, terminator);

    while (bits.length % 8 !== 0) {
        bits.push(0);
    }

    const bytes = [];
    for (let i = 0; i < bits.length; i += 8) {
        let b = 0;
        for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k];
        bytes.push(b);
    }

    const pads = [0xec, 0x11];
    let padIdx = 0;
    while (bytes.length < spec.dataCodewords) {
        bytes.push(pads[padIdx % 2]);
        padIdx += 1;
    }

    return new Uint8Array(bytes);
};

const interleaveCodewords = (dataBytes, spec) => {
    const blocksData = [];
    const blocksEc = [];
    let offset = 0;

    for (let i = 0; i < spec.g1Blocks; i++) {
        const slice = dataBytes.slice(offset, offset + spec.g1Data);
        offset += spec.g1Data;
        blocksData.push(slice);
        blocksEc.push(rsComputeEc(slice, spec.ecPerBlock));
    }
    for (let i = 0; i < spec.g2Blocks; i++) {
        const slice = dataBytes.slice(offset, offset + spec.g2Data);
        offset += spec.g2Data;
        blocksData.push(slice);
        blocksEc.push(rsComputeEc(slice, spec.ecPerBlock));
    }

    const maxDataLen = Math.max(spec.g1Data, spec.g2Data);
    const out = [];
    for (let i = 0; i < maxDataLen; i++) {
        for (const blk of blocksData) {
            if (i < blk.length) out.push(blk[i]);
        }
    }
    for (let i = 0; i < spec.ecPerBlock; i++) {
        for (const ec of blocksEc) {
            out.push(ec[i]);
        }
    }
    return new Uint8Array(out);
};

const computeFormatBits = (maskPattern) => {
    // EC Level M = 0b00
    const data = maskPattern & 0x7;
    let rem = data << 10;
    for (let i = 14; i >= 10; i--) {
        if ((rem >> i) & 1) rem ^= 0x537 << (i - 10);
    }
    return ((data << 10) | rem) ^ 0x5412;
};

const computeVersionBits = (version) => {
    let rem = version << 12;
    for (let i = 17; i >= 12; i--) {
        if ((rem >> i) & 1) rem ^= 0x1f25 << (i - 12);
    }
    return (version << 12) | rem;
};

const applyMaskFn = (maskIdx, r, c) => {
    switch (maskIdx) {
        case 0: return (r + c) % 2 === 0;
        case 1: return r % 2 === 0;
        case 2: return c % 3 === 0;
        case 3: return (r + c) % 3 === 0;
        case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
        case 5: return ((r * c) % 2 + (r * c) % 3) === 0;
        case 6: return (((r * c) % 2 + (r * c) % 3) % 2) === 0;
        case 7: return (((r + c) % 2 + (r * c) % 3) % 2) === 0;
        default: return false;
    }
};

const scoreMaskPenalty = (grid, size) => {
    let penalty = 0;

    // Rule 1: runs of >= 5 same-color modules
    for (let r = 0; r < size; r++) {
        let run = 1;
        for (let c = 1; c < size; c++) {
            if (grid[r][c] === grid[r][c - 1]) run += 1;
            else {
                if (run >= 5) penalty += 3 + (run - 5);
                run = 1;
            }
        }
        if (run >= 5) penalty += 3 + (run - 5);
    }
    for (let c = 0; c < size; c++) {
        let run = 1;
        for (let r = 1; r < size; r++) {
            if (grid[r][c] === grid[r - 1][c]) run += 1;
            else {
                if (run >= 5) penalty += 3 + (run - 5);
                run = 1;
            }
        }
        if (run >= 5) penalty += 3 + (run - 5);
    }

    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
            const v = grid[r][c];
            if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) {
                penalty += 3;
            }
        }
    }

    // Rule 4: dark ratio deviation
    let dark = 0;
    for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
            if (grid[r][c]) dark += 1;
        }
    }
    const pct = (dark * 100) / (size * size);
    penalty += Math.floor(Math.abs(pct - 50) / 5) * 10;

    return penalty;
};

/**
 * Generates a scannable ISO 18004 Byte-mode QR matrix (EC Level M) for a UTF-8 string.
 * Automatically handles strings up to 180 UTF-8 bytes (Versions 1..9).
 */
export const encodeQrMatrix = (text) => {
    if (typeof text !== 'string' || !text.length) {
        throw new Error('QR payload must be a non-empty string.');
    }

    const encoder = new TextEncoder();
    let utf8 = encoder.encode(text);
    let spec = selectVersionForBytes(utf8.length);
    if (!spec) {
        throw new Error(`QR payload exceeds Version 9 capacity (${utf8.length} bytes > 180 max).`);
    }

    const size = spec.version * 4 + 17;
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
    const base = Array.from({ length: size }, () => new Uint8Array(size));

    const setFunc = (r, c, dark) => {
        if (r >= 0 && r < size && c >= 0 && c < size) {
            base[r][c] = dark ? 1 : 0;
            isFunc[r][c] = 1;
        }
    };

    const drawFinder = (top, left) => {
        for (let dr = -1; dr <= 7; dr++) {
            for (let dc = -1; dc <= 7; dc++) {
                const r = top + dr;
                const c = left + dc;
                if (r < 0 || r >= size || c < 0 || c >= size) continue;
                const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
                const dark = inBox && (
                    dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
                    (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
                );
                setFunc(r, c, dark);
            }
        }
    };

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    const centers = spec.alignment;
    for (const r of centers) {
        for (const c of centers) {
            if (
                (r === 6 && c === 6) ||
                (r === 6 && c === size - 7) ||
                (r === size - 7 && c === 6)
            ) {
                continue;
            }
            for (let dr = -2; dr <= 2; dr++) {
                for (let dc = -2; dc <= 2; dc++) {
                    const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
                    setFunc(r + dr, c + dc, dark);
                }
            }
        }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
        setFunc(6, i, i % 2 === 0);
        setFunc(i, 6, i % 2 === 0);
    }

    // Reserve format areas + dark module
    setFunc(4 * spec.version + 9, 8, true);
    for (let i = 0; i <= 8; i++) {
        if (i !== 6) {
            setFunc(8, i, false);
            setFunc(i, 8, false);
        }
    }
    for (let i = 0; i < 8; i++) {
        setFunc(8, size - 1 - i, false);
        if (i < 7) setFunc(size - 1 - i, 8, false);
    }

    // Version info for Version 7+
    if (spec.version >= 7) {
        const vBits = computeVersionBits(spec.version);
        for (let i = 0; i < 18; i++) {
            const bit = Boolean((vBits >> i) & 1);
            const a = Math.floor(i / 3);
            const b = size - 11 + (i % 3);
            setFunc(a, b, bit);
            setFunc(b, a, bit);
        }
    }

    const dataCodewords = encodeDataCodewords(utf8, spec);
    const fullCodewords = interleaveCodewords(dataCodewords, spec);

    // Place data bits in zig-zag columns
    let bitIndex = 0;
    const totalBits = fullCodewords.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (let vert = 0; vert < size; vert++) {
            for (let j = 0; j < 2; j++) {
                const c = right - j;
                const upward = ((right + 1) & 2) === 0;
                const r = upward ? size - 1 - vert : vert;
                if (!isFunc[r][c] && bitIndex < totalBits) {
                    const byteVal = fullCodewords[bitIndex >> 3];
                    const bit = (byteVal >> (7 - (bitIndex & 7))) & 1;
                    base[r][c] = bit;
                    bitIndex += 1;
                }
            }
        }
    }

    // Evaluate all 8 mask patterns and pick lowest penalty
    let bestGrid = null;
    let bestScore = Infinity;

    for (let mask = 0; mask < 8; mask++) {
        const candidate = base.map((row) => new Uint8Array(row));
        for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
                if (!isFunc[r][c] && applyMaskFn(mask, r, c)) {
                    candidate[r][c] ^= 1;
                }
            }
        }

        const fmt = computeFormatBits(mask);
        // Write format info (MSB bit 14 -> LSB bit 0 per ISO 18004 Figure 19)
        const tlCoords = [
            [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
            [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]
        ];
        for (let idx = 0; idx < 15; idx++) {
            const bit = (fmt >> (14 - idx)) & 1;
            const [r1, c1] = tlCoords[idx];
            candidate[r1][c1] = bit;

            if (idx < 7) {
                candidate[size - 1 - idx][8] = bit;
            } else {
                candidate[8][size - 8 + (idx - 7)] = bit;
            }
        }

        const score = scoreMaskPenalty(candidate, size);
        if (score < bestScore) {
            bestScore = score;
            bestGrid = candidate;
        }
    }

    return {
        version: spec.version,
        size,
        modules: bestGrid
    };
};
