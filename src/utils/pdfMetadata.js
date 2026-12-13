// Pure PDF metadata, clarity classification, heading/keyword extraction, and search-matching helpers

const STOPWORDS = new Set([
    'about', 'above', 'after', 'again', 'against', 'also', 'although', 'among', 'another',
    'any', 'are', 'because', 'been', 'before', 'being', 'below', 'between', 'both', 'but',
    'can', 'cannot', 'could', 'did', 'does', 'doing', 'done', 'down', 'during', 'each',
    'either', 'enough', 'even', 'every', 'example', 'examples', 'figure', 'first', 'following',
    'for', 'from', 'further', 'had', 'has', 'have', 'having', 'here', 'hers', 'herself',
    'him', 'himself', 'his', 'how', 'however', 'into', 'its', 'itself', 'just', 'like',
    'made', 'make', 'many', 'may', 'more', 'most', 'much', 'must', 'name', 'need', 'next',
    'none', 'normal', 'not', 'note', 'notes', 'now', 'only', 'other', 'our', 'ours', 'out',
    'over', 'own', 'page', 'pages', 'part', 'pdf', 'please', 'provided', 'same', 'second',
    'section', 'see', 'shall', 'should', 'since', 'some', 'such', 'than', 'that', 'the',
    'their', 'theirs', 'them', 'themselves', 'then', 'there', 'these', 'they', 'this',
    'those', 'through', 'thus', 'too', 'under', 'unit', 'until', 'used', 'using', 'very',
    'was', 'way', 'well', 'were', 'what', 'when', 'where', 'which', 'while', 'who', 'whom',
    'why', 'will', 'with', 'within', 'without', 'would', 'your', 'yours'
]);

const HEADING_PREFIX_RE = /^(chapter|unit|module|part|lecture|section|topic|lesson|appendix|\d+(\.\d+)*[.):]?)\s+/i;

export const formatNoteFileSize = (bytes) => {
    const num = Number(bytes) || 0;
    if (num <= 0) return '';
    const k = 1000;
    if (num < k) return `${num} B`;
    if (num < k * k) return `${Math.round(num / k)} KB`;
    return `${parseFloat((num / (k * k)).toFixed(2))} MB`;
};

export const classifyPdfClarity = ({ pagesInspected = 0, searchablePages = 0, totalChars = 0 }) => {
    if (!pagesInspected || pagesInspected <= 0) {
        return { clarityMode: 'unknown', clarityLabel: 'PDF Document' };
    }
    const charsPerPage = totalChars / pagesInspected;
    const ratio = searchablePages / pagesInspected;

    if (ratio >= 0.5 && charsPerPage >= 80) {
        return { clarityMode: 'searchable', clarityLabel: 'Searchable Text' };
    }
    if (searchablePages >= 1 && totalChars >= 25) {
        return { clarityMode: 'mixed', clarityLabel: 'Mixed Text & Scans' };
    }
    return { clarityMode: 'scanned', clarityLabel: 'Scanned PDF' };
};

const groupPageItemsIntoLines = (items = []) => {
    const lines = [];
    let current = [];
    let maxH = 0;
    let lastY = null;

    const flush = () => {
        if (!current.length) return;
        const text = current.join(' ').replace(/\s{2,}/g, ' ').trim();
        if (text) lines.push({ text, fontHeight: maxH });
        current = [];
        maxH = 0;
    };

    for (const item of items) {
        const str = item?.str;
        if (!str || !str.trim()) continue;
        const y = item.y;
        const fh = Number(item.fontHeight) || 11;

        if (lastY !== null && y !== undefined && Math.abs(y - lastY) > 5) {
            flush();
        }
        current.push(str.trim());
        if (fh > maxH) maxH = fh;
        if (item.hasEOL) flush();
        if (y !== undefined) lastY = y;
    }
    flush();
    return lines;
};

const median = (nums) => {
    if (!nums.length) return 11;
    const sorted = nums.slice().sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
};

/**
 * Extracts likely chapter headings, top domain keywords, and a bounded lowercase search index string
 * from page text items ({ str, fontHeight, y, hasEOL }).
 */
export const extractHeadingsAndKeywords = (pagesItems = [], options = {}) => {
    const maxHeadings = options.maxHeadings ?? 10;
    const maxKeywords = options.maxKeywords ?? 18;
    const maxIndexChars = options.maxIndexChars ?? 1200;

    const allLines = [];
    const allHeights = [];

    for (const pageItems of pagesItems) {
        const lines = groupPageItemsIntoLines(pageItems);
        for (const line of lines) {
            allLines.push(line);
            if (line.text.length >= 4) allHeights.push(line.fontHeight);
        }
    }

    const bodyHeight = median(allHeights);
    const headings = [];
    const seenHeadings = new Set();
    const tokenScores = new Map();

    for (const { text, fontHeight } of allLines) {
        const clean = text.replace(/\s+/g, ' ').trim();
        const isNumberedOrPrefix = HEADING_PREFIX_RE.test(clean);
        const isLargerFont = fontHeight >= bodyHeight * 1.16;
        const looksLikeHeading =
            clean.length >= 4 &&
            clean.length <= 72 &&
            /[a-zA-Z]{2,}/.test(clean) &&
            !/^page\s+\d+$/i.test(clean) &&
            !clean.endsWith('.') &&
            (isLargerFont || isNumberedOrPrefix);

        if (looksLikeHeading && headings.length < maxHeadings) {
            const normKey = clean.toLowerCase();
            if (!seenHeadings.has(normKey)) {
                seenHeadings.add(normKey);
                headings.push(clean);
            }
        }

        // Tokenize words for keyword ranking (boost tokens found in headings)
        const boost = looksLikeHeading ? 3 : 1;
        const tokens = clean.toLowerCase().match(/[a-z][a-z0-9+#-]{2,28}/g) || [];
        for (const rawTok of tokens) {
            const tok = rawTok.replace(/^-+|-+$/g, '');
            if (tok.length < 3 || STOPWORDS.has(tok)) continue;
            tokenScores.set(tok, (tokenScores.get(tok) || 0) + boost);
        }
    }

    const keywords = Array.from(tokenScores.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, maxKeywords)
        .map(([word]) => word);

    const rawTokens = allLines
        .map((l) => l.text)
        .join(' ')
        .toLowerCase()
        .match(/[a-z0-9+#-]{2,}/g) || [];
    const seenIndexTokens = new Set([
        ...keywords,
        ...headings.join(' ').toLowerCase().split(/\s+/).filter(Boolean)
    ]);
    const extraTokens = [];
    for (const tok of rawTokens) {
        if (!seenIndexTokens.has(tok) && !STOPWORDS.has(tok)) {
            seenIndexTokens.add(tok);
            extraTokens.push(tok);
        }
    }

    const combinedParts = [
        headings.join(' · '),
        keywords.join(' '),
        extraTokens.join(' ')
    ].filter(Boolean).join(' ').toLowerCase();

    const searchIndexText = combinedParts.slice(0, maxIndexChars).trim();

    return {
        headings,
        keywords,
        searchIndexText
    };
};

/**
 * Formats pre-download clarity and metadata pills for NoteDetails & NoteCard.
 */
export const buildPreDownloadSpecs = (note = {}) => {
    const pages = Number(note?.pages) || 0;
    const sizeLabel = formatNoteFileSize(note?.fileSizeBytes);
    const clarityLabel = note?.clarityLabel || '';
    const clarityMode = note?.clarityMode || 'unknown';

    const pills = [];
    if (pages > 0) pills.push(`${pages} ${pages === 1 ? 'Page' : 'Pages'}`);
    if (clarityLabel) pills.push(clarityLabel);
    if (sizeLabel) pills.push(sizeLabel);

    return {
        pills,
        summaryLine: pills.join(' · '),
        clarityMode,
        clarityLabel,
        sizeLabel
    };
};

/**
 * Matches user search query against title, subject, description, extracted headings, keywords, and indexed PDF text.
 */
export const matchesSearchQuery = (note, query) => {
    const q = String(query || '').trim().toLowerCase();
    if (!q || !note) return false;

    const haystacks = [
        note.title,
        note.subject,
        note.description,
        note.searchIndexText,
        Array.isArray(note.headings) ? note.headings.join(' ') : '',
        Array.isArray(note.keywords) ? note.keywords.join(' ') : ''
    ];

    if (haystacks.some((text) => String(text || '').toLowerCase().includes(q))) {
        return true;
    }

    // Multi-word query fallback: require every meaningful token to appear somewhere across note fields
    const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
    if (tokens.length <= 1) return false;
    const combined = haystacks.map((s) => String(s || '').toLowerCase()).join(' ');
    return tokens.every((tok) => combined.includes(tok));
};
