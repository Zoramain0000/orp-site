# ORPHAN KNOWLEDGE — Firebase + Vercel

A responsive dark/red social knowledge platform starter. This version uses Firebase Authentication and Cloud Firestore for shared global data, with Vercel for frontend hosting.

## Implemented in this starter

- Responsive dark/red interface for desktop, tablet, and mobile.
- Firebase email/password sign-up, sign-in, sign-out, and password reset email.
- User profile creation and editing (display name, username, public bio).
- Public profile directory search by username/display name (client-side filtering of first 100 profiles).
- Global public feed (latest 40 posts, realtime listener).
- Create public text posts (10,000-character limit).
- Like/unlike posts (transactional counter update).
- Read and create comments (latest 30 comments per post).
- Follow action (creates a follow record).
- Firestore and Storage security rules, plus Firestore indexes.
- Vercel SPA deployment configuration.

## Not implemented yet (future work)

- Direct messages, group chat, typing/presence, read receipts, realtime chat.
- Voice/video calls (WebRTC signaling and TURN infrastructure required).
- End-to-end encryption and key recovery.
- Notifications, scheduled posts, hashtags, advanced search/ranking/recommendations.
- Image/video/audio/document upload UI and feed rendering.
- Profile photo/banner upload UI (Storage rules are provided as a starting point only).
- Private/friends/followers-only post visibility and granular audience controls.
- Admin dashboard, moderator workflows, appeals, support tickets, audit logs.
- Verified one-device-only login enforcement and session management.
- Full internationalization/195-country locale catalog.
- Automated content scanning, abuse detection, anti-spam/rate limiting, analytics.
- Production-grade username reservation transaction and pagination beyond initial results.

This is a working starter, not a finished Facebook/Discord-scale platform. Do not advertise the future-work list as available functionality.

## 1. Create a Firebase project

1. Open https://console.firebase.google.com/ and create a project.
2. Add a Web App in Project settings.
3. Copy the Firebase Web App configuration.
4. Enable **Authentication → Sign-in method → Email/Password**.
5. Create a **Cloud Firestore** database in production mode.
6. Enable **Storage** only if you plan to add upload functionality.
7. In Authentication → Settings → Authorized domains, add your Vercel production domain and any preview domain you use.

## 2. Configure the frontend

Copy `firebase-config.example.js` to `firebase-config.js` (or edit the existing example file) and replace all `YOUR_...` values with your Firebase Web App configuration.

The Firebase Web API key is a browser identifier, not a service-account credential. It is expected to be visible in the client. Security must come from Authentication, Firestore/Storage rules, App Check, and backend authorization. Never put a Firebase Admin SDK private key, service-account JSON, or other server secret in frontend code or GitHub.

## 3. Deploy Firestore rules and indexes

Install Firebase CLI:

```bash
npm install -g firebase-tools
firebase login
firebase use --add
```

Select your project, then deploy database rules and indexes:

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

If you enable Storage, deploy Storage rules:

```bash
firebase deploy --only storage
```

Firebase uses Firestore rules and indexes, **not SQL**. The files under `firebase/` are the database security configuration for this project.

## 4. Run locally

```bash
npm install
npm run dev
```

Open the local Vite URL shown in the terminal.

Build test:

```bash
npm run build
```

## 5. Deploy to Vercel

1. Push this project to a GitHub repository.
2. In https://vercel.com/ choose **Add New → Project** and import the repository.
3. Framework preset: **Vite**.
4. Build command: `npm run build`.
5. Output directory: `dist`.
6. Deploy.
7. Add the deployed Vercel hostname to Firebase Authentication authorized domains.
8. Redeploy after changing Firebase config.

The provided `vercel.json` already sets Vite build/output and SPA rewrite behavior.

## 6. Balanced privacy model

Public by design:
- Username, display name, bio.
- Public posts and comments.
- Public profile directory.

Private by default:
- Firebase Authentication email and password credentials.
- Firebase Auth UID is used internally as the profile document ID.
- Private Storage paths under `/private/{uid}/...` are owner-only.

Important:
- Never store email, phone number, address, password, private messages, or sensitive data in `/profiles`.
- Public profiles are readable by anyone; this is required for global discovery.
- Public posts are readable by anyone. The current UI only creates public posts.
- The starter rules limit writes by ownership but do not provide complete anti-abuse/rate-limiting protection.
- Add Firebase App Check before a public launch. Consider enabling email verification and multi-factor authentication.
- Do not rely on hidden buttons or frontend checks for authorization. Firestore rules are the security boundary.
- Review rules with the Firebase Emulator Suite and security tests before production.

## 7. Suggested production hardening

- Enable Firebase App Check (reCAPTCHA Enterprise or supported provider) for Firestore and Storage.
- Require verified email for posting by adding `request.auth.token.email_verified == true` in write rules if that matches your onboarding policy.
- Move like counts to a trusted Cloud Function to avoid clients modifying counters directly.
- Use Cloud Functions for username uniqueness reservation, moderation, notifications, and admin actions.
- Use server-side custom claims for moderator/admin roles. Never hardcode an admin password or role in frontend JavaScript.
- Add pagination with cursor-based queries and rate limiting.
- Add a content reporting and moderation queue, clear community rules, and an appeals process.
- Configure budget alerts and usage monitoring. Firebase free quotas are limited; unlimited storage/traffic is not realistic.
- Set retention, backup, and account deletion policies. Test restore procedures.

## 8. Firestore data model

- `profiles/{uid}` — public profile fields.
- `posts/{postId}` — public text posts, like count, likedBy array.
- `posts/{postId}/comments/{commentId}` — comments.
- `follows/{followerUid_followingUid}` — follow relationship.
- `reports/{reportId}` — user-submitted report records (not readable from clients).

## 9. Troubleshooting

- **Firebase: auth/unauthorized-domain** — add your exact Vercel hostname in Firebase Auth authorized domains.
- **Missing index** — open the index creation link in the Firebase error or deploy `firebase/firestore.indexes.json`.
- **Permission denied** — confirm rules deployed to the same Firebase project referenced by `firebase-config.js`.
- **No other accounts appear** — confirm users signed up against the same Firebase project and created `/profiles/{uid}` documents. This is no longer browser-local storage.
- **App says setup required** — verify the web config values and Firebase Auth/Firestore are enabled.

## License

Choose and add a license before public distribution.
