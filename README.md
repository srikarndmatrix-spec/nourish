# Larder (nourish)

A weekly meal-prep and recipe planner with dynamic serving scaling, a drag-and-drop 7-day calendar, and an auto-compiled categorized grocery checklist.

## Stack

- React 19 + TypeScript
- Vite 8
- Tailwind CSS 4
- Firebase (client SDK, Firestore)

## Requirements

- Node.js 22 or later (built and tested on v22)
- npm, or Bun (the repo includes `bun.lock`)

## Getting started

```bash
git clone https://github.com/srikarndmatrix-spec/nourish.git
cd nourish
npm install --legacy-peer-deps
npm run dev
```

Open http://localhost:3000.

Plain `npm install` fails on a peer-dependency conflict between Vite 8 and `esbuild@^0.25`, so use `--legacy-peer-deps`. With Bun, `bun install` works without the flag.

## Scripts

| Command           | Description                                      |
| ----------------- | ------------------------------------------------ |
| `npm run dev`     | Start the dev server on port 3000 (all hosts)    |
| `npm run build`   | Production build to `dist/`                      |
| `npm run preview` | Serve the production build locally               |
| `npm run lint`    | Type-check with `tsc --noEmit`                   |
| `npm run clean`   | Remove `dist/` and `server.js`                   |

## Configuration

### Firebase

Firebase settings are read from `firebase-applet-config.json` in the repo root (project, app ID, web API key, auth domain, Firestore database ID). To use your own Firebase project, replace the values in that file.

- Add every domain you serve the app from (including `localhost`) under Firebase Console, Authentication, Settings, Authorized domains. Sign-in fails on unlisted domains.
- Firestore access is governed by `firestore.rules`. See `security_spec.md` for the security specification and `firestore.rules.test.ts` for the rules tests.
- The Firebase web API key is not a secret, but restrict it in Google Cloud Console.

### Environment variables

`.env.example` lists `GEMINI_API_KEY` and `APP_URL`. These are injected by Google AI Studio and are not used by the client code in `src/`, so no `.env` file is needed for local development.

## Deployment

The app is a static single-page app. `npm run build` outputs `dist/`, which can be served by any static host (Firebase Hosting, Netlify, Vercel, Nginx, and so on). The build also copies `src/assets` into `dist/src/assets` so image URLs resolve in production.

## Project structure

```
src/
  App.tsx          Root component
  main.tsx         Entry point
  components/      UI components
  hooks/           React hooks
  data/            Recipe data
  i18n/            Translations
  lib/             Library setup
  types/           TypeScript types
  utils/           Helpers
  assets/images/   Recipe images
firestore.rules    Firestore security rules
index.html         HTML entry
vite.config.ts     Vite configuration
```
