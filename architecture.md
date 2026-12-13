# Noteground — System Architecture Documentation

> **Version:** 2.5.0-PRO  
> **Target Environment:** Cloudflare Pages (Edge Functions) + Firebase BaaS + Cloudinary Media CDN + React 19 Client SPA  
> **Domain:** [noteground.in](https://noteground.in)  
> **Last Updated:** September 2026  

---

## Table of Contents

1. [Executive Summary & Core Philosophy](#1-executive-summary--core-philosophy)
2. [High-Level Architecture & System Topography](#2-high-level-architecture--system-topography)
3. [Technology Stack Matrix](#3-technology-stack-matrix)
4. [Directory Structure & Module Breakdown](#4-directory-structure--module-breakdown)
5. [Frontend Architecture & State Management](#5-frontend-architecture--state-management)
6. [Data Architecture & Firestore Schema](#6-data-architecture--firestore-schema)
7. [Security & Access Control (RBAC)](#7-security--access-control-rbac)
8. [Client-Side Workspace Engine (Zero-Server Processing)](#8-client-side-workspace-engine-zero-server-processing)
9. [Edge Compute & Hybrid SEO Pipeline](#9-edge-compute--hybrid-seo-pipeline)
10. [Platform Economics, Gamification & Bounties](#10-platform-economics-gamification--bounties)
11. [Real-Time Messaging & Broadcast Subsystems](#11-real-time-messaging--broadcast-subsystems)
12. [Administrative Operations & Telemetry Suite](#12-administrative-operations--telemetry-suite)
13. [Performance Optimizations & UX Reliability](#13-performance-optimizations--ux-reliability)
14. [Deployment & Infrastructure Topology](#14-deployment--infrastructure-topology)

---

## 1. Executive Summary & Core Philosophy

**Noteground** is a decentralized academic resource exchange and client-side document processing platform. Designed for students, educators, and independent learners, Noteground pairs community-driven peer-to-peer note sharing with a suite of in-browser, privacy-respecting PDF and image manipulation utilities.

### Core Architectural Tenets:
1. **Edge-First SEO & Hybrid SSR:** Static client bundle delivered globally via Cloudflare Pages with edge-computed metadata rewrite (`HTMLRewriter`) to satisfy web crawlers, social share cards (OpenGraph / Twitter Cards), and indexing bots without maintaining dedicated SSR servers.
2. **Zero-Server Document Processing:** Heavy document operations (PDF merging, splitting, OCR-style scanning, page rearrangement, watermark application, encryption, and raster compression) execute 100% inside the user's browser runtime using WebAssembly, HTML5 Canvas, Web Workers, and specialized libraries (`pdf-lib`, `pdfjs-dist`). No confidential user files are transmitted to backend servers for tool execution.
3. **Managed Serverless Backend:** Authentication, user profiles, real-time messaging, note catalog indexing, search query telemetry, and site configuration are delegated to Firebase (Auth, Cloud Firestore with IndexedDB offline persistence) and Cloudinary (direct media distribution and on-the-fly PDF page rasterization).
4. **Balanced Peer Economics:** A self-sustaining credit and contribution economy incentivizes high-quality uploads and prevents scraping, reinforced by automated milestone badges and community-driven note requests ("Bounties").

---

## 2. High-Level Architecture & System Topography

The diagram below illustrates the multi-tier interaction between edge functions, client single-page application (SPA), Firebase BaaS, Cloudinary CDN, and browser-native engines.

```mermaid
flowchart TB
    subgraph Users["End Users & Search Engine Crawlers"]
        Browser["Desktop & Mobile Browsers"]
        Bots["Crawlers & Social Bots (Googlebot, TwitterBot, etc.)"]
    end

    subgraph EdgeTier["Cloudflare Pages Network (Edge Runtime)"]
        CFRouter["Cloudflare Edge Router"]
        EdgeRewriter["HTMLRewriter Engine<br/>(functions/_shared.js)"]
        EdgeSitemap["Dynamic Note Sitemap<br/>(functions/sitemap-notes.xml.js)"]
        StaticAssets["Vite Static SPA Bundle<br/>(HTML, JS, CSS, Assets)"]
    end

    subgraph ClientApp["Browser Runtime (React 19 SPA)"]
        Router["React Router v7"]
        subgraph StateLayer["Contexts & State Engines"]
            AuthCtx["AuthContext (Presence, Healing, Roles)"]
            ConfigCtx["ConfigContext (Remote Config, Theming)"]
            NotesCache["NotesContext (Ref-based In-Memory Cache)"]
            Hooks["usePersistentState & useInstantNavigate"]
        end
        subgraph BrowserEngines["Client-Side Processing Engines"]
            PdfEngine["pdf-lib & pdfjs-dist Web Workers"]
            CanvasEngine["HTML5 Canvas 2D Image Processor"]
            CryptoEngine["@pdfsmaller Encrypt/Decrypt"]
        end
    end

    subgraph ExternalCloud["Cloud Infrastructure & BaaS"]
        subgraph FirebaseServices["Google Firebase Platform"]
            FirebaseAuth["Firebase Authentication"]
            FirestoreDB["Cloud Firestore Database<br/>(IndexedDB Cached)"]
            FirestoreREST["Firestore REST API v1<br/>(Query from Edge Functions)"]
        end
        subgraph MediaCDN["Cloudinary Media Pipeline"]
        DirectUpload["Unsigned Direct Upload"]
            DynamicTransform["On-The-Fly Page Rasterization<br/>(PDF to JPG / Preview / Forced Download)"]
        end
    end

    Bots -->|Request URL| CFRouter
    Browser -->|Request URL| CFRouter

    CFRouter -->|Bot / Note Path| EdgeRewriter
    CFRouter -->|Sitemap Request| EdgeSitemap
    CFRouter -->|SPA Asset Request| StaticAssets

    EdgeRewriter -->|Query Metadata| FirestoreREST
    EdgeSitemap -->|Query Published Slugs| FirestoreREST
    StaticAssets --> Browser

    Browser --> ClientApp
    ClientApp --> Router
    Router --> StateLayer
    Router --> BrowserEngines

    AuthCtx <-->|Session & Identity| FirebaseAuth
    StateLayer <-->|Real-Time Sync & Subscriptions| FirestoreDB
    ClientApp -->|Upload Note PDFs| DirectUpload
    ClientApp -->|Fetch Rendered Previews & Blobs| DynamicTransform
```

---

## 3. Technology Stack Matrix

| Domain | Technology | Version | Purpose / Scope |
| :--- | :--- | :--- | :--- |
| **Core Framework** | React | `^19.2.4` | UI component tree, hooks, concurrent rendering |
| **DOM Renderer** | React DOM | `^19.2.4` | Virtual DOM hydration and reconciliation |
| **Build & Tooling** | Vite | `^8.0.1` | Ultra-fast HMR, ES module bundling, tree shaking |
| **Routing** | React Router DOM | `^7.13.1` | Client-side routing, route loaders, nested navigation |
| **Edge Compute** | Cloudflare Pages Functions | Modern Edge | Edge SSR HTML rewriting, bot meta injection, dynamic sitemaps |
| **Database & Auth** | Firebase (SDK v12) | `^12.11.0` | Cloud Firestore, Google Auth, Email Auth, offline persistence |
| **Document Processing** | `pdf-lib` | `^1.17.1` | In-memory PDF assembly, page extraction, watermarking |
| **PDF Rendering** | `pdfjs-dist` | `^4.10.38` | Web Worker canvas rasterization, thumbnail generation |
| **PDF Security** | `@pdfsmaller/pdf-encrypt`<br/>`@pdfsmaller/pdf-decrypt` | `^1.0.2`<br/>`^1.0.1` | AES-256 client-side PDF encryption, password removal |
| **Archive Compression**| `jszip` | `^3.10.1` | Zipping exported images from multi-page document conversions |
| **Drag and Drop** | `@dnd-kit/core`, `@dnd-kit/sortable` | `^6.3.1` / `^10.0.0` | Fluid touch & pointer reordering for PDF page sorter |
| **Animation Engine** | `framer-motion` | `^12.38.0` | Hardware-accelerated UI transitions and modal layouts |
| **Iconography** | `lucide-react` | `^0.577.0` | Accessible vector icon library |
| **Head Management** | `react-helmet-async` | `^3.0.0` | Client-side reactive document title and meta updates |
| **Media Delivery** | Cloudinary REST / CDN | Unsigned v1_1 | Secure, direct PDF storage and auto-formatting |
| **HTTP Client** | Axios | `^1.13.6` | Multipart upload streaming to Cloudinary endpoints |
| **Linting & Code Quality**| ESLint (Flat Config) | `^9.39.4` | Static syntax analysis and React Hooks verification |

---

## 4. Directory Structure & Module Breakdown

```text
noteground/
├── .env.example               # Template for required Firebase & Cloudinary env vars
├── firestore.rules            # Granular declarative security rules for Cloud Firestore
├── firebase.json              # Firebase CLI configuration
├── index.html                 # Main SPA entrypoint template
├── package.json               # Dependency definitions and build scripts
├── vite.config.js             # Vite development server and build configurations
│
├── functions/                 # Cloudflare Pages Functions (Edge Runtime)
│   ├── _shared.js             # Shared metadata fetcher, HTMLRewriter, and caching logic
│   ├── sitemap-notes.xml.js   # Dynamic Firestore REST sitemap generator
│   ├── note/
│   │   └── [[id]].js          # Fallback ID-based OpenGraph Edge rewrite
│   ├── notes/
│   │   └── [[slug]].js        # Slug-based OpenGraph Edge rewrite with stale-while-revalidate
│   └── workspace/
│       └── [[tool]].js        # Dynamic meta injection for 12+ workspace tools
│
├── scripts/
│   └── generate-sitemap.js    # Pre-build node script producing static XML sitemaps
│
├── public/                    # Static assets, manifests, icons, static sitemaps
│   ├── favicon.png / .ico
│   ├── sitemap-static.xml     # Auto-generated static pages sitemap
│   └── sitemap.xml            # Root sitemap index linking static + notes sitemaps
│
└── src/                       # Application Source Root
    ├── main.jsx               # React 19 root bootstrap
    ├── App.jsx                # Router, lazy component imports, navigation scroll manager
    ├── index.css              # Neumorphic / Soft-UI design tokens, themes & resets
    ├── App.css                # Global layout wrappers
    │
    ├── components/            # Reusable UI & Layout Components (16 components)
    │   ├── Avatar.jsx         # Dynamic profile avatar with rank-based tier rings
    │   ├── Banner.jsx         # Global dynamic site notification banner
    │   ├── BottomBar.jsx      # Mobile navigation bar with auto-hide scroll behaviors
    │   ├── BroadcastModal.jsx # Global modal transmission popup with priority styles
    │   ├── DeleteAccountModal.jsx # Multi-step account deletion & data wipe dialog
    │   ├── FeatureSlider.jsx  # Hero section trending resource carousel
    │   ├── Feedback.jsx       # Loaders, ConfirmModal, AlertModal, ButtonLoader
    │   ├── HelpButton.jsx     # Floating quick-support action button
    │   ├── LiveToast.jsx      # Global alert notification snackbar
    │   ├── Navbar.jsx         # Responsive desktop/mobile header with user menu
    │   ├── NoteCard.jsx       # Canonical note card with preview trigger & stats
    │   ├── ReferralBanner.jsx # User growth incentive card
    │   ├── RotatingPlaceholder.jsx # Animated trending search input placeholder
    │   ├── SEO.jsx            # Head tag controller (react-helmet-async)
    │   ├── ToolErrorBoundary.jsx # Isolated crash boundaries for heavy PDF tools
    │   └── VerifiedBadge.jsx  # Academic verification badge
    │
    ├── context/               # Core React Context Providers
    │   ├── AuthContext.jsx    # Identity, profile, presence, auto-healing, ban guards
    │   ├── ConfigContext.jsx  # Remote configuration listener and CSS variable injector
    │   └── NotesContext.jsx   # Ref-based zero-rerender feed cache
    │
    ├── hooks/                 # Custom React Hooks
    │   ├── useInstantNavigate.js # Zero-latency touchstart navigation with prefetching
    │   └── usePersistentState.js # LocalStorage-backed state with dirty validation
    │
    ├── services/              # External Cloud & BaaS Services
    │   ├── firebase.js        # Firebase app, auth, Firestore + IndexedDB setup
    │   ├── cloudinary.js      # Unsigned upload pipeline to Cloudinary
    │   └── download.js        # Multi-strategy download dispatcher (Blob / Cloudinary FL)
    │
    ├── utils/                 # Utility Libraries
    │   ├── prefetch.js        # Route & tool prefetchers using dynamic imports
    │   └── slugify.js         # SEO-friendly URL slug generator with collision resolution
    │
    └── pages/                 # Route Views & Workspaces (23 Pages)
        ├── Home.jsx           # Landing page, infinite note feed, workspace promotional rail
        ├── NoteDetails.jsx    # Note viewer, on-the-fly multi-page preview, download handler
        ├── Upload.jsx         # Note upload wizard with duplicate detection & anti-spam
        ├── Search.jsx         # Instant note search with filter tabs & search telemetry
        ├── AdminPanel.jsx     # Full-fledged administrative control center (4,000+ lines)
        ├── Bounties.jsx       # Note request exchange and bounty fulfillment
        ├── ChatRoom.jsx       # Peer-to-peer real-time chat with message threads
        ├── Messages.jsx       # Messaging inbox and conversation list
        ├── Leaderboard.jsx    # Platform ranking system (Uploaders, Credits, Badges)
        ├── Activity.jsx       # User upload performance metrics and calendar analytics
        ├── Profile.jsx        # Account management, saved notes, upload catalog
        ├── ManageCredits.jsx  # Credit transaction ledger and balance animation
        ├── Settings.jsx       # User preferences and security controls
        ├── Support.jsx        # Query dispatcher and user support ticket submission
        ├── Guidelines.jsx     # Community standards and academic integrity rules
        ├── PrivacyPolicy.jsx  # Platform privacy and data collection policy
        ├── Maintenance.jsx    # Administrative lockdown screen
        ├── Suspended.jsx      # Ban appeal and suspended account screen
        ├── NotFound.jsx       # 404 handler with quick navigation
        ├── MigrateSlugs.jsx   # Administrative batch migration tool for legacy note slugs
        ├── Workspace.jsx      # Central hub for all 13 document utilities
        │
        └── tools/             # Client-Side PDF & Media Engines (12 Utilities)
            ├── PdfMerge.jsx        # Combines multiple PDFs with reorder support
            ├── PdfSplit.jsx        # Range extraction & individual page splitter
            ├── PdfRearrange.jsx    # Drag-and-drop page reorder, rotation & deletion
            ├── PdfToImg.jsx        # High-res JPG/PNG export zipped via JSZip
            ├── ImgToPdf.jsx        # Transforms raw photos/scans into clean PDF
            ├── Scanner.jsx         # Camera stream, perspective crop & binarization filters
            ├── MicroPdf.jsx        # N-up pocket xerox printing with fold/cut guides
            ├── ImgCompressor.jsx   # KB/MB targeted image re-scaler & format optimizer
            ├── PdfCompressor.jsx   # Multi-pass iterative canvas PDF size compressor
            ├── PdfUnlock.jsx       # Decrypts password-protected PDFs client-side
            ├── PdfProtect.jsx      # AES-256 password lock & permission constraints
            └── PdfWatermark.jsx    # Dynamic text/image watermarks and page numbering
```

---

## 5. Frontend Architecture & State Management

### 5.1 Application Bootstrap & Dynamic Configuration

The application tree is structured to ensure that authentication and global configuration are established before rendering protected or customizable routes:

```
[AuthProvider]
  └── [ConfigProvider]
        └── [NotesProvider]
              └── [Router]
                    └── [ScrollManager]
                          └── [LogicWrapper]
                                └── [Suspense (UniqueLoader)]
                                      └── [Routes]
```

1. **ConfigProvider (`src/context/ConfigContext.jsx`):**
   - Subscribes to the single `config/site` document in Firestore in real time.
   - Enforces a **2-second safety timeout**: If network latency delays Firestore, default parameters are applied immediately to eliminate UI blocking and maintain crawlability for Googlebot.
   - Dynamically injects theme styles directly into CSS variables on the root document element:
     - `--primary`, `--primary-accent`, `--bg-main`, `--surface`.
   - Manages global state switches: `maintenanceMode`, `allowGuest`, `allowSignups`, `autoVerifyNotes`, `creditsPerUpload`, `downloadCost`.

2. **LogicWrapper (`src/App.jsx`):**
   - Implements the top-level route guards:
     - **Authentication Guard (`PrivateRoute`):** Redirects unauthenticated requests to `/login`.
     - **Maintenance Mode Guard:** Halts access for non-admin accounts and renders `<Maintenance />`.
     - **Guest Access Guard:** Restricts unauthenticated access when `allowGuest` is turned off.
     - **Suspension Guard:** Immediately isolates accounts with 5 or more reports and renders `<Suspended />`.
   - Controls mobile and desktop responsive header/bottom-bar visibility based on scroll direction and velocity (hides on scroll down past 80px, restores immediately on scroll up).

3. **ScrollManager (`src/App.jsx`):**
   - Bypasses standard browser scroll restoration to accommodate asynchronously loaded content.
   - Saves `scrollTop` positions to `sessionStorage` per pathname.
   - On `POP` (back/forward navigation), monitors DOM mutations using a `MutationObserver` on `#main-content`, smoothly scrolling to the precise previous scroll coordinate as soon as dynamic items hydrate, with user-interruption cancellation.

### 5.2 Ref-Based Feed Cache (`src/context/NotesContext.jsx`)

To eliminate unnecessary re-renders when navigating back and forth between the Home note feed and individual `NoteDetails` pages:
- `NotesContext` utilizes a **mutable `useRef` cache** rather than React component state.
- When the feed loads data, sets filters, or adjusts infinite scroll positions, it patches `cache.current` without forcing render passes across unrelated component branches.
- Components selectively hydrate their local state from the cache on mount, achieving instantaneous page returns with zero network refetches.

### 5.3 Custom Hooks

- **`usePersistentState(key, defaultValue, persistOnlyIfDirty)`:**
  Synchronizes UI drafts (e.g., note upload forms, support tickets, chat drafts) with `localStorage`. Automatically purges entries if the draft is reverted or emptied, protecting against storage leaks.
- **`useInstantNavigate()`:**
  Tracks mobile touch trajectories via `onTouchStart` and `onTouchEnd`. Pre-triggers dynamic route prefetching while the user's finger is still pressed on the screen, executing navigation before the click event fires to achieve perceived zero-millisecond page transitions.

---

## 6. Data Architecture & Firestore Schema

Noteground utilizes a normalized Cloud Firestore document model. Document reads are mirrored into **IndexedDB** on the client, granting instant offline access and reducing database read costs.

```mermaid
erDiagram
    USERS ||--o{ NOTES : "uploads"
    USERS ||--o{ REQUESTS : "creates/fulfills"
    USERS ||--o{ REPORTS : "files/receives"
    USERS ||--o{ QUERIES : "submits"
    USERS }o--o{ CHATROOMS : "participates"
    CHATROOMS ||--o{ MESSAGES : "contains"
    NOTES ||--o{ REPORTS : "targeted by"

    USERS {
        string userId PK
        string name
        string email
        string photoURL
        number credits
        number uploadCount
        number reports
        boolean verified
        array downloadHistory
        array savedNotes
        array notifications
        timestamp createdAt
        timestamp lastSeen
    }

    NOTES {
        string id PK
        string slug
        string title
        string subject
        string description
        string fileURL
        string publicId
        number pages
        string uploadedBy FK
        string userName
        string userPhoto
        number downloadCount
        number viewCount
        boolean verified
        boolean featured
        boolean archived
        map ratings
        timestamp createdAt
    }

    REQUESTS {
        string id PK
        string title
        string subject
        string description
        number reward
        string requestedBy FK
        string requestedByName
        boolean fulfilled
        string fulfilledBy FK
        string fulfilledByName
        string noteId FK
        string noteSlug
        timestamp createdAt
        timestamp fulfilledAt
    }

    CHATROOMS {
        string id PK
        array members
        map unreadCount
        map lastReadMessage
        string lastMessage
        string lastSender
        timestamp lastUpdated
    }

    MESSAGES {
        string id PK
        string senderId FK
        string text
        timestamp timestamp
        boolean read
    }

    REPORTS {
        string id PK
        string noteId FK
        string noteTitle
        string uploaderId FK
        string reporterId FK
        string reporterEmail
        string reason
        timestamp timestamp
    }

    APPEALS {
        string id PK
        string userId FK
        string userEmail
        string userName
        string reason
        string status
        timestamp timestamp
    }

    QUERIES {
        string id PK
        string userId FK
        string name
        string email
        string subject
        string message
        string status
        timestamp createdAt
    }

    BROADCASTS {
        string id PK
        string title
        string message
        string type
        string theme
        string icon
        string priority
        string target
        timestamp sentAt
        number audienceCount
    }

    CONFIG {
        string id PK
        string siteName
        string primaryColor
        string accentColor
        string bgColor
        number creditsPerUpload
        number downloadCost
        number maxUploadMB
        boolean maintenanceMode
        boolean allowGuest
        boolean allowSignups
        boolean autoVerifyNotes
        array subjects
        map broadcast
    }
```

---

## 7. Security & Access Control (RBAC)

Database security is governed by declarative rules defined in `firestore.rules` (Security Rules Version 2). The security design adheres to strict principles:

### 7.1 Declarative Security Functions
```javascript
function isSignedIn() {
  return request.auth != null;
}
function isOwner(uid) {
  return request.auth.uid == uid;
}
function isAdmin() {
  return request.auth != null && request.auth.token.email == 'mrsipun476@gmail.com';
}
function onlyChanges(fields) {
  return request.resource.data.diff(resource.data).affectedKeys().hasOnly(fields);
}
```

### 7.2 Core Security Invariants
1. **Anti-Tampering on Note Creation:**
   - When a note is created, `request.resource.data.uploadedBy` must strictly match `request.auth.uid`.
   - Users cannot grant themselves verified status (`request.resource.data.verified == false`).
2. **Field-Restricted Updates:**
   - **Notes:** An owner can update title, subject, or description, but cannot modify `downloadCount` or `verified`. Regular users can only update `ratings` or increment `downloadCount`.
   - **Users:** Authenticated users can modify their profile details, but **cannot self-award credits** or mutate `uploadCount`. Updates modifying credits are rejected unless executed by admin privileges.
3. **Privacy of Communications & User Records:**
   - Direct user profile queries are restricted to signed-in accounts to eliminate email scraping by automated bots.
   - Chat room documents and the underlying `messages` subcollection are accessible solely to users listed in the room's `members` array or the platform administrator.
   - Support queries are private to the creator (`isOwner(resource.data.userId)`) and the admin.
4. **Catch-All Default Deny:**
   - Any document collection not explicitly permitted is rejected (`match /{document=**} { allow read, write: if false; }`).

---

## 8. Client-Side Workspace Engine (Zero-Server Processing)

The `/workspace` suite contains 12 production utilities operating purely within the client's execution thread.

```mermaid
flowchart LR
    subgraph Inputs
        PDFIn["PDF Documents"]
        ImgIn["Image Files (JPG, PNG, WebP)"]
        CamIn["Webcam / Mobile Camera Stream"]
    end

    subgraph MemoryProcessing["Client In-Memory Pipeline"]
        ArrayBuf["ArrayBuffer / Uint8Array"]
        Worker["PDF.js Web Worker<br/>(pdf.worker.min.mjs)"]
        PDFLib["pdf-lib PDFDocument Model"]
        Canvas2D["HTML5 Offscreen Canvas 2D"]
        JSZipEngine["JSZip Archive Generator"]
    end

    subgraph WorkspaceOutputs["Instant Local Deliverables"]
        MergedPDF["Merged / Arranged PDF"]
        CompressedPDF["Optimized Rescaled PDF"]
        ZippedImgs["Extracted ZIP of Images"]
        ScannedDoc["High-Contrast Clean PDF"]
        NUpSheet["Micro Xerox Grid Document"]
    end

    PDFIn --> ArrayBuf
    ImgIn --> Canvas2D
    CamIn --> Canvas2D

    ArrayBuf --> Worker
    ArrayBuf --> PDFLib

    Worker --> Canvas2D
    Canvas2D --> PDFLib
    Canvas2D --> JSZipEngine

    PDFLib --> MergedPDF
    PDFLib --> CompressedPDF
    PDFLib --> ScannedDoc
    PDFLib --> NUpSheet
    JSZipEngine --> ZippedImgs
```

### 8.1 PDF Tools Implementation

1. **`PdfMerge.jsx`:**
   Loads candidate documents into array buffers, instantiates a master `PDFDocument` via `pdf-lib`, calls `copyPages()` to extract all or selected indices, and commits them sequentially before triggering an immediate blob download.
2. **`PdfSplit.jsx`:**
   Parses page ranges (e.g., `1-3, 5, 8-10`). Generates individual single-page documents or bundled range files, offering individual downloads or a collective ZIP archive via `JSZip`.
3. **`PdfRearrange.jsx`:**
   Renders real-time visual page cards using `pdfjs-dist` inside an offscreen canvas. Drag-and-drop sequencing is handled via `@dnd-kit/sortable`. Users can delete pages or rotate individual orientations in increments of 90 degrees before compiling the modified document through `pdf-lib`.
4. **`PdfCompressor.jsx`:**
   Employs a multi-pass optimization algorithm. It reads vector pages via `pdfjs-dist`, renders them to a 2D canvas at calculated viewport scales (1.0 down to 0.6), applies JPEG compression quality targets (0.95 down to 0.50), and rebuilds the PDF. If compression yields a larger size (such as for pure text PDFs), the engine aborts and preserves the original file.
5. **`MicroPdf.jsx` (Micro Xerox Pocket Notes):**
   Generates compact cheat sheets and pocket reference pages:
   - Supports 2x2, 3x3, 4x4, and custom N-up grids.
   - Calculates millimetre/centimetre edge cropping to eliminate whitespace margins.
   - Renders visual cutting guidelines and folding paths onto each composite sheet.
6. **`PdfUnlock.jsx` & `PdfProtect.jsx`:**
   Leverages `@pdfsmaller/pdf-decrypt` and `@pdfsmaller/pdf-encrypt` to execute AES-256 standard encryption or restriction removal client-side.
7. **`PdfWatermark.jsx`:**
   Overlays customizable text strings (rotation, opacity, font size, diagonal positioning) or secondary image watermarks onto existing PDF byte buffers.

### 8.2 Image & Scanner Utilities

1. **`Scanner.jsx`:**
   Captures physical documents through `navigator.mediaDevices.getUserMedia` or file uploads. Features a custom image-processing pipeline:
   - Perspective cropping and rotation adjustments.
   - Grayscale and high-contrast monochrome conversion using luminance formulas (`0.299*R + 0.587*G + 0.114*B`).
   - "Magic" document enhancement: adaptive contrast expansion and brightness boost to transform mobile camera photos of paper into clean digital scans.
2. **`ImgCompressor.jsx` & `ImgToPdf.jsx` / `PdfToImg.jsx`:**
   Performs format conversions between JPG, PNG, and WebP, allowing users to specify exact target file limits (KB or MB) with automated canvas dimension scaling.

---

## 9. Edge Compute & Hybrid SEO Pipeline

To achieve instant single-page application interactivity while securing indexability on search engines and rich link previews on platforms like WhatsApp, Twitter, and LinkedIn, Noteground pairs Cloudflare Pages Functions with a dual sitemap architecture.

### 9.1 Edge Metadata Injection via `HTMLRewriter`

When an inbound request hits a note URL (`/notes/:slug` or `/note/:id`) or a workspace tool (`/workspace/:tool`):
1. **Cloudflare Pages Function** catches the request at the edge.
2. The function checks whether the request relates to a dynamic note. If so, it dispatches an asynchronous fetch to the **Firestore REST API** (`https://firestore.googleapis.com/v1/projects/.../runQuery`).
3. The function fetches the raw root `index.html` asset from the static host.
4. Using Cloudflare's C++ native streaming `HTMLRewriter`:
   - `<title>` is rewritten to the note's academic title.
   - `<meta name="description">` is populated with the note excerpt.
   - `<link rel="canonical">` is set to the canonical slug URL.
   - `<meta property="og:*">` and `<meta name="twitter:*">` tags are injected into `<head>`.
   - The preview image URL is dynamically generated using Cloudinary's on-the-fly PDF page transformation:
     `url.replace('.pdf', '.jpg').replace('/upload/', '/upload/w_1200,h_630,c_fill,pg_1,q_auto,f_jpg/')`
5. The rewritten HTML stream is returned with edge cache headers (`s-maxage=3600, stale-while-revalidate`), offloading origin traffic.

### 9.2 Dual Sitemap Architecture

```text
               ┌──────────────────────────────┐
               │    https://noteground.in/    │
               │         sitemap.xml          │
               │       (Sitemap Index)        │
               └──────────────┬───────────────┘
                              │
              ┌───────────────┴───────────────┐
              ▼                               ▼
  ┌────────────────────────┐      ┌────────────────────────┐
  │   /sitemap-static.xml  │      │   /sitemap-notes.xml   │
  │      (Build-Time)      │      │     (Edge Dynamic)     │
  │                        │      │                        │
  │ • Root "/"             │      │ • Queries Firestore    │
  │ • Search "/search"     │      │   REST for all active, │
  │ • Bounties "/bounties" │      │   unarchived note      │
  │ • Rank "/rank"         │      │   slugs                │
  │ • 13 Workspace Tools   │      │ • Cached at CDN Edge   │
  │ • Legal / Support      │      │   (s-maxage=43200)     │
  └────────────────────────┘      └────────────────────────┘
```

1. **Static Sitemap Generator (`scripts/generate-sitemap.js`):**
   Executes during `npm run prebuild`. Builds `sitemap-static.xml` containing all fixed platform routes and workspace utilities with priority scoring and changes frequencies.
2. **Dynamic Notes Sitemap Function (`functions/sitemap-notes.xml.js`):**
   Executed as a Cloudflare Worker at `/sitemap-notes.xml`. Queries the Firestore REST endpoint directly for all active, unarchived notes containing valid slugs, outputting standard XML with a 12-hour CDN cache (`s-maxage=43200`).

---

## 10. Platform Economics, Gamification & Bounties

Noteground implements an economic flywheel designed to maintain catalog growth while deterring bulk automated scraping:

```mermaid
stateDiagram-v2
    [*] --> NewUser: Registration
    NewUser --> ActiveUser: Granted 5 Welcome Credits

    state ActiveUser {
        [*] --> Browsing
        Browsing --> FreePreview: Instant Cloudinary Multi-Page View (0 Credits)
        Browsing --> DownloadNote: Download PDF (-1 Credit)
        DownloadNote --> LowCredits: Credits = 0
    }

    state IncentiveLoop {
        LowCredits --> UploadNote: Upload Academic Note
        UploadNote --> Verification: System or Admin Verify
        Verification --> ActiveUser: Awarded +5 Credits per Upload
        LowCredits --> FulfillBounty: Fulfill Student Request
        FulfillBounty --> ActiveUser: Receive Bounty Reward Credits
    }
```

### 10.1 Credit Economics
- **Initial Grant:** New accounts receive 5 credits upon successful email or Google registration.
- **Consumption:** Downloading a complete PDF document costs credits (configured by default to 1 credit via `config.downloadCost`). Reading, page-flipping, and zooming in multi-page preview mode is **100% free** and requires zero credits.
- **Replenishment:** Uploading a qualifying note awards +5 credits (`config.creditsPerUpload`).
- **Auto-Healing:** The client's `AuthContext` monitors user credit records against negative drift or missing schema fields, automatically resetting and synchronizing balances against historical uploads.

### 10.2 Contributor Tier Progression
Upload thresholds unlock distinct visual recognition badges and avatar rings:
- **Bronze Contributor:** 5 validated uploads.
- **Silver Contributor:** 10 validated uploads.
- **Gold Contributor:** 25 validated uploads.
- **Legend Status:** 50+ validated uploads (Unlocks unrestricted platform access).

### 10.3 Bounties & Note Requests (`src/pages/Bounties.jsx`)
Users in need of specific academic papers or lecture materials can publish open Bounties specifying subject, description, and an attached credit reward. Other students can fulfill the bounty either by linking an existing note or uploading a new PDF, triggering an atomic transfer of the reward upon fulfillment.

---

## 11. Real-Time Messaging & Broadcast Subsystems

### 11.1 Peer-to-Peer Chat Architecture (`src/pages/ChatRoom.jsx` & `Messages.jsx`)
- Communication occurs in designated `chatRooms` indexed by participant IDs (`members: [uid1, uid2]`).
- Individual messages reside inside a `/chatRooms/{roomId}/messages` subcollection, ordered chronologically by Firestore `serverTimestamp()`.
- Unread message badges are tracked via an unread map on the parent room document (`unreadCount[uid]: number`), updated in real time via Firestore listener in `AuthContext`.
- Users maintain a presence heartbeat (`lastSeen`) synchronized every 4 minutes while the app is active.

### 11.2 Broadcast & System Notification Engine
Administrators can broadcast announcements across three distinct delivery channels:
1. **Toast Notification:** Pushed to user notification feeds (`users/{uid}.notifications`).
2. **Modal Transmissions (`BroadcastModal.jsx`):** Triggered immediately for all active users upon release, supporting critical updates, gift credits, or scheduled platform announcements.
3. **Targeted Dispatches:** Broadcasts can be segmented by user status (`all`, `verified`, or `new` accounts registered within the previous 7 days) and sent immediately via batched writes (`writeBatch`, 400 documents per chunk) or queued in `scheduled_broadcasts`.

---

## 12. Administrative Operations & Telemetry Suite

The administrative portal (`src/pages/AdminPanel.jsx`, comprising over 4,000 lines of modular control code) provides complete operational oversight:

```text
AdminPanel
├── 1. Overview
│   ├── Dashboard (Platform health metrics, download velocity, verification rate)
│   └── Notes Catalog (Bulk selection, inline title editing, instant verification, deletions)
│
├── 2. Management
│   ├── Users (Account telemetry, report counts, manual credit adjustments, ban management)
│   ├── Reports (Inspection of user-flagged documents with dismiss/delete actions)
│   ├── Appeals (Review and verdict pipeline for accounts suspended at 5 strikes)
│   └── Queries (Customer support ticketing with status workflow and email response links)
│
└── 3. System
    ├── Searches (Aggregated search term analytics with frequency counters)
    ├── Broadcast (Composer for immediate/scheduled alerts with live modal preview)
    ├── Customize (Runtime theme editor: HSL palette, background colors, custom fonts)
    └── Settings (Global switches: Guest access, maintenance mode, signups, upload limits)
```

- **Runtime Theming:** Administrators can modify brand colors, background tints, and font selections (`Outfit`, `Inter`, `Roboto`, `Plus Jakarta Sans`) in real time. Changes committed to `config/site` propagate to all active clients within milliseconds via `ConfigContext`.
- **Search Telemetry:** Search queries entered on the home feed or search view are logged to `searchLogs` after a 1,500ms debounce. The administrative panel aggregates these entries to highlight trending subject demands and unmet curriculum needs.

---

## 13. Performance Optimizations & UX Reliability

1. **Code Splitting & Route Chunking:**
   All primary views and heavy tool pages are loaded asynchronously using `React.lazy()` and wrapped in `<React.Suspense>` with a branded skeleton loader (`UniqueLoader`), keeping the initial vendor bundle small and fast to load.
2. **Predictive Route & Tool Prefetching:**
   `src/utils/prefetch.js` enables speculative module loading. When a user hovers over navigation links or workspace promo cards, the target module chunk is fetched before the click occurs.
3. **Cloudinary Dynamic Preview Pipeline:**
   Instead of downloading multi-megabyte PDFs to display page previews, NoteDetails calculates the target page and requests optimized raster images from Cloudinary (`w_800,c_limit,pg_${page},q_auto,f_auto`). A 10px blurred preview test is queried in parallel to dynamically discover total page count without parsing the full PDF file.
4. **Tool Crash Isolation (`ToolErrorBoundary.jsx`):**
   Heavy WebAssembly and Canvas operations within the workspace are wrapped in localized React Error Boundaries. If an out-of-memory or format parsing failure occurs within a complex PDF tool, the failure is isolated to that specific container, leaving the rest of the application intact.
5. **Memory Leak Safeguards:**
   Blob URLs generated from client-side PDF compilations are tracked and explicitly revoked via `URL.revokeObjectURL()` during component unmount cycles.

---

## 14. Deployment & Infrastructure Topology

```text
                ┌─────────────────────────────────────────┐
                │          Git Repository (Main)          │
                └────────────────────┬────────────────────┘
                                     │
                                     ▼
                ┌─────────────────────────────────────────┐
                │       Cloudflare Pages CI / CD          │
                │   Build: "npm run build"                │
                │   Prebuild: "generate-sitemap.js"       │
                │   Output Directory: "dist"              │
                └─────────┬─────────────────────┬─────────┘
                          │                     │
                          ▼                     ▼
           ┌────────────────────────┐  ┌────────────────────────┐
           │ Cloudflare Edge Engine │  │ Edge Pages Functions   │
           │  Global CDN Assets     │  │  /functions/*          │
           │  (HTML, JS, CSS, WebP) │  │  • HTMLRewriter SSR    │
           │                        │  │  • sitemap-notes.xml   │
           └────────────────────────┘  └────────────────────────┘
```

### Environment Configuration Variables (`.env`)
The platform depends on build-time environment injection (prefixed with `VITE_`):

```bash
# Firebase Production Configuration
VITE_FIREBASE_API_KEY="AIzaSy..."
VITE_FIREBASE_AUTH_DOMAIN="notes-64721.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="notes-64721"
VITE_FIREBASE_STORAGE_BUCKET="notes-64721.appspot.com"
VITE_FIREBASE_MESSAGING_SENDER_ID="365..."
VITE_FIREBASE_APP_ID="1:365...:web:..."

# Cloudinary Unsigned Pipeline
VITE_CLOUDINARY_CLOUD_NAME="d..."
VITE_CLOUDINARY_UPLOAD_PRESET="noteground_unsigned"
```

> **Security Advisory:** The Firebase Web API Key is restricted to domain referrers (`noteground.in/*` and `localhost/*`). Cloudinary credentials on the client are limited strictly to an unsigned upload preset restricted to PDF format validation and a 5MB size ceiling. Administrative actions require explicit authentication against designated admin email identity verified by Cloud Firestore security rules.
