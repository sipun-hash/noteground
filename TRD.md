# Technical Requirements Document (TRD)
## Noteground — Academic Exchange & Client-Side Document Workspace

> **Document Version:** 1.0.0-PRO  
> **Release Target:** Production (`v2.5.0-PRO`)  
> **Target Environment:** Cloudflare Pages (Edge Workers) + Firebase Serverless (Auth, Firestore) + Cloudinary Media CDN + React 19 Client SPA  
> **Primary Production Domain:** [https://noteground.in](https://noteground.in)  
> **Classification:** Engineering & Technical Architecture Specification  
> **Status:** Active / Approved  

---

## 1. Document Control & System Overview

### 1.1 Purpose
This Technical Requirements Document (TRD) specifies the comprehensive software architecture, functional requirements (FR), non-functional requirements (NFR), data schemas, edge compute pipelines, client-side execution engines, security boundaries, and integration contracts for the **Noteground** platform.

### 1.2 System Scope
Noteground is a hybrid academic content repository and client-side document processing platform. It serves three primary operational domains:
1. **Academic Notes Catalog:** Crowdsourced, moderated academic study materials with full-text search, categorization (Branch, Subject, University, Semester), rating systems, and peer-to-peer download tracking.
2. **Zero-Server Document Processing Workspace:** In-browser, WebAssembly/Canvas-powered document manipulation utilities (Merge, Split, Compress, Watermark, Protect, Unlock, Rearrange, OCR Scanner, Image-to-PDF, PDF-to-Image) operating with 0% server storage footprint for tool files.
3. **Peer Collaboration & Platform Economy:** Real-time 1-on-1 peer messaging, community note requests ("Bounties"), milestone-based reputation badges, gamified credits wallet, and administrative governance.

---

## 2. High-Level Architecture & System Topography

The Noteground platform employs a multi-tiered decoupled architecture comprising Edge Runtime, Client SPA Runtime, Serverless Backend-as-a-Service (BaaS), and Media Distribution.

```mermaid
flowchart TB
    subgraph ClientLayer["Tier 1: Client Runtime (React 19 SPA + PWA)"]
        BrowserApp["React 19 Core SPA<br/>(React Router v7)"]
        SW["Service Worker (sw.js)<br/>Offline Cache & PWA Lifecycle"]
        LocalCache["IndexedDB Cache<br/>Firestore Offline Persistence"]
        DocEngines["Zero-Server Document Engines<br/>(pdf-lib, pdfjs-dist, Canvas 2D)"]
    end

    subgraph EdgeLayer["Tier 2: Cloudflare Pages Edge Infrastructure"]
        CFRouter["Cloudflare Global Edge Router"]
        EdgeRewriter["Edge Worker (functions/_shared.js)<br/>HTMLRewriter SEO Injection"]
        EdgeSitemap["Edge Worker (sitemap-notes.xml.js)<br/>Dynamic XML Generator"]
        StaticCDN["Cloudflare Edge Cache<br/>Static Assets (JS, CSS, Icons)"]
    end

    subgraph BaaSLayer["Tier 3: Cloudflare & Google Cloud Backend"]
        FirebaseAuth["Firebase Authentication<br/>(Google OAuth 2.0 & Email/Pass)"]
        FirestoreDB["Cloud Firestore Database<br/>(Global Distributed NoSQL)"]
        FirestoreREST["Firestore REST API v1<br/>(Edge Function Queries)"]
    end

    subgraph MediaLayer["Tier 4: Media & Distribution Pipeline"]
        CloudinaryCDN["Cloudinary Media CDN<br/>(Direct Unsigned Uploads & PDF Rasterization)"]
    end

    ClientLayer <-->|HTTPS / WSS| EdgeLayer
    EdgeLayer <-->|Subrequest HTTPS| BaaSLayer
    ClientLayer <-->|Direct SDK Connection| BaaSLayer
    ClientLayer <-->|Direct Upload & Fetch| MediaLayer
    DocEngines <-->|In-Memory Buffer Execution| BrowserApp
    SW <-->|Cache Storage API| ClientLayer
```

### 2.1 Architectural Invariants
1. **Zero-Server Tool Processing:** No file uploaded into any of the 12 Workspace tools may be dispatched to a backend server. All PDF and image transformations must execute within the browser thread or Web Workers.
2. **Edge Hybrid Hydration:** Search engine crawlers (Googlebot, Bingbot, Twitterbot, LinkedInBot) must receive fully formed OpenGraph and Twitter card `<meta>` tags rendered via Cloudflare Edge `HTMLRewriter` without requiring heavy Node.js SSR servers.
3. **Optimistic UI with Real-time Fallback:** All chat, download counts, ratings, and social interactions must update the client UI optimistically while maintaining background synchronization with Firestore.

---

## 3. Technology Stack Specification

| Tier / Subsystem | Technology | Version / Specification | Rationale & Responsibility |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | React | `^19.2.4` | Modern UI reconciliation, Server Actions compatibility, Transitions |
| **Routing** | React Router DOM | `^7.13.1` | Client-side routing, route loaders, nested navigation |
| **Build Toolchain** | Vite | `^8.0.1` | Instant HMR, tree-shaking ES module bundler, Rolldown integration |
| **State Management** | React Context + Custom Hooks | Native React 19 | Lightweight decoupled state (`AuthContext`, `ConfigContext`, `NotesContext`) |
| **UI Motion & Layout** | Framer Motion | `^12.38.0` | 60fps hardware-accelerated animations, modal dialog transitions |
| **Drag & Drop** | `@dnd-kit/core` | `^6.3.1` | Accessible drag-and-drop for PDF page rearrangement and merging |
| **PDF Manipulation** | `pdf-lib` | `^1.17.1` | Binary PDF parsing, merging, splitting, watermarking, page modification |
| **PDF Rendering** | `pdfjs-dist` | `^4.10.38` | Web Worker page rasterization to HTML5 Canvas |
| **PDF Encryption** | `@pdfsmaller/pdf-encrypt` | `^1.0.2` | Client-side RC4/AES PDF document password protection |
| **PDF Decryption** | `@pdfsmaller/pdf-decrypt` | `^1.0.1` | Client-side encrypted PDF authentication and decryption |
| **Archive Utilities** | JSZip | `^3.10.1` | Batch document export and multiple image ZIP generation |
| **Edge Compute** | Cloudflare Pages Functions | V8 Worker Runtime | Edge URL routing, dynamic XML sitemaps, bot metadata rewriting |
| **Authentication** | Firebase Auth | `^12.11.0` | JWT bearer token management, Google OAuth popup/redirect, email auth |
| **Database** | Cloud Firestore | `^12.11.0` | Real-time WebSockets, IndexedDB local caching, collection listener trees |
| **Media Hosting** | Cloudinary CDN | v1 REST API | Unsigned direct binary PDF storage, automated thumbnail generation |
| **Icons & Typography** | Lucide React + Outfit Font | `^0.577.0` | Crisp vector icons, Google Web Fonts typography |

---

## 4. Detailed Functional Requirements (FR)

### 4.1 Authentication & User Lifecycle (FR-AUTH)

```mermaid
stateDiagram-v2
    [*] --> Unauthenticated
    Unauthenticated --> Authenticated: Google OAuth / Email Sign-in
    Authenticated --> InitializingProfile: Check Firestore /users/{uid}
    InitializingProfile --> ActiveUser: Profile Exists
    InitializingProfile --> SelfHealingProfile: Profile Missing
    SelfHealingProfile --> ActiveUser: Default Document Created
    ActiveUser --> Suspended: Strike/Ban Threshold Exceeded
    ActiveUser --> AdminUser: email == 'mrsipun476@gmail.com'
    ActiveUser --> Unauthenticated: User Logout
    Suspended --> Unauthenticated: Logout / Session Terminated
```

- **FR-AUTH-01 (Authentication Providers):** The system shall support authentication via Google OAuth 2.0 (`signInWithPopup` with fallback to `signInWithRedirect`) and Firebase Email/Password credentials.
- **FR-AUTH-02 (Self-Healing Profiles):** If an authenticated user logs in without an associated Firestore profile document in `/users/{uid}`, `AuthContext` must automatically initialize an idempotent default profile containing:
  - `credits: 50` (Starting welcome bonus)
  - `role: 'user'`
  - `isVerified: false`
  - `downloadsRemaining: 10`
  - `lastSeen: serverTimestamp()`
- **FR-AUTH-03 (Account Suspension Enforcement):** If a user's `isSuspended` or `status == 'banned'` flag evaluates to `true`, client-side navigation guards (`App.jsx`) must intercept all requests and route the user to `/suspended`, prohibiting read/write operations.
- **FR-AUTH-04 (Account Deletion & Data Purge):** Users must be permitted to trigger self-service account deletion via `DeleteAccountModal.jsx`. Upon verification of re-authentication credentials, the system must cascade:
  - Anonymize or delete user notes
  - Mark user chat participations as inactive
  - Delete user Firestore profile document
  - Delete Firebase Auth user record

---

### 4.2 Academic Notes Catalog & Management (FR-NOTE)

- **FR-NOTE-01 (Direct Cloudinary Upload):** Note files (PDF) must upload directly from the user's browser to Cloudinary via unsigned upload preset. Binary PDF data must never transit through intermediate compute instances.
- **FR-NOTE-02 (Metadata Extraction & Thumbnail):** During upload, `pdfjs-dist` must rasterize Page 1 of the PDF onto an offscreen HTML5 Canvas to produce a lightweight WebP/PNG preview thumbnail, uploaded alongside note metadata.
- **FR-NOTE-03 (Note Schema & Validation):** Every published note document in `/notes/{noteId}` must validate the following invariants:
  - `title`: String, length `3..120` chars, HTML-escaped.
  - `subject`: String, validated against predefined academic catalog taxonomy.
  - `branch`: Normalized string (e.g., CSE, ECE, Mechanical, Civil, Applied Sciences).
  - `semester`: Integer `1..8` or 'General'.
  - `fileUrl`: Secure HTTPS Cloudinary asset link.
  - `verified`: Boolean (default `false`, modifiable only by admin).
  - `downloadCount`: Integer (non-negative).
  - `ratings`: Map containing `average` (float `0.0..5.0`) and `count` (integer).
- **FR-NOTE-04 (Dual-Search Engine):**
  - **In-Memory Instant Search:** Notes stored in `NotesContext` cache must support multi-attribute sub-string matching across `title`, `subject`, `tags`, and `university` with sub-10ms latency.
  - **Faceted Query Filter:** The system must support simultaneous filtering by Branch, Semester, Subject, University, and Sort Criteria (Most Popular, Highest Rated, Newest).
- **FR-NOTE-05 (Anti-Scrape Download Gatekeeper):**
  - Authenticated users receive downloads deducted from their daily allocation or credit balance.
  - Increment of `downloadCount` must execute via Firestore atomic increments (`FieldValue.increment(1)`).

---

### 4.3 Real-Time Messaging & Chat Subsystem (FR-CHAT)

```mermaid
sequenceDiagram
    autonumber
    actor UserA as Sender (Client A)
    participant FS as Firestore (/chatRooms)
    actor UserB as Recipient (Client B)

    UserA->>FS: Send Message (addDoc to /messages subcollection)
    Note over FS: Trigger Server Timestamp & Security Rules Check
    FS-->>UserA: Real-time Snapshot Notification
    FS-->>UserB: Real-time Snapshot Notification
    Note over UserB: Unread counter increments if Room is inactive
    UserB->>FS: Open Room (updateDoc lastRead timestamp)
    FS-->>UserA: Read Receipt / Seen Status Updated
```

- **FR-CHAT-01 (Room Partitioning & RBAC):** Chat rooms `/chatRooms/{roomId}` must contain a `members` array of exactly two user UIDs for direct messaging. Read and write access to room documents and nested `/messages` subcollections must strictly require `request.auth.uid in resource.data.members`.
- **FR-CHAT-02 (Real-time Synchronization):** Message streams must be consumed via Firestore `onSnapshot` listeners, sorted chronologically by `timestamp asc`.
- **FR-CHAT-03 (Responsive Desktop vs Mobile Routing):**
  - **Desktop Viewport (`> 991px`):** Accessing `/messages` must automatically redirect to `/chat/:roomId` (defaulting to the most recent conversation), rendering a full-width two-column split-pane (chat list on left, active message stream on right). The standalone `/messages` route is hidden.
  - **Mobile Viewport (`<= 991px`):** `/messages` serves as the standalone inbox. Tapping a room navigates to `/chat/:roomId` in full screen. Clicking the back button in the header pops cleanly back to `/messages` without redirect loops.
- **FR-CHAT-04 (History Navigation Integrity):** Switching active chat rooms in the desktop sidebar must use `navigate('/chat/' + id, { replace: true })`, preventing history stack pollution.
- **FR-CHAT-05 (Instant Room Switch Rendering):** When switching rooms, the client must reset scroll positions immediately via `useLayoutEffect` and bypass entry transition cascades to prevent messages from animating downwards.

---

### 4.4 Client-Side Zero-Server Document Processing Engine (FR-TOOL)

The platform provides 12 specialized browser-native utilities executed via WebAssembly and Canvas APIs:

| Tool Identifier | Route | Input Formats | Engine / Library | Technical Processing Specification |
| :--- | :--- | :--- | :--- | :--- |
| **PDF Merge** | `/workspace/merge` | Multiple `.pdf` | `pdf-lib` | Loads multiple `ArrayBuffer` payloads, iterates pages across source documents, calls `PDFDocument.copyPages()`, and compiles a unified `PDFDocument`. |
| **PDF Split** | `/workspace/split` | Single `.pdf` | `pdf-lib` | Parses page ranges, extracts specific page indices into standalone documents, or generates a `.zip` of single-page PDFs via `JSZip`. |
| **PDF Compress** | `/workspace/compress` | Single `.pdf` | `pdfjs-dist` + HTML5 Canvas | Rasterizes pages at configured DPI thresholds (Low: 72 DPI, Medium: 150 DPI, High: 200 DPI), converts to WebP/JPEG, and recompiles via `pdf-lib`. |
| **PDF Watermark** | `/workspace/watermark` | Single `.pdf` | `pdf-lib` | Injects diagonal/horizontal text or image watermarks at custom opacity, font size, angle, and RGB color matrices across designated page ranges. |
| **PDF Protect** | `/workspace/protect` | Single `.pdf` | `@pdfsmaller/pdf-encrypt` | Encrypts PDF byte stream with user password using standard 128-bit / 256-bit AES encryption algorithms. |
| **PDF Unlock** | `/workspace/unlock` | Encrypted `.pdf` | `@pdfsmaller/pdf-decrypt` | Authenticates input password against document encryption dictionary and strips security restrictions to output a decrypted document. |
| **PDF Rearrange** | `/workspace/rearrange` | Single `.pdf` | `pdf-lib` + `@dnd-kit` | Visual drag-and-drop page grid; allows page reordering, individual page rotation (90°, 180°, 270°), and page deletion before compilation. |
| **PDF to Image** | `/workspace/pdf-to-img` | Single `.pdf` | `pdfjs-dist` + `JSZip` | Renders each PDF page at up to 2.0 scale onto Canvas, serializes to PNG/JPG blobs, and bundles into a compressed ZIP file. |
| **Image to PDF** | `/workspace/img-to-pdf` | `.jpg`, `.png`, `.webp` | `pdf-lib` | Embeds image byte streams into dynamically sized PDF pages matching source image aspect ratios with configurable margins (None, Small, Large). |
| **Image Compress** | `/workspace/img-compress` | Multiple Images | HTML5 Canvas 2D | Uses Canvas `toBlob(type, quality)` with client-side slider adjustments, calculating instant file savings before download. |
| **Doc Scanner** | `/workspace/scanner` | Camera Stream / Image | Canvas 2D Filtering | Applies client-side grayscale, high-contrast binarization, threshold filters, and perspective cropping to simulate flatbed document scanning. |
| **Micro PDF** | `/workspace/micropdf` | Single `.pdf` | `pdf-lib` + Canvas | Formats multi-page documents into wallet-sized or index-card grid layouts (2-up, 4-up, 8-up per sheet) with custom cut lines. |

---

### 4.5 Progressive Web App (PWA) & Dual Shortcut Specifications (FR-PWA)

- **FR-PWA-01 (Manifest Specification):** The system must serve a valid W3C Web App Manifest at `/manifest.json` specifying:
  - `name`: "Noteground | Share & Explore Academic Notes"
  - `short_name`: "Noteground"
  - `display`: "standalone"
  - `theme_color`: "#4f46e5"
  - `background_color`: "#ffffff"
  - `icons`: Includes `192x192`, `512x512` (`purpose: "any"`), `512x512` (`purpose: "maskable"`), and `64x64`.
- **FR-PWA-02 (Service Worker Architecture):** `/sw.js` must register on `/main.jsx` and handle:
  - Offline fallback shell navigation
  - Cache-first strategy for static assets (CSS, JS chunks, logos, WebFonts)
  - Network-first strategy for Firestore REST requests and API queries
- **FR-PWA-03 (Dual Action Experience):** The application must provide two explicit, distinct options to users:
  1. **"Install App (PWA)":** Invokes `beforeinstallprompt.prompt()` for native standalone desktop/mobile installation (borderless window, application launcher, offline storage).
  2. **"Add to Home Screen Shortcut":** Presents an interactive visual guide providing step-by-step instructions with dedicated tabs for:
     - **Android (Chrome/Brave/Edge):** 3-dots Menu `⋮` ➔ "Add to Home screen" ➔ "Add".
     - **iOS (Safari):** Share Button `⎋` ➔ "Add to Home Screen `⊞`" ➔ "Add".
     - **Samsung Internet:** Tools Menu `☰` ➔ "+ Add page to" ➔ "Home screen".
- **FR-PWA-04 (Automatic Browsing Pop-up Prompt):**
  - While an uninstalled user is browsing the website, a floating, glassmorphic bottom sheet prompt (`InstallPwaPrompt.jsx`) must automatically appear after **3.2 seconds**.
  - If the user dismisses the pop-up via `X`, the prompt must record dismissal in `sessionStorage` and refrain from re-interrupting during that browsing session.
  - The prompt must automatically self-suppress if the app is already operating in `standalone` display mode (`window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true`).
- **FR-PWA-05 (Explicit Icon Link Precedence):** `index.html` must include direct `<link rel="icon" sizes="192x192" href="/pwa-192x192.png" />` and `<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />` tags to guarantee that mobile browser shortcut generators never fall back to low-resolution or blank favicon placeholders.

---

### 4.6 Edge Computing & Hybrid SEO Engine (FR-EDGE)

- **FR-EDGE-01 (Dynamic Meta Rewriting):** The Cloudflare Pages Worker (`functions/_shared.js`) must intercept inbound requests for note pages (`/note/:slug` or `/notes/:slug`).
- **FR-EDGE-02 (Bot User-Agent Detection):** If the incoming request matches social/search bot signatures (`googlebot|bingbot|yandex|twitterbot|facebookexternalhit|whatsapp|linkedinbot`), the edge worker must:
  1. Query the Firestore REST API v1 for the document matching `slug`.
  2. Use Cloudflare's streaming `HTMLRewriter` to replace `<title>`, `<meta name="description">`, `<meta property="og:*">`, and `<meta name="twitter:*">` tags before returning HTML to the crawler.
- **FR-EDGE-03 (Automated Dynamic Sitemap Generation):** The endpoint `/sitemap-notes.xml` (`functions/sitemap-notes.xml.js`) must dynamically query published note slugs from Firestore REST API and return a compliant XML document with `<lastmod>` timestamps and `<changefreq>weekly</changefreq>`.

---

### 4.7 Administrative Operations & Governance (FR-ADMIN)

```mermaid
flowchart LR
    Admin[Admin: mrsipun476@gmail.com] --> Dashboard[AdminPanel.jsx]
    Dashboard --> Tab1[Note Verification & Review]
    Dashboard --> Tab2[Content Reports & DMCA]
    Dashboard --> Tab3[User Management & Strikes]
    Dashboard --> Tab4[Global Broadcast Notifications]
    Dashboard --> Tab5[System Config & Remote Maintenance]
```

- **FR-ADMIN-01 (Super-Admin Authentication):** Administrative privilege is granted strictly to authenticated user tokens matching `request.auth.token.email == 'mrsipun476@gmail.com'`.
- **FR-ADMIN-02 (Content Moderation Queue):** Administrators must be capable of inspecting unverified notes, toggling `verified: true/false`, marking items as featured, or deleting offending notes.
- **FR-ADMIN-03 (Abuse Management & Strikes):** Administrators can review reported items from `/reports/{id}`. Resolving a report against a user allows issuance of account strikes (1 strike = warning, 3 strikes = automated suspension).
- **FR-ADMIN-04 (Global Broadcast System):** Administrators can publish broadcast banners to `/config/announcement` or trigger in-app notifications written directly to `/users/{uid}/notifications`.
- **FR-ADMIN-05 (Emergency Maintenance Mode):** Setting `maintenanceMode: true` in `/config/system` halts user interaction across the client SPA, redirecting all non-admin sessions to `/maintenance`.

---

## 5. Non-Functional Requirements (NFR)

### 5.1 Performance & Latency Budgets (NFR-PERF)

| Metric | Target Threshold | Measurement Condition / Tool |
| :--- | :--- | :--- |
| **First Contentful Paint (FCP)** | `< 1.2s` | Lighthouse / Chrome DevTools over 4G Slow |
| **Largest Contentful Paint (LCP)** | `< 2.0s` | Core Web Vitals on mobile landing page |
| **Cumulative Layout Shift (CLS)** | `< 0.05` | Zero layout jitter during route transitions |
| **Interaction to Next Paint (INP)** | `< 150ms` | Button clicks, modal triggers, input typing |
| **Time to Interactive (TTI)** | `< 2.5s` | SPA bundle hydration on standard mobile |
| **Client Search Debounce** | `150ms` | Live search input state response |
| **Tool PDF Processing Overhead** | `< 4.5s` | 50-page PDF merge/split operation on client |

### 5.2 Scalability & Resource Boundaries (NFR-SCALE)

- **NFR-SCALE-01 (Bundle Size Control):** The production JavaScript bundle must remain under `1,000 kB` gzip equivalent. Vite manual chunking must split large vendor dependencies:
  - `pdfjs-dist`: Lazy-loaded only upon entering `/workspace/*` or document viewer.
  - `pdf-lib`: Dynamic import on tool action execution.
  - `framer-motion`: Dedicated UI chunk.
- **NFR-SCALE-02 (Database Read Conservation):** Notes lists must cache within `NotesContext` in memory. Pagination must strictly fetch `12` or `24` items per batch using Firestore query cursors (`startAfter(lastDoc)`).
- **NFR-SCALE-03 (Client Memory Ceiling):** In-browser Canvas rasterization must throttle rendering queues to max 3 concurrent pages to prevent mobile Safari/Chrome tab crash from WebAssembly out-of-memory (OOM) errors.

### 5.3 Reliability, Offline Support & Availability (NFR-REL)

- **NFR-REL-01 (Availability SLA):** The static application hosted on Cloudflare Pages guarantees 99.99% uptime via global edge Anycast networks.
- **NFR-REL-02 (Offline Resilience):** Cloud Firestore IndexedDB local persistence must remain enabled:
  ```javascript
  initializeFirestore(app, {
    localCache: persistentLocalCache({
      tabManager: persistentMultipleTabManager()
    })
  });
  ```
  Users can view previously downloaded notes and search cached library items without an active internet connection.

### 5.4 Security & Access Control Specifications (NFR-SEC)

- **NFR-SEC-01 (Data Tamper Proofing):** Firestore rules must enforce attribute immutability. Regular users updating their own user profile document cannot mutate `role`, `isAdmin`, `reports`, `strikes`, or set `credits < 0`.
- **NFR-SEC-02 (Verification Integrity):** When a user creates a note in `/notes/{noteId}`, the rule must enforce `request.resource.data.verified == false` and `request.resource.data.uploadedBy == request.auth.uid`. Users cannot verify their own submissions.
- **NFR-SEC-03 (Chat Isolation):** Message reads and writes require `request.auth.uid in get(/databases/.../chatRooms/$(roomId)).data.members`. Users cannot inspect or inject messages into external conversations.
- **NFR-SEC-04 (Content Security Policy):** Server headers (`public/_headers`) must enforce `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, and strict HTTPS transport security (`max-age=31536000; includeSubDomains; preload`).

---

## 6. Complete Data Schema Specifications

### 6.1 Firestore Collection: `/users/{userId}`

```json
{
  "uid": "String (Primary Key, matches Firebase Auth UID)",
  "name": "String (Display name, 1..60 chars)",
  "email": "String (Unique, validated format)",
  "photoURL": "String (HTTPS URL or Cloudinary avatar link)",
  "role": "String ('user' | 'moderator' | 'admin')",
  "isAdmin": "Boolean (true for super-admin)",
  "isVerified": "Boolean (Community trust badge)",
  "credits": "Integer (Non-negative balance, default: 50)",
  "downloadsRemaining": "Integer (Daily free download quota)",
  "bio": "String (Optional, max 300 chars)",
  "branch": "String (Academic department/stream)",
  "university": "String (Affiliated educational institution)",
  "semester": "String | Integer ('1'..'8')",
  "strikes": "Integer (Default: 0, strikes >= 3 triggers ban)",
  "status": "String ('active' | 'suspended' | 'banned')",
  "createdAt": "Timestamp (ServerTimestamp)",
  "lastSeen": "Timestamp (Presence update)",
  "bookmarkedNotes": "Array<String> (List of note IDs)",
  "notifications": "Array<Object> [ { id, title, body, type, read, createdAt } ]"
}
```

### 6.2 Firestore Collection: `/notes/{noteId}`

```json
{
  "id": "String (Primary Key / Document ID)",
  "slug": "String (URL-friendly unique slug, e.g., 'applied-physics-unit-1-cse')",
  "title": "String (Document Title, indexed for search)",
  "description": "String (Detailed notes overview)",
  "subject": "String (Indexed taxonomy tag)",
  "branch": "String (Engineering or Academic branch)",
  "semester": "Integer (1..8)",
  "university": "String (Publishing college/university)",
  "fileUrl": "String (Cloudinary HTTPS asset download link)",
  "thumbnailUrl": "String (Cloudinary HTTPS page 1 preview image)",
  "fileSize": "Integer (Size in bytes)",
  "pageCount": "Integer (Extracted total pages)",
  "uploadedBy": "String (UID of author)",
  "uploaderName": "String (Denormalized author display name)",
  "uploaderPhoto": "String (Denormalized author photo URL)",
  "verified": "Boolean (Default: false, true = verified by admin)",
  "isFeatured": "Boolean (Default: false, spotlight on homepage)",
  "downloadCount": "Integer (Atomic counter, default: 0)",
  "viewCount": "Integer (Atomic counter, default: 0)",
  "ratings": {
    "average": "Float (0.0 to 5.0)",
    "count": "Integer (Total rating submissions)",
    "breakdown": {
      "1": "Integer", "2": "Integer", "3": "Integer", "4": "Integer", "5": "Integer"
    }
  },
  "tags": "Array<String> (Keywords for indexing)",
  "createdAt": "Timestamp (ServerTimestamp)",
  "updatedAt": "Timestamp (ServerTimestamp)"
}
```

### 6.3 Firestore Collection: `/chatRooms/{roomId}`

```json
{
  "id": "String (Document ID, format: uid1_uid2 sorted alphabetically)",
  "members": "Array<String> [uid1, uid2] (Exact size 2)",
  "memberDetails": {
    "uid1": { "name": "String", "photoURL": "String", "lastSeen": "Timestamp" },
    "uid2": { "name": "String", "photoURL": "String", "lastSeen": "Timestamp" }
  },
  "lastMessage": {
    "text": "String (Encrypted/plain message snippet)",
    "senderId": "String (UID of sender)",
    "timestamp": "Timestamp",
    "read": "Boolean"
  },
  "createdAt": "Timestamp",
  "updatedAt": "Timestamp"
}
```

#### Subcollection: `/chatRooms/{roomId}/messages/{msgId}`

```json
{
  "id": "String (Message Document ID)",
  "senderId": "String (UID of message creator)",
  "senderName": "String (Display name)",
  "text": "String (Message payload)",
  "timestamp": "Timestamp (ServerTimestamp)",
  "read": "Boolean (Seen indicator)",
  "attachmentUrl": "String (Optional media attachment)",
  "attachmentType": "String ('image' | 'pdf' | null)"
}
```

### 6.4 Firestore Collection: `/reports/{reportId}`

```json
{
  "id": "String (Report Document ID)",
  "targetId": "String (ID of reported note or user)",
  "targetType": "String ('note' | 'user' | 'chat')",
  "reporterId": "String (UID of reporting user)",
  "reporterName": "String",
  "uploaderId": "String (UID of target note owner)",
  "reason": "String ('dmca' | 'inappropriate' | 'spam' | 'wrong_subject' | 'other')",
  "details": "String (User-submitted commentary)",
  "status": "String ('pending' | 'resolved' | 'dismissed')",
  "createdAt": "Timestamp",
  "resolvedAt": "Timestamp | null",
  "resolutionNotes": "String | null"
}
```

### 6.5 Firestore Collection: `/bounties/{bountyId}`

```json
{
  "id": "String (Bounty ID)",
  "title": "String (Requested note title / topic)",
  "subject": "String (Academic subject)",
  "branch": "String (Academic branch)",
  "semester": "Integer (1..8)",
  "creditsReward": "Integer (Escrowed credit reward)",
  "requestedBy": "String (UID of creator)",
  "requesterName": "String",
  "status": "String ('open' | 'fulfilled' | 'expired')",
  "fulfilledNoteId": "String | null",
  "fulfilledBy": "String | null",
  "createdAt": "Timestamp",
  "expiresAt": "Timestamp"
}
```

---

## 7. Cloudflare Pages & Edge Functions Technical Specification

### 7.1 Dynamic HTMLRewriter Bot Injection (`functions/_shared.js`)

```javascript
// Pseudo-code Edge Logic for Social Crawler Interception
export async function onRequest(context) {
  const { request, next, env } = context;
  const userAgent = (request.headers.get("User-Agent") || "").toLowerCase();
  const url = new URL(request.url);

  // Match note page routes
  const noteMatch = url.pathname.match(/^\/(?:notes|note)\/([^/]+)/);
  if (!noteMatch) return next();

  const slug = noteMatch[1];
  const isBot = /googlebot|bingbot|twitterbot|facebookexternalhit|whatsapp|linkedinbot/i.test(userAgent);

  // Normal users receive static SPA shell instantly
  if (!isBot) return next();

  // Query Firestore REST API for note metadata
  const firestoreRes = await fetch(
    `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/notes/${slug}`
  );
  if (!firestoreRes.ok) return next();

  const noteData = await firestoreRes.json();
  const title = noteData.fields?.title?.stringValue || "Noteground Academic Notes";
  const desc = noteData.fields?.description?.stringValue || "Download free academic notes on Noteground.";
  const thumb = noteData.fields?.thumbnailUrl?.stringValue || "https://noteground.in/og-default.jpg";

  const response = await next();
  return new HTMLRewriter()
    .on("title", { element(e) { e.setInnerContent(`${title} | Noteground`); } })
    .on('meta[name="description"]', { element(e) { e.setAttribute("content", desc); } })
    .on('meta[property="og:title"]', { element(e) { e.setAttribute("content", title); } })
    .on('meta[property="og:description"]', { element(e) { e.setAttribute("content", desc); } })
    .on('meta[property="og:image"]', { element(e) { e.setAttribute("content", thumb); } })
    .transform(response);
}
```

---

## 8. Integration & Interface Contracts

### 8.1 Cloudinary Unsigned Direct Media Upload Contract

- **Endpoint:** `POST https://api.cloudinary.com/v1_1/:cloud_name/auto/upload`
- **Request Format:** `multipart/form-data`
- **Parameters:**
  - `file`: Raw File / Blob (`application/pdf`, max `100MB`)
  - `upload_preset`: Preconfigured unsigned preset (`ml_default` or custom note preset)
  - `folder`: `noteground/notes`
- **Response Handling:**
  - On Success (`HTTP 200`): Extract `secure_url`, `public_id`, `format`, `bytes`.
  - On Failure (`HTTP 4xx/5xx`): Surface descriptive error toast to user, cancel Firestore document creation.

### 8.2 Client Service Worker Lifecycle Contract (`public/sw.js`)

```javascript
const CACHE_NAME = 'noteground-v2.5.0';
const STATIC_ASSETS = [
  '/',
  '/manifest.json',
  '/favicon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  if (e.request.mode === 'navigate') {
    e.respondWith(
      fetch(e.request).catch(() => caches.match('/'))
    );
  }
});
```

---

## 9. Verification & Acceptance Criteria Matrix

| Verification ID | Category | Test Condition | Expected Acceptance Outcome |
| :--- | :--- | :--- | :--- |
| **V-AUTH-01** | Security | Unauthenticated request to `/users/{uid}` update. | Denied by Firestore rules with code `permission-denied`. |
| **V-AUTH-02** | Integrity | User attempts to update `role: "admin"` in user document. | Denied by Firestore rules with `affectedKeys().hasAny(['role'])`. |
| **V-NOTE-01** | Upload | Upload note without `verified: false`. | Creation rejected; notes must initialize unverified. |
| **V-TOOL-01** | Privacy | Perform 50-page PDF Merge in `/workspace/merge`. | Network inspect confirms **zero** outgoing POST requests with document bytes. |
| **V-TOOL-02** | Security | PDF Unlock tool executes on encrypted file. | Document renders and saves decrypted strictly inside browser memory. |
| **V-PWA-01** | PWA | Run audit via Google Lighthouse PWA suite. | Manifest, Service Worker, and icons score 100% compliant. |
| **V-PWA-02** | UX | Browse site on Android Chrome for > 3.2 seconds. | Floating pop-up appears offering **both** "Install App" and "Add Shortcut". |
| **V-PWA-03** | Shortcut | Tap "Add Shortcut" on mobile device. | Opens illustrated step-by-step modal matching current OS/Browser. |
| **V-PWA-04** | Icon | Add shortcut to Android/iOS home screen. | Home screen displays crisp, centered high-res Noteground logo (no blank box). |
| **V-CHAT-01** | UX | Desktop switch between chat rooms in sidebar. | Messages update instantly with zero downward sliding or scroll bounce. |
| **V-CHAT-02** | Routing | Click back button in mobile `/chat/:roomId`. | Navigates cleanly to `/messages` without ping-pong redirect loop. |
| **V-EDGE-01** | SEO | Fetch `/notes/physics-unit-1` with `User-Agent: Googlebot`. | Edge worker injects OpenGraph tags directly in returned static HTML. |

---

## 10. Operational & Maintenance Procedures

### 10.1 Build and Release Verification
Prior to merging or deploying to production, execute:
```bash
# 1. Generate updated dynamic static sitemaps
npm run sitemap

# 2. Execute strict ESLint validation
npm run lint

# 3. Compile optimized Vite production bundle
npm run build
```

### 10.2 Production Deployment Pipeline
Deployment is connected directly via Cloudflare Pages GitHub integration:
1. Pushes to branch `main` trigger automated Cloudflare Pages Build (`npm run build`).
2. Cloudflare deploy runner bundles `functions/` edge workers and serves `dist/` over 330+ Anycast points of presence worldwide.
3. Edge headers (`public/_headers`) guarantee instantaneous cache invalidation for Service Worker scripts (`Cache-Control: no-cache`).

---

*End of Technical Requirements Document (TRD) — Noteground v2.5.0-PRO*
