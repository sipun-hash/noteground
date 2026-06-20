import React from 'react';
import { Helmet } from 'react-helmet-async';
import { useLocation } from 'react-router-dom';

const SITE_NAME = 'Noteground';
const DEFAULT_TITLE = 'Noteground | Share & Explore Free Academic Notes';
const DEFAULT_DESC = 'Browse thousands of free academic notes shared by students. Download PDFs for Mathematics, Physics, Chemistry and more on Noteground.';

const SEO = ({ title, description, image }) => {
    const location = useLocation();
    const fullTitle = title ? `${title} | ${SITE_NAME}` : DEFAULT_TITLE;
    const desc = description || DEFAULT_DESC;
    const defaultImage = 'https://noteground.in/og-default.jpg'; // Recommended fallback image
    const ogImage = image || defaultImage;
    const canonicalUrl = `https://noteground.in${location.pathname}`;

    return (
        <Helmet>
            <title>{fullTitle}</title>
            <meta name="description" content={desc} />
            <link rel="canonical" href={canonicalUrl} />
            
            {/* Open Graph / Facebook */}
            <meta property="og:type" content="website" />
            <meta property="og:url" content={canonicalUrl} />
            <meta property="og:title" content={fullTitle} />
            <meta property="og:description" content={desc} />
            <meta property="og:site_name" content={SITE_NAME} />
            <meta property="og:image" content={ogImage} />

            {/* Twitter */}
            <meta name="twitter:card" content="summary_large_image" />
            <meta name="twitter:title" content={fullTitle} />
            <meta name="twitter:description" content={desc} />
            <meta name="twitter:image" content={ogImage} />
        </Helmet>
    );
};

export default SEO;
