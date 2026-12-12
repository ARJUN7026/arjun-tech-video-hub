# VideoLink Hub

A responsive, mobile-first creator video library and bio-link website. Share one link in your social media bio so visitors can browse, search, watch, and share your videos without creating an account, while you manage uploads securely from Admin Studio.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons
- **Backend Server:** Node.js + Express (`server.ts`)
  - Verifies Firebase ID tokens for upload requests (`POST /api/uploads/validate`)
  - Validates video/thumbnail MIME types and file sizes on the server
  - Checks Cloud Storage bucket readiness (`GET /api/health/storage`)
  - Injects dynamic Open Graph (`og:title`, `og:description`, `og:image`) metadata on `/watch/:videoId` links for rich social previews
- **Database & Auth:** Firebase Authentication (Google Sign-In) + Cloud Firestore (`firebase-blueprint.json`, `firestore.rules`)
- **Video File Storage:** Firebase Cloud Storage (`storage.rules`)

---

## Environment Variables

Copy `.env.example` to `.env` for local runs or configure these in your hosting environment:

| Variable | Purpose | Example |
| :--- | :--- | :--- |
| `APP_URL` | Public origin used for canonical & Open Graph URLs | `https://your-domain.com` |
| `ADMIN_EMAIL` | Verified Google email allowed to upload/manage via `/api/uploads/validate` | `you@example.com` |
| `MAX_VIDEO_SIZE_BYTES` | Maximum allowed video file size in bytes (default 250 MB) | `262144000` |

> Never commit secrets or `.env` files. Public Firebase web configuration lives in `firebase-applet-config.json`.

---

## Firebase Backend Setup

1. **Firestore & Auth (Already provisioned in this workspace):**
   - Firestore database ID and Auth web credentials are in `firebase-applet-config.json`.
   - `firestore.rules` has been linted and deployed so public visitors can read only `published == true` videos, while only verified admins can create, edit, publish/unpublish, or delete videos.
2. **Enable Firebase Cloud Storage (Required for real video uploads):**
   - Open the [Firebase Console](https://console.firebase.google.com/) for your project (`animated-catwalk-d5wls`).
   - Go to **Build → Storage → Get started** to activate the Cloud Storage bucket (`animated-catwalk-d5wls.firebasestorage.app`).
   - Deploy `storage.rules` (using `firebase deploy --only storage` with Firebase CLI, or paste `storage.rules` into **Storage → Rules** in the Firebase Console).
   - Update the admin email in `firestore.rules` and `storage.rules` if you change `ADMIN_EMAIL`.

---

## Local Development

```bash
npm install
npm run dev
```

The Express + Vite server runs on `http://localhost:3000`.

### Build & Production Run

```bash
npm run lint
npm run build
NODE_ENV=production npm start
```

---

## Security Highlights

- Zero hardcoded passwords or private keys in frontend code.
- Admin access requires Google Sign-In with a verified email (`email_verified == true`) matching the configured admin.
- File type (`video/mp4`, `video/webm`, `video/quicktime`, `image/jpeg`, `image/png`, `image/webp`) and file size (max 250 MB video / 10 MB thumbnail) are validated on both client and server (`/api/uploads/validate`) and enforced in `storage.rules`.
- Firestore security rules enforce strict field allowlists, length limits, immutable `ownerId`/`createdAt`, and server-enforced timestamps.

