import React from 'react';
import { Helmet } from 'react-helmet-async';
import { useLocation } from 'react-router-dom';
import { SITE_SCHEMAS } from '../utils/seoSchemas';

const SITE_NAME = 'Noteground';
const BASE_URL = 'https://noteground.in';
const DEFAULT_TITLE = 'Noteground | Share & Explore Free Academic Notes';
const DEFAULT_DESC = 'Browse free academic notes shared by students. Download Maths, Physics, Chemistry & Engineering PDFs with clear review status and use free PDF tools on Noteground.';

const normalizeSeoPath = (pathname = '/') => {
    const raw = String(pathname || '/').trim() || '/';
    if (raw === '/') return '/';
    return raw.replace(/\/+$/, '') || '/';
};

const formatPageTitle = (title) => {
    if (!title) return DEFAULT_TITLE;
    const trimmed = String(title).trim();
    if (!trimmed) return DEFAULT_TITLE;
    if (/\|\s*Noteground$/i.test(trimmed)) return trimmed;
    const withoutTrailingBrand = trimmed.replace(/\s*[–—-]\s*Noteground$/i, '').trim();
    return `${withoutTrailingBrand || trimmed} | ${SITE_NAME}`;
};

const serializeStructuredData = (structuredData, noindex) => {
    const input = structuredData || (!noindex ? SITE_SCHEMAS : null);
    if (!input) return '';
    if (Array.isArray(input)) {
        const list = input.filter(Boolean);
        if (!list.length) return '';
        const payload = list.length === 1 ? list[0] : { '@context': 'https://schema.org', '@graph': list };
        return JSON.stringify(payload).replace(/</g, '\\u003c');
    }
    return JSON.stringify(input).replace(/</g, '\\u003c');
};

const SEO = ({ title, description, image, canonicalPath, noindex = false, structuredData = null }) => {
    const location = useLocation();
    const fullTitle = formatPageTitle(title);
    const desc = description || DEFAULT_DESC;
    const ogImage = image || `${BASE_URL}/og-default.jpg`;
    const cleanPath = normalizeSeoPath(canonicalPath || location.pathname);
    const canonicalUrl = `${BASE_URL}${cleanPath}`;
    const jsonLdString = serializeStructuredData(structuredData, noindex);

    return (
        <Helmet>
            <title>{fullTitle}</title>
            <meta name="description" content={desc} />
            <meta name="robots" content={noindex ? 'noindex, follow' : 'index, follow'} />
            <link rel="canonical" href={canonicalUrl} />

            {/* Open Graph / Facebook */}
            <meta property="og:type" content="website" />
            <meta property="og:url" content={canonicalUrl} />
            <meta property="og:title" content={fullTitle} />
            <meta property="og:description" content={desc} />
            <meta property="og:site_name" content={SITE_NAME} />
            <meta property="og:image" content={ogImage} />
            <meta property="og:image:secure_url" content={ogImage} />
            <meta property="og:image:type" content="image/jpeg" />
            <meta property="og:image:width" content="1200" />
            <meta property="og:image:height" content="630" />

            {/* Twitter */}
            <meta name="twitter:card" content="summary_large_image" />
            <meta name="twitter:title" content={fullTitle} />
            <meta name="twitter:description" content={desc} />
            <meta name="twitter:image" content={ogImage} />

            {jsonLdString && (
                <script type="application/ld+json">{jsonLdString}</script>
            )}
        </Helmet>
    );
};

export default SEO;
