export const TOOL_SEO_CONTENT = {
    'pdf-viewer': {
        name: 'Free Online PDF Viewer & Annotator',
        summary: 'Read lecture slides, textbooks, and study PDFs directly inside your browser with zero uploads. Highlight key concepts, draw freehand annotations, pin sticky margin notes, switch between Light, Sepia, and Night reading themes, and export annotated PDFs offline.',
        features: [
            '100% client-side rendering: your PDF files never leave your device.',
            'Text search with match highlighting, page thumbnails, and instant bookmarking.',
            'Annotate with highlights, shapes, freehand ink, and margin notes, then export a flattened PDF.'
        ],
        steps: [
            'Drop any PDF or pick a saved study note from your Offline Library.',
            'Use the toolbar to search text, bookmark pages, or switch reading themes.',
            'Add highlights or margin notes and download your annotated copy anytime.'
        ],
        faqs: [
            {
                q: 'Are my PDFs uploaded to a server when using Noteground PDF Viewer?',
                a: 'No. Rendering, text search, annotations, and exports happen completely locally inside your browser.'
            },
            {
                q: 'Can I open PDFs offline in the viewer?',
                a: 'Yes. Installed as a PWA, Noteground PDF Viewer supports offline viewing and saved notes.'
            }
        ],
        related: ['pdf-merge', 'pdf-compressor', 'pdf-watermark']
    },
    'pdf-merge': {
        name: 'Merge PDF Files Online',
        summary: 'Combine multiple lecture handouts, scanned chapters, and assignment PDFs into a single organized document. Preview individual pages, exclude unwanted pages, reorder files, and merge everything locally in seconds.',
        features: [
            'No file count or upload wait times — merging runs directly in your browser.',
            'Include or exclude specific pages from each uploaded PDF before combining.',
            'Supports drag-and-drop file reordering and instant PDF export.'
        ],
        steps: [
            'Select or drag two or more PDF files into Merge PDF Studio.',
            'Reorder files or toggle individual pages you want to keep or skip.',
            'Click Merge PDF to generate and download your combined document.'
        ],
        faqs: [
            {
                q: 'Is there a limit on how many PDFs I can merge?',
                a: 'There is no artificial server cap since all processing runs locally in your browser memory.'
            },
            {
                q: 'Does merging PDFs reduce document quality?',
                a: 'No. Pages and vector text are copied cleanly into the combined PDF without re-compression.'
            }
        ],
        related: ['pdf-split', 'pdf-rearrange', 'pdf-compressor']
    },
    'pdf-split': {
        name: 'Split PDF & Extract Pages Online',
        summary: 'Extract specific chapters, problem sets, or single pages from large textbooks and PDF bundles. Split by custom page ranges or export every page into individual PDFs cleanly inside your browser.',
        features: [
            'Extract exact page ranges (e.g., 1-5, 8, 12-16) or split every page individually.',
            'Live page thumbnail previews so you never miss the right page boundary.',
            'Download single extracted PDFs or a bundled ZIP archive.'
        ],
        steps: [
            'Upload the PDF document you want to split or trim.',
            'Choose custom page ranges or click individual page thumbnails.',
            'Export your extracted PDF or download all split files as a ZIP.'
        ],
        faqs: [
            {
                q: 'Can I extract non-contiguous pages into one PDF?',
                a: 'Yes. Select any combination of pages or ranges and export them into a clean single PDF.'
            },
            {
                q: 'Is my PDF safe when splitting?',
                a: 'Yes. Splitting happens 100% locally in your browser with zero server file uploads.'
            }
        ],
        related: ['pdf-merge', 'pdf-rearrange', 'pdf-to-img']
    },
    'pdf-rearrange': {
        name: 'Rearrange, Rotate & Delete PDF Pages',
        summary: 'Fix upside-down scans, remove blank pages, and reorder mixed lecture slides with drag-and-drop simplicity. Every rotation and page order change is previewed live before you export.',
        features: [
            'Drag-and-drop thumbnail grid to sort pages into the exact order you need.',
            'Rotate sideways or upside-down pages 90° or 180° individually.',
            'Delete blank, duplicate, or cover pages before downloading.'
        ],
        steps: [
            'Drop your PDF into PDF Studio to load all page thumbnails.',
            'Drag pages to reorder, rotate sideways scans, or remove unwanted pages.',
            'Save and download your cleaned PDF document.'
        ],
        faqs: [
            {
                q: 'Can I rotate just one sideways page instead of the whole PDF?',
                a: 'Yes. Each page thumbnail has individual rotation and delete controls.'
            },
            {
                q: 'Does rearranging preserve searchable text?',
                a: 'Yes. Original page contents and text layers are preserved cleanly.'
            }
        ],
        related: ['pdf-merge', 'pdf-split', 'micro-pdf']
    },
    'pdf-to-img': {
        name: 'Convert PDF Pages to JPG or PNG Images',
        summary: 'Turn PDF slides, diagrams, and formulas into crisp high-resolution JPG or PNG images for presentations, notes apps, or mobile sharing. Export individual pages or download all pages in a single ZIP.',
        features: [
            'Choose PNG for sharp diagrams/text or JPG for compact image sharing.',
            'Select specific pages or convert the entire PDF in one batch.',
            'Rendered locally in your browser using high-DPI canvas scaling.'
        ],
        steps: [
            'Open any PDF file to render page previews.',
            'Pick your preferred image format (PNG or JPG) and resolution.',
            'Download individual page images or export all as a ZIP file.'
        ],
        faqs: [
            {
                q: 'Which format is better for lecture slides and notes?',
                a: 'PNG keeps text and diagrams razor sharp; JPG creates smaller files ideal for messaging apps.'
            },
            {
                q: 'Are converted images uploaded anywhere?',
                a: 'No. PDF-to-image rendering runs completely on your device.'
            }
        ],
        related: ['img-to-pdf', 'img-compressor', 'pdf-split']
    },
    'img-to-pdf': {
        name: 'Convert JPG, PNG & WebP Images to PDF',
        summary: 'Combine whiteboard photos, handwritten notebook snapshots, and scanned assignments into a neat, shareable PDF document. Reorder images, adjust page margins, and export instantly.',
        features: [
            'Supports JPG, PNG, and WebP photos in one unified document.',
            'Drag to reorder pages and choose clean page sizing and margins.',
            'Zero upload delays — builds the PDF right inside your browser.'
        ],
        steps: [
            'Add one or more images from your device or camera roll.',
            'Drag images into the right page sequence and choose layout options.',
            'Generate and download your multi-page PDF.'
        ],
        faqs: [
            {
                q: 'Can I combine both PNG screenshots and JPG camera photos?',
                a: 'Yes. You can mix JPG, PNG, and WebP files in the same PDF.'
            },
            {
                q: 'Is there a watermark added to the PDF?',
                a: 'Never. Every generated PDF is completely clean and watermark-free.'
            }
        ],
        related: ['scanner', 'pdf-to-img', 'pdf-compressor']
    },
    'scanner': {
        name: 'Quick Document Scanner to PDF',
        summary: 'Turn physical notebook pages, printed handouts, and forms into crisp digital PDF scans. Apply readability filters like high-contrast black-and-white or magic enhance, crop, and export clean multi-page PDFs.',
        features: [
            'Capture directly with your camera or import existing page photos.',
            'Clarity enhancement filters remove uneven shadows and boost handwriting contrast.',
            'Combine multiple scanned pages into a lightweight PDF.'
        ],
        steps: [
            'Capture pages or upload photos of your physical notes.',
            'Apply enhancement or contrast filters for clean legibility.',
            'Export your finished pages as a single PDF.'
        ],
        faqs: [
            {
                q: 'Does Quick Scanner work on mobile phones and laptops?',
                a: 'Yes. You can import gallery photos on any device or capture directly where camera access is enabled.'
            },
            {
                q: 'How can I make scanned notes smaller before uploading?',
                a: 'Chain the scanned PDF directly into the PDF Size Optimizer to target an exact KB or MB limit.'
            }
        ],
        related: ['img-to-pdf', 'pdf-compressor', 'micro-pdf']
    },
    'micro-pdf': {
        name: 'Pages per Sheet – Print Multiple PDF Pages on One Sheet',
        summary: 'Pack 2, 4, 9, or custom note pages onto a single printable sheet for economical double-sided printing and pocket revision sheets. Crop blank margins automatically and add optional cutting or folding guides.',
        features: [
            'Custom multi-page grids (2-up, 2×2, 3×3, 4×4, or custom) per sheet.',
            'Live margin cropping removes wasted white borders for larger readable text.',
            'Optional fold and cut guidelines for clean pocket cheat-sheets and handouts.'
        ],
        steps: [
            'Upload your lecture slides or study notes PDF.',
            'Choose pages per sheet, crop white margins, and adjust spacing or guide lines.',
            'Download the print-ready multi-page PDF.'
        ],
        faqs: [
            {
                q: 'How does Pages per Sheet save paper and printing cost?',
                a: 'By placing 2 to 16 pages onto one physical sheet and trimming blank margins, you reduce page count by up to 75–93%.'
            },
            {
                q: 'Can I preview the sheet layout before printing?',
                a: 'Yes. Live sheet previews show exact page arrangement and margin cropping before export.'
            }
        ],
        related: ['pdf-compressor', 'pdf-rearrange', 'pdf-merge']
    },
    'img-compressor': {
        name: 'Image Size Optimizer – Exact KB/MB Compression',
        summary: 'Hit strict portal upload limits for exam forms, ID photos, and assignments by optimizing JPG, PNG, or WebP images to an exact KB or MB size locally in your browser.',
        features: [
            'Target a specific file size in KB or MB for college and government portals.',
            'Balance dimensions, output format (WebP/JPG/PNG), and visual quality.',
            '100% private client-side compression with instant before/after size comparison.'
        ],
        steps: [
            'Upload the JPG, PNG, or WebP image you need to shrink.',
            'Set your target size in KB/MB or adjust quality and dimensions.',
            'Preview the optimized result and download immediately.'
        ],
        faqs: [
            {
                q: 'Can I compress an image under 50 KB or 100 KB for an exam form?',
                a: 'Yes. Enter your target KB limit and the optimizer automatically tunes compression to stay under it.'
            },
            {
                q: 'Are photos or IDs sent to any server?',
                a: 'No. Everything runs locally in your browser.'
            }
        ],
        related: ['pdf-compressor', 'img-to-pdf', 'pdf-to-img']
    },
    'pdf-compressor': {
        name: 'PDF Size Optimizer – Compress PDF in KB or MB',
        summary: 'Shrink large scanned assignments and study PDFs to meet exact upload limits (like 500 KB, 2 MB, or 5 MB) with live before/after page previews and zero server uploads.',
        features: [
            'Target an exact output size in KB or MB with smart DPI and quality scaling.',
            'Compare before-and-after page clarity side-by-side before downloading.',
            'Chain your compressed PDF directly into Watermark, Protect, or PDF Viewer.'
        ],
        steps: [
            'Drop your oversized PDF into PDF Optimizer.',
            'Select a preset or enter your target size in KB or MB.',
            'Inspect the preview quality and download your compressed PDF.'
        ],
        faqs: [
            {
                q: 'How can I compress a PDF to under 2 MB or 500 KB?',
                a: 'Enter your exact target MB or KB value and run optimization; the tool balances page scale and JPEG quality to hit your limit.'
            },
            {
                q: 'Does PDF Optimizer store my documents?',
                a: 'No. All compression runs offline-capable inside your browser.'
            }
        ],
        related: ['pdf-merge', 'pdf-watermark', 'pdf-protect']
    },
    'pdf-unlock': {
        name: 'Unlock PDF – Remove Password & Restrictions',
        summary: 'Remove password prompts and owner print/copy restrictions from PDF files you are authorized to access. Decryption happens locally in your browser so passwords and sensitive files stay private.',
        features: [
            'Decrypt user-password and owner-restricted PDFs in one click.',
            'Passwords and PDF bytes never leave your browser.',
            'Chain unlocked PDFs directly into Merge, Split, or PDF Viewer.'
        ],
        steps: [
            'Select the locked PDF file from your device.',
            'Enter the current password if prompted to open the document.',
            'Download the unlocked PDF without password restrictions.'
        ],
        faqs: [
            {
                q: 'Is it safe to enter my PDF password here?',
                a: 'Yes. Decryption runs completely client-side in your browser; neither the password nor the file is transmitted anywhere.'
            },
            {
                q: 'Can this remove owner copy/print restrictions?',
                a: 'Yes, for authorized documents where decryption is permitted.'
            }
        ],
        related: ['pdf-protect', 'pdf-viewer', 'pdf-merge']
    },
    'pdf-protect': {
        name: 'Protect PDF – AES-256 Password Encryption',
        summary: 'Lock confidential academic papers, personal records, and private notes with strong AES-256 encryption. Set open passwords and configure printing or copying permissions directly in your browser.',
        features: [
            'Strong AES-256 PDF encryption performed locally on your device.',
            'Configure separate user (open) and owner (permissions) passwords.',
            'Restrict unauthorized printing, copying, or editing.'
        ],
        steps: [
            'Load the PDF you want to secure.',
            'Choose a strong open password and optional permission restrictions.',
            'Download your encrypted PDF immediately.'
        ],
        faqs: [
            {
                q: 'Are passwords stored or logged anywhere?',
                a: 'No. Encryption happens strictly in browser memory and cannot be recovered if lost.'
            },
            {
                q: 'Can I unlock the PDF later if I know the password?',
                a: 'Yes, using the Unlock PDF tool in Noteground Workspace.'
            }
        ],
        related: ['pdf-unlock', 'pdf-watermark', 'pdf-compressor']
    },
    'pdf-watermark': {
        name: 'PDF Watermark & Page Numbering Tool',
        summary: 'Stamp custom text watermarks, institutional logos, and automatic page numbers onto every page of your PDF. Customize opacity, rotation, placement, and font styling before exporting.',
        features: [
            'Add diagonal, tiled, or corner text watermarks and transparent image logos.',
            'Insert dynamic page numbering (e.g. Page 1 of N) with custom margins.',
            'Live visual preview across pages with 100% client-side export.'
        ],
        steps: [
            'Upload the PDF you want to brand or number.',
            'Configure your watermark text, logo image, or page number format.',
            'Preview placement on your pages and export the finished PDF.'
        ],
        faqs: [
            {
                q: 'Can I add both a text watermark and page numbers together?',
                a: 'Yes. You can layer text/image watermarks alongside automatic page numbers in a single export.'
            },
            {
                q: 'Does watermarking upload my notes to external servers?',
                a: 'No. All stamping and rendering runs locally inside your browser.'
            }
        ],
        related: ['pdf-protect', 'pdf-compressor', 'pdf-merge']
    }
};
