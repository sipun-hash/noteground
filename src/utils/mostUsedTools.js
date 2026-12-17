import { BookOpen, Combine, FileImage, FileText, Scan, Scissors } from 'lucide-react';

export const MOST_USED_TOOLS = [
    {
        id: 'pdf-viewer',
        title: 'PDF Viewer',
        icon: BookOpen,
        color: '#4f46e5'
    },
    {
        id: 'pdf-merge',
        title: 'Merge PDF',
        icon: Combine,
        color: '#ef4444'
    },
    {
        id: 'pdf-compressor',
        title: 'PDF Optimizer',
        icon: FileText,
        color: '#2563eb'
    },
    {
        id: 'pdf-split',
        title: 'Split PDF',
        icon: Scissors,
        color: '#f97316'
    },
    {
        id: 'img-to-pdf',
        title: 'Image to PDF',
        icon: FileImage,
        color: '#10b981'
    },
    {
        id: 'scanner',
        title: 'Quick Scanner',
        icon: Scan,
        color: '#0891b2'
    }
];
