const fs = require('fs');

let c = fs.readFileSync('src/pages/NoteDetails.jsx', 'utf8');

// 1. Update the SEO constants logic
const oldSEOLogic = `    const seoDesc = note
        ? \`Download "\${note.title}" \${note.subject ? \`(\${note.subject}) \` : ''}for free on Noteground. \${note.description ? note.description.slice(0, 80).trim() + '...' : 'Free academic PDF shared by the student community.'}\`
        : 'View and download this free academic note PDF on Noteground. Shared by students, for students.';`;

const newSEOLogic = `    const seoDesc = note
        ? \`Download "\${note.title}" \${note.subject ? \`(\${note.subject}) \` : ''}for free on Noteground. \${note.description ? note.description.slice(0, 80).trim() + '...' : 'Free academic PDF shared by the student community.'}\`
        : 'View and download this free academic note PDF on Noteground. Shared by students, for students.';
    const seoImage = note?.fileURL
        ? note.fileURL.replace('.pdf', '.jpg').replace('/upload/', '/upload/w_1200,h_630,c_fill,pg_1,q_auto,f_jpg/')
        : undefined;`;

if (c.includes(oldSEOLogic)) {
    c = c.replace(oldSEOLogic, newSEOLogic);
}

// 2. Inject the SEO tag inside the returns.
const seoTag = `<SEO title={seoTitle} description={seoDesc} image={seoImage} />`;

if (!c.includes(seoTag)) {
    c = c.replace(/{Header}/g, seoTag + '\n            {Header}');
    c = c.replace(/<h1 style={{ fontWeight: '900' }}>Note not found<\/h1>/, seoTag + '\n              <h1 style={{ fontWeight: \'900\' }}>Note not found</h1>');
}

fs.writeFileSync('src/pages/NoteDetails.jsx', c);
