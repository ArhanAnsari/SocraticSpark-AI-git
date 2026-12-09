# SocraticSpark AI

A mobile-first Socratic tutor for Indian Class 11–12, CBSE/State Board, JEE and NEET learners. Students work through a concept gap with guiding questions instead of being handed the final answer. The app includes scan-to-ask, multilingual tutoring, an anonymous Firebase learning log, live community stats, and a shareable impact card.

## Requirements

- Node.js 20.9 or later
- A Google Gemini API key (optional for the built-in judge demo)
- A Firebase project (optional; required for persistent sessions and live shared impact stats)

## Run locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.local.example` to `.env.local`.
3. Add a Gemini API key and Firebase Web app configuration as described below. The judge demos and tutor fallback work without credentials; Firebase stats and saved progress require Firebase configuration.
4. Start the development server:

   ```bash
   npm run dev
   ```

5. Visit [http://localhost:3000](http://localhost:3000). Run `npm run lint` and `npm run build` before deploying.

## Gemini API key

1. Open [Google AI Studio](https://aistudio.google.com/app/apikey) and sign in with a Google account.
2. Create an API key for your Google AI Studio project. Review the current [Gemini API pricing and free-tier limits](https://ai.google.dev/gemini-api/docs/pricing) for your region.
3. Put it in `.env.local` as `GEMINI_API_KEY=...`. This is a server-only variable; do not rename it to `NEXT_PUBLIC_GEMINI_API_KEY`.
4. The tutor route uses the `gemini-3.8-flash` model. If the key is absent or Gemini returns a rate-limit/temporary availability response, the three judge demo concepts use their built-in Socratic responses.

## Firebase setup

1. Create a project in the [Firebase Console](https://console.firebase.google.com/) and register a **Web app**.
2. Copy its web app configuration to the matching `NEXT_PUBLIC_FIREBASE_*` entries in `.env.local`. These client configuration values identify the Firebase project; enforce access with Authentication and Firestore Security Rules.
3. In **Authentication → Sign-in method**, enable **Anonymous**.
4. In **Firestore Database**, create a database and deploy [`firestore.rules`](./firestore.rules) in the Firestore **Rules** tab (or with the Firebase CLI). Do not use open test-mode rules in production.
5. The rules restrict solved sessions and concept-gap records to their owner. Impact events contain only subject and the two confidence values; authenticated clients can read those limited records to calculate live community aggregates. No question text or concept-gap notes are exposed through this collection.

The app intentionally does not write progress when Firebase is unconfigured. Once configured, completed sessions, concept gaps, before/after confidence, and impact events are saved under anonymous user IDs.

## Deploy to Vercel

1. Push the repository to GitHub and import it at [Vercel](https://vercel.com/new).
2. In **Project Settings → Environment Variables**, add `GEMINI_API_KEY` and all configured `NEXT_PUBLIC_FIREBASE_*` variables. Add them for Preview and Production as appropriate.
3. Deploy. The `npm run build` command is used by default. Firebase Authentication authorized domains should include your production Vercel hostname (and any preview hostnames you intend to use).
4. After changing environment variables, redeploy so the server route and browser bundle receive the updated values.

## Notes

- The Gemini key is read only by `app/api/tutor/route.ts`; the API validates request size, supported subjects, languages, and image MIME types.
- Uploaded photos are resized client-side to at most 1024 px and JPEG-compressed before upload.
- The LinkedIn impact card is rendered in the browser and exported as a PNG. The copy button uses the browser Clipboard API and may require HTTPS or localhost.
- `katex` and `react-katex` are available for math rendering in the tutoring UI.
