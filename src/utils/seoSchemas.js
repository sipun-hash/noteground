const SITE_NAME = 'Noteground';
const BASE_URL = 'https://noteground.in';

export const SITE_SCHEMAS = [
    {
        '@type': 'Organization',
        '@id': `${BASE_URL}/#organization`,
        name: SITE_NAME,
        url: BASE_URL,
        logo: {
            '@type': 'ImageObject',
            url: `${BASE_URL}/pwa-512x512.png`
        },
        sameAs: [
            'https://github.com/sipun-hash/noteground',
            'https://www.linkedin.com/company/noteground'
        ]
    },
    {
        '@type': 'WebSite',
        '@id': `${BASE_URL}/#website`,
        name: SITE_NAME,
        alternateName: ['Noteground Notes', 'noteground.in'],
        url: BASE_URL,
        publisher: { '@id': `${BASE_URL}/#organization` },
        potentialAction: {
            '@type': 'SearchAction',
            target: `${BASE_URL}/search?q={search_term_string}`,
            'query-input': 'required name=search_term_string'
        }
    }
];

export const buildToolStructuredData = ({ name, description, path }) => [
    ...SITE_SCHEMAS,
    {
        '@type': 'SoftwareApplication',
        name,
        applicationCategory: 'UtilitiesApplication',
        operatingSystem: 'Any',
        url: `${BASE_URL}${path}`,
        description,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        publisher: { '@id': `${BASE_URL}/#organization` }
    },
    {
        '@type': 'BreadcrumbList',
        itemListElement: [
            { '@type': 'ListItem', position: 1, name: SITE_NAME, item: `${BASE_URL}/` },
            { '@type': 'ListItem', position: 2, name: 'Workspace', item: `${BASE_URL}/workspace` },
            { '@type': 'ListItem', position: 3, name, item: `${BASE_URL}${path}` }
        ]
    }
];
