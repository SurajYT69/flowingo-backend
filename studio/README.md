# Flowingo app (studio)

The Flowingo web app: Next.js 16 (App Router, static export), TypeScript, Tailwind v4, shadcn (Base UI), Motion, TanStack Query.
Design: Graphite + Geist (see the redesign notes in ../CLAUDE.md). The logo files in public/brand are copies of ../logo/final and must not be edited.

## Run
- Production: `npm run build` writes `out/`; `python server.py` (repo root) serves it at http://127.0.0.1:8787.
- Development: start `python server.py`, then `npm run dev` → http://localhost:3000 (proxies /api and /img to :8787).

## Layout
- `app/` pages: / (Discover), creator/?u=, suggestions, add, lists/?id=, pipeline, campaigns/?id=, account, report/?list= or ?campaign=
- `lib/api.ts` typed client for every server.py endpoint · `lib/types.ts` response shapes · `lib/queries.ts` TanStack Query hooks
- `components/` shell (sidebar, mobile bar, Ctrl+K palette), discover, charts, app dialogs, ui kit

Checks: `npx tsc --noEmit -p .`, `npx eslint app components lib`, `npm run build`.
