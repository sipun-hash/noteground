const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

async function generateIcons() {
    const inputPng = path.join(__dirname, '../public/pwa-512x512.png');
    const publicDir = path.join(__dirname, '../public');

    console.log('Generating PWA icons from:', inputPng);

    // 1. pwa-192x192.png (transparent centered with safe padding)
    await sharp(inputPng)
        .resize(172, 172, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .extend({
            top: 10, bottom: 10, left: 10, right: 10,
            background: { r: 0, g: 0, b: 0, alpha: 0 }
        })
        .png()
        .toFile(path.join(publicDir, 'pwa-192x192.png'));
    console.log('Generated pwa-192x192.png');

    // 2. pwa-512x512.png (standard high-res icon, purpose "any")
    await sharp(inputPng)
        .resize(460, 460, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .extend({
            top: 26, bottom: 26, left: 26, right: 26,
            background: { r: 0, g: 0, b: 0, alpha: 0 }
        })
        .png()
        .toFile(path.join(publicDir, 'pwa-512x512.png'));
    console.log('Generated pwa-512x512.png');

    // 3. maskable-icon-512x512.png (purpose "maskable" with safe margin on crisp white background)
    // Android maskable icons require inner ~70-80% safe zone
    const logoBuffer = await sharp(inputPng)
        .resize(370, 370, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .toBuffer();

    await sharp({
        create: {
            width: 512,
            height: 512,
            channels: 4,
            background: { r: 255, g: 255, b: 255, alpha: 1 }
        }
    })
    .composite([{ input: logoBuffer, gravity: 'center' }])
    .png()
    .toFile(path.join(publicDir, 'maskable-icon-512x512.png'));
    console.log('Generated maskable-icon-512x512.png');

    // 4. apple-touch-icon.png (180x180, solid white rounded/clean background so iOS never shows black box)
    const iosLogoBuffer = await sharp(inputPng)
        .resize(140, 140, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .toBuffer();

    await sharp({
        create: {
            width: 180,
            height: 180,
            channels: 4,
            background: { r: 255, g: 255, b: 255, alpha: 1 }
        }
    })
    .composite([{ input: iosLogoBuffer, gravity: 'center' }])
    .png()
    .toFile(path.join(publicDir, 'apple-touch-icon.png'));
    console.log('Generated apple-touch-icon.png');

    // 5. pwa-64x64.png
    await sharp(inputPng)
        .resize(64, 64, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .png()
        .toFile(path.join(publicDir, 'pwa-64x64.png'));
    console.log('Generated pwa-64x64.png');

    console.log('All PWA icons generated successfully!');
}

generateIcons().catch(err => {
    console.error('Error generating icons:', err);
    process.exit(1);
});
