import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { PUBLIC_ROUTES } from '../functions/_shared.js';

test('PrivacyPolicy clearly covers data collection, storage, retention, deletion, local processing, and third-party services', async () => {
    const src = await fs.readFile(new URL('../src/pages/PrivacyPolicy.jsx', import.meta.url), 'utf8');

    // Operational coverage in plain language
    assert.match(src, /1\. Data We Collect/);
    assert.match(src, /2\. Storage & Security/);
    assert.match(src, /3\. Data Retention/);
    assert.match(src, /4\. Deletion & Your Rights/);
    assert.match(src, /5\. Third-Party Services/);
    assert.match(src, /6\. Controls & Contact/);

    // Specific operational disclosures matching actual architecture
    assert.match(src, /IndexedDB/);
    assert.match(src, /localStorage/);
    assert.match(src, /Google Cloud Firestore/);
    assert.match(src, /Firebase Authentication/);
    assert.match(src, /Cloudinary/);
    assert.match(src, /Cloudflare Pages/);
    assert.match(src, /Google Fonts/);
    assert.match(src, /Delete Account/);
    assert.match(src, /support@noteground\.in/);
    assert.doesNotMatch(src, />Verified<\/span>/);

    // SSR route metadata reflects operational details cleanly
    assert.match(PUBLIC_ROUTES['/privacy'].description, /Firebase/i);
    assert.match(PUBLIC_ROUTES['/privacy'].description, /Cloudinary/i);
    assert.match(PUBLIC_ROUTES['/privacy'].description, /deletion/i);
});
